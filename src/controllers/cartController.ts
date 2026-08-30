import { Request, Response } from "express";
import prisma from "../config/prisma.js";

// Helper: get or create cart for the authenticated user

async function getOrCreateCart(userId: string) {
  let cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              originalPrice: true,
              image: true,
              stock: true,
              unit: true,
              category: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                price: true,
                originalPrice: true,
                image: true,
                stock: true,
                unit: true,
                category: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  }

  return cart;
}

//GET /api/cart

export const getCart = async (req: Request, res: Response) => {
  const cart = await getOrCreateCart(req.user!.id);

  const items = cart.items.map((ci) => ({
    productId: ci.productId,
    name: ci.product.name,
    price: ci.product.price,
    originalPrice: ci.product.originalPrice,
    quantity: ci.quantity,
    image: ci.product.image,
    unit: ci.product.unit,
    category: ci.product.category,
    stock: ci.product.stock,
    subtotal: ci.product.price * ci.quantity,
  }));

  const total = items.reduce((sum, i) => sum + i.subtotal, 0);

  res.json({
    success: true,
    cartId: cart.id,
    itemCount: items.length,
    items,
    total: Math.round(total * 100) / 100,
  });
};

//POST /api/cart/items

export const addToCart = async (req: Request, res: Response) => {
  const { productId, quantity } = req.body;

  if (!productId) {
    return res.status(400).json({ message: "productId is required" });
  }

  const qty = Math.max(1, Math.floor(Number(quantity) || 1));

  // Validate product exists and has stock
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, name: true, stock: true },
  });

  if (!product) {
    return res.status(404).json({ message: "Product not found" });
  }

  if ((product.stock ?? 0) < qty) {
    return res.status(400).json({
      message: `Insufficient stock for ${product.name}. Available: ${product.stock}`,
    });
  }

  const cart = await getOrCreateCart(req.user!.id);

  // Check if product already in cart
  const existingItem = cart.items.find((ci) => ci.productId === productId);

  if (existingItem) {
    const newQty = existingItem.quantity + qty;
    if ((product.stock ?? 0) < newQty) {
      return res.status(400).json({
        message: `Cannot add ${qty} more. Stock: ${product.stock}, already in cart: ${existingItem.quantity}`,
      });
    }

    await prisma.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity: newQty },
    });
  } else {
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId, quantity: qty },
    });
  }

  res.status(201).json({
    success: true,
    message: `Added ${qty}x ${product.name} to cart`,
  });
};

//DELETE /api/cart/items/:productId

export const removeFromCart = async (req: Request, res: Response) => {
  const productId = req.params.productId as string;

  const cart = await getOrCreateCart(req.user!.id);

  const item = cart.items.find((ci) => ci.productId === productId);
  if (!item) {
    return res.status(404).json({ message: "Product not found in cart" });
  }

  await prisma.cartItem.delete({ where: { id: item.id } });

  res.json({ success: true, message: "Product removed from cart" });
};

//PUT /api/cart/items/:productId

export const updateCartQuantity = async (req: Request, res: Response) => {
  const productId = req.params.productId as string;
  const { quantity } = req.body;

  if (quantity === undefined) {
    return res.status(400).json({ message: "quantity is required" });
  }

  const qty = Math.max(1, Math.floor(Number(quantity)));
  if (isNaN(qty)) {
    return res
      .status(400)
      .json({ message: "quantity must be a positive number" });
  }

  // Stock check
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, name: true, stock: true },
  });

  if (!product) {
    return res.status(404).json({ message: "Product not found" });
  }

  if ((product.stock ?? 0) < qty) {
    return res.status(400).json({
      message: `Insufficient stock. Available: ${product.stock}, requested: ${qty}`,
    });
  }

  const cart = await getOrCreateCart(req.user!.id);

  const item = cart.items.find((ci) => ci.productId === productId);
  if (!item) {
    return res.status(404).json({ message: "Product not found in cart" });
  }

  await prisma.cartItem.update({
    where: { id: item.id },
    data: { quantity: qty },
  });

  res.json({
    success: true,
    message: `Updated ${product.name} quantity to ${qty}`,
  });
};

//DELETE /api/cart

export const clearCart = async (req: Request, res: Response) => {
  const cart = await prisma.cart.findUnique({
    where: { userId: req.user!.id },
  });

  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  }

  res.json({ success: true, message: "Cart cleared" });
};
