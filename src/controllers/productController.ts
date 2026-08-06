import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
//GET api/products/flash-deals

const getDiscount = (product: any) => {
  if (product.originalPrice <= product.price) return 0;

  return Math.round(
    ((product.originalPrice - product.price) / product.originalPrice) * 100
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
  const { category, search, minPrice, maxPrice, sort } = req.query;

  const where: any = {
    stock: {
      gt: 0,
    },
  };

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

    if (minPrice)
        where.price.gte = Number(minPrice);

    if (maxPrice)
        where.price.lte = Number(maxPrice);

}

  const orderBy: any = {};

  if (sort === "price-low") {
    orderBy.price = "asc";
  } else if (sort === "price-high") {
    orderBy.price = "desc";
  } else {
    orderBy.createdAt = "desc";
  }

  const products = await prisma.product.findMany({
    where,
    orderBy,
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

    if (!name || !price || !originalPrice || !image || !category) {
      return res.status(400).json({
        message: "Missing required fields",
      });
    }

    const newProduct = await prisma.product.create({
      data: {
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
    const { name, description, price, originalPrice, image, category, unit, stock, isOrganic, rating, reviewCount } = req.body;

    if (!name || !price || !originalPrice || !image || !category) {
      return res.status(400).json({
        message: "Missing required fields",
      });
    }

    const updatedProduct = await prisma.product.update({
      where: {
        id: id as string,
      },
      data: {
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
      },
    });

    return res.status(200).json({
      success: true,
      message: "Product updated successfully",
      product: updatedProduct,
    });
};


//DELETE /api/products/:id

export const deleteProduct = async (req: Request, res: Response) => {
  
    const { id  } = req.params;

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