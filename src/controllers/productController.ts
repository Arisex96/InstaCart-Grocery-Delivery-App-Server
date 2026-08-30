import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
//GET api/products/flash-deals

const getDiscount = (product: any) => {
  if (product.originalPrice <= product.price) return 0;

  return Math.round(
    ((product.originalPrice - product.price) / product.originalPrice) * 100,
  );
};

export const getFlashDeals = async (req: Request, res: Response) => {
  const allProducts = await prisma.product.findMany({
    where: {
      stock: {
        gt: 0,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const productsWithDiscount = allProducts
    .filter((product) => product.originalPrice > product.price)
    .map((product) => ({
      ...product,
      discount: getDiscount(product),
    }));

  return res.status(200).json({
    success: true,
    message: "Flash deals fetched successfully",
    products: productsWithDiscount.slice(0, 10),
  });
};

//GET /api/products (based on serach paramters)

export const getProducts = async (req: Request, res: Response) => {
  const {
    category,
    search,
    minPrice,
    maxPrice,
    sort,
    includeOutOfStock,
    isOrganic,
    minRating,
    limit,
  } = req.query;

  const where: any = {};
  if (includeOutOfStock !== "true") {
    where.stock = {
      gt: 0,
    };
  }

  if (category && category !== "all") {
    where.category = category;
  }

  if (search) {
    where.name = {
      contains: search,
      mode: "insensitive",
    };
  }

  if (minPrice || maxPrice) {
    where.price = {};

    if (minPrice) where.price.gte = Number(minPrice);

    if (maxPrice) where.price.lte = Number(maxPrice);
  }

  if (isOrganic === "true") {
    where.isOrganic = true;
  }

  if (minRating) {
    where.rating = { gte: Number(minRating) };
  }

  const orderBy: any = {};

  if (sort === "price-low") {
    orderBy.price = "asc";
  } else if (sort === "price-high") {
    orderBy.price = "desc";
  } else if (sort === "rating") {
    orderBy.rating = "desc";
  } else {
    orderBy.createdAt = "desc";
  }

  const take = limit ? Math.min(Number(limit), 50) : undefined;

  const products = await prisma.product.findMany({
    where,
    orderBy,
    ...(take ? { take } : {}),
  });

  const productsWithDiscount = products.map((product) => ({
    ...product,
    discount: getDiscount(product),
  }));

  return res.status(200).json({
    success: true,
    message: "Products fetched successfully",
    products: productsWithDiscount,
  });
};

//GET /api/products/:id

export const getProductById = async (req: Request, res: Response) => {
  const { id } = req.params;

  const product = await prisma.product.findUnique({
    where: {
      id: id as string,
    },
    include: {
      reviews: {
        include: {
          user: {
            select: {
              name: true,
              avatar: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!product) {
    return res.status(404).json({
      message: "Product not found",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Product fetched successfully",
    product: {
      ...product,
      discount: getDiscount(product),
    },
  });
};

//POST /api/products/:id/reviews
export const createReview = async (req: Request, res: Response) => {
  const productId = req.params.id as string;
  const userId = req.user?.id;
  const { rating, comment } = req.body;

  if (!userId) {
    return res.status(401).json({
      message: "Unauthorized",
    });
  }

  if (rating === undefined || !comment) {
    return res.status(400).json({
      message: "Rating and comment are required",
    });
  }

  const numericRating = Number(rating);
  if (isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({
      message: "Rating must be a number between 1 and 5",
    });
  }

  try {
    // Check if product exists
    const product = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    // Check if user has already reviewed the product
    const existingReview = await prisma.review.findFirst({
      where: {
        productId,
        userId,
      },
    });

    if (existingReview) {
      return res.status(400).json({
        message: "You have already reviewed this product",
      });
    }

    // Create the review
    const review = await prisma.review.create({
      data: {
        productId,
        userId,
        rating: numericRating,
        comment,
      },
      include: {
        user: {
          select: {
            name: true,
            avatar: true,
          },
        },
      },
    });

    // Update Product's rating and reviewCount
    const allReviews = await prisma.review.findMany({
      where: { productId },
    });

    const reviewsCount = allReviews.length;
    const totalRating = allReviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating =
      reviewsCount > 0 ? Number((totalRating / reviewsCount).toFixed(1)) : 0;

    await prisma.product.update({
      where: { id: productId },
      data: {
        rating: averageRating,
        reviewCount: reviewsCount,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Review added successfully",
      review,
    });
  } catch (error: any) {
    console.error(error);
    return res.status(500).json({
      message: error.message || "Failed to add review",
    });
  }
};

//POST /api/products

export const createProduct = async (req: Request, res: Response) => {
  const {
    name,
    description,
    price,
    originalPrice,
    image,
    category,
    unit,
    stock,
    isOrganic,
    rating,
    reviewCount,
  } = req.body;

  if (
    !name ||
    price === undefined ||
    originalPrice === undefined ||
    !image ||
    !category
  ) {
    return res.status(400).json({
      message:
        "Missing required fields: name, price, originalPrice, image, and category are required",
    });
  }

  const newProduct = await prisma.product.create({
    data: {
      name,
      description: description || "",
      price: Number(price),
      originalPrice: Number(originalPrice),
      image,
      category,
      unit: unit || "piece",
      stock: stock !== undefined ? Number(stock) : 0,
      isOrganic: isOrganic !== undefined ? Boolean(isOrganic) : false,
      rating: rating !== undefined ? Number(rating) : 5,
      reviewCount: reviewCount !== undefined ? Number(reviewCount) : 0,
    },
  });

  return res.status(201).json({
    success: true,
    message: "Product created successfully",
    product: newProduct,
  });
};

//PUT /api/products/:id

export const updateProduct = async (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    name,
    description,
    price,
    originalPrice,
    image,
    category,
    unit,
    stock,
    isOrganic,
    rating,
    reviewCount,
  } = req.body;

  const data: any = {};
  if (name !== undefined) data.name = name;
  if (description !== undefined) data.description = description;
  if (price !== undefined) data.price = Number(price);
  if (originalPrice !== undefined) data.originalPrice = Number(originalPrice);
  if (image !== undefined) data.image = image;
  if (category !== undefined) data.category = category;
  if (unit !== undefined) data.unit = unit;
  if (stock !== undefined) data.stock = Number(stock);
  if (isOrganic !== undefined) data.isOrganic = Boolean(isOrganic);
  if (rating !== undefined) data.rating = Number(rating);
  if (reviewCount !== undefined) data.reviewCount = Number(reviewCount);

  if (Object.keys(data).length === 0) {
    return res.status(400).json({
      message: "At least one field must be provided for update",
    });
  }

  try {
    const updatedProduct = await prisma.product.update({
      where: {
        id: id as string,
      },
      data,
    });

    return res.status(200).json({
      success: true,
      message: "Product updated successfully",
      product: updatedProduct,
    });
  } catch (error) {
    console.error(error);
    return res.status(404).json({
      message: "Product not found or update failed",
    });
  }
};

//DELETE /api/products/:id

export const deleteProduct = async (req: Request, res: Response) => {
  const { id } = req.params;

  await prisma.product.delete({
    where: {
      id: id as string,
    },
  });

  return res.status(200).json({
    success: true,
    message: "Product deleted successfully",
  });
};

// ============================================================
// AI Assistant Endpoints
// ============================================================

//GET /api/products/:id/stock

export const checkProductStock = async (req: Request, res: Response) => {
  const { id } = req.params;

  const product = await prisma.product.findUnique({
    where: { id: id as string },
    select: { id: true, name: true, stock: true },
  });

  if (!product) {
    return res.status(404).json({ message: "Product not found" });
  }

  return res.status(200).json({
    success: true,
    productId: product.id,
    name: product.name,
    stock: product.stock,
    inStock: (product.stock ?? 0) > 0,
  });
};

//POST /api/products/compare

export const compareProducts = async (req: Request, res: Response) => {
  const { productIds } = req.body;

  if (!Array.isArray(productIds) || productIds.length === 0) {
    return res
      .status(400)
      .json({ message: "productIds must be a non-empty array" });
  }
  if (productIds.length > 10) {
    return res
      .status(400)
      .json({ message: "Cannot compare more than 10 products at once" });
  }

  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    include: {
      reviews: {
        select: { rating: true },
      },
    },
  });

  const productsWithDiscount = products.map((product) => ({
    ...product,
    discount: getDiscount(product),
  }));

  return res.status(200).json({
    success: true,
    count: productsWithDiscount.length,
    products: productsWithDiscount,
  });
};

//GET /api/products/:id/similar

export const findSimilarProducts = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { maxPrice, limit } = req.query;

  const reference = await prisma.product.findUnique({
    where: { id: id as string },
  });

  if (!reference) {
    return res.status(404).json({ message: "Product not found" });
  }

  const where: any = {
    category: reference.category,
    id: { not: reference.id },
    stock: { gt: 0 },
  };

  if (maxPrice) {
    where.price = { lte: Number(maxPrice) };
  }

  const take = limit ? Math.min(Number(limit), 20) : 10;

  const similar = await prisma.product.findMany({
    where,
    orderBy: { rating: "desc" },
    take,
  });

  return res.status(200).json({
    success: true,
    referenceProduct: { ...reference, discount: getDiscount(reference) },
    similar: similar.map((p) => ({ ...p, discount: getDiscount(p) })),
  });
};

//GET /api/products/top-rated

export const getTopRatedProducts = async (req: Request, res: Response) => {
  const { category, limit } = req.query;

  const where: any = { stock: { gt: 0 } };
  if (category && category !== "all") {
    where.category = category;
  }

  const take = limit ? Math.min(Number(limit), 20) : 10;

  const products = await prisma.product.findMany({
    where,
    orderBy: { rating: "desc" },
    take,
  });

  return res.status(200).json({
    success: true,
    count: products.length,
    products: products.map((p) => ({ ...p, discount: getDiscount(p) })),
  });
};
