import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
import { asyncHandler, created, HttpError, ok } from "../utils/http.js";

type ProductRow = Prisma.ProductGetPayload<{}>;

const getDiscount = (product: ProductRow): number => {
  if (product.originalPrice <= product.price) return 0;
  return Math.round(
    ((product.originalPrice - product.price) / product.originalPrice) * 100,
  );
};

const withDiscount = (product: ProductRow) => ({
  ...product,
  discount: getDiscount(product),
});

interface ProductQuery {
  category?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
}

/**
 * The client sends `price-low-to-high` / `price-high-to-low`; the original
 * server only understood `price-low` / `price-high`, so no sort option the UI
 * offered ever took effect. Both vocabularies are accepted.
 *
 * `rating` and `name-asc` map to real columns. `discount` is derived rather
 * than stored, so it is sorted in memory after the query.
 */
const orderByFor = (sort?: string): Prisma.ProductOrderByWithRelationInput => {
  switch (sort) {
    case "price-low":
    case "price-low-to-high":
      return { price: "asc" };
    case "price-high":
    case "price-high-to-low":
      return { price: "desc" };
    case "rating":
      return { rating: "desc" };
    case "name-asc":
      return { name: "asc" };
    default:
      return { createdAt: "desc" };
  }
};

// GET /api/products/flash-deals
export const getFlashDeals = asyncHandler(async (_req: Request, res: Response) => {
  const products = await prisma.product.findMany({
    where: { stock: { gt: 0 } },
    orderBy: { createdAt: "desc" },
  });

  const deals = products
    .filter((product) => product.originalPrice > product.price)
    .map(withDiscount)
    .sort((a, b) => b.discount - a.discount)
    .slice(0, 10);

  ok(res, deals);
});

// GET /api/products
export const getProducts = asyncHandler(async (req: Request, res: Response) => {
  const { category, search, minPrice, maxPrice, sort } = (req.validatedQuery ??
    {}) as ProductQuery;

  const where: Prisma.ProductWhereInput = {};

  if (category && category !== "all") where.category = category;

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {
      ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
    };
  }

  const products = await prisma.product.findMany({
    where,
    orderBy: orderByFor(sort),
  });

  const mapped = products.map(withDiscount);
  if (sort === "discount") mapped.sort((a, b) => b.discount - a.discount);

  ok(res, mapped);
});

// GET /api/products/:id
export const getProductById = asyncHandler(async (req: Request, res: Response) => {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id as string },
  });

  if (!product) throw new HttpError(404, "Product not found", "PRODUCT_NOT_FOUND");

  ok(res, withDiscount(product));
});

// POST /api/products  (admin)
export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  // Body is already validated and coerced, so the admin form's string-typed
  // `price`/`stock` inputs arrive as real numbers rather than being handed
  // straight to Prisma's Float/Int columns.
  const product = await prisma.product.create({ data: req.body });
  created(res, withDiscount(product));
});

// PUT /api/products/:id  (admin)
export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Product not found", "PRODUCT_NOT_FOUND");

  // A genuine partial update: "Mark Out of Stock" sends only `{ stock: 0 }`,
  // which the previous all-fields-required check rejected with a 400.
  const product = await prisma.product.update({ where: { id }, data: req.body });

  ok(res, withDiscount(product));
});

// DELETE /api/products/:id  (admin)
export const deleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Product not found", "PRODUCT_NOT_FOUND");

  await prisma.product.delete({ where: { id } });

  ok(res, { id });
});
