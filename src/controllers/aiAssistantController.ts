import { Request, Response } from "express";
import prisma from "../config/prisma.js";

// ============================================================
// Original AI Assistant endpoints (for backwards compatibility)
// ============================================================

export const calculateTotal = async (req: Request, res: Response) => {
  let { items, order_id, orderId } = req.body;
  const targetOrderId = order_id || orderId;

  if (targetOrderId && (!items || items.length === 0)) {
    const order = await prisma.order.findUnique({
      where: { id: targetOrderId },
    });
    if (!order) {
      return res
        .status(404)
        .json({ message: `Order ${targetOrderId} not found` });
    }
    const orderItems = order.items as any[];
    if (Array.isArray(orderItems)) {
      items = orderItems.map((item: any) => ({
        productId: item.product || item.productId || item.product_id,
        quantity: item.quantity,
      }));
    }
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      message: "items must be a non-empty array of { productId, quantity }",
    });
  }

  const productIds = items.map(
    (i: any) => i.productId || i.product_id || i.product,
  );
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  let subtotal = 0;
  const lineItems: any[] = [];

  for (const item of items) {
    const pId = item.productId || item.product_id || item.product;
    const product = productMap.get(pId);
    if (!product) {
      return res.status(400).json({ message: `Product ${pId} not found` });
    }
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const lineTotal = product.price * qty;
    subtotal += lineTotal;
    lineItems.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity: qty,
      lineTotal,
    });
  }

  const deliveryFee = subtotal > 50 ? 0 : 2.0;
  const tax = Math.round(subtotal * 0.18 * 100) / 100;
  const total = Math.round((subtotal + deliveryFee + tax) * 100) / 100;

  res.json({
    success: true,
    lineItems,
    subtotal,
    deliveryFee,
    tax,
    total,
    freeDeliveryThreshold: 50,
  });
};

export const checkAvailability = async (req: Request, res: Response) => {
  const { productIds, product_ids } = req.body;
  const targetProductIds = productIds || product_ids;

  if (!Array.isArray(targetProductIds) || targetProductIds.length === 0) {
    return res
      .status(400)
      .json({ message: "productIds must be a non-empty array" });
  }

  const products = await prisma.product.findMany({
    where: { id: { in: targetProductIds } },
    select: { id: true, name: true, stock: true, price: true },
  });

  const foundIds = new Set(products.map((p) => p.id));
  const notFound = targetProductIds.filter((id: string) => !foundIds.has(id));

  const available = products.filter((p) => (p.stock ?? 0) > 0);
  const outOfStock = products.filter((p) => (p.stock ?? 0) <= 0);

  res.json({
    success: true,
    available: available.map((p) => ({
      productId: p.id,
      name: p.name,
      stock: p.stock,
      price: p.price,
    })),
    outOfStock: outOfStock.map((p) => ({
      productId: p.id,
      name: p.name,
    })),
    notFound,
    summary: {
      total: targetProductIds.length,
      available: available.length,
      outOfStock: outOfStock.length,
      notFound: notFound.length,
    },
  });
};

export const findAlternatives = async (req: Request, res: Response) => {
  const { productIds, product_ids, maxBudget, max_budget } = req.body;
  const targetProductIds = productIds || product_ids;
  const targetMaxBudget = maxBudget !== undefined ? maxBudget : max_budget;

  if (!Array.isArray(targetProductIds) || targetProductIds.length === 0) {
    return res
      .status(400)
      .json({ message: "productIds must be a non-empty array" });
  }
  if (!targetMaxBudget || Number(targetMaxBudget) <= 0) {
    return res
      .status(400)
      .json({ message: "maxBudget must be a positive number" });
  }

  const budget = Number(targetMaxBudget);
  const originals = await prisma.product.findMany({
    where: { id: { in: targetProductIds } },
  });

  const currentTotal = originals.reduce((sum, p) => sum + p.price, 0);
  const alternatives: any[] = [];

  for (const product of originals) {
    const cheaper = await prisma.product.findMany({
      where: {
        category: product.category,
        id: { not: product.id },
        price: { lt: product.price },
        stock: { gt: 0 },
      },
      orderBy: { price: "asc" },
      take: 3,
    });

    alternatives.push({
      originalProduct: {
        id: product.id,
        name: product.name,
        price: product.price,
        category: product.category,
      },
      cheaperOptions: cheaper.map((c) => ({
        id: c.id,
        name: c.name,
        price: c.price,
        rating: c.rating,
        savings: Math.round((product.price - c.price) * 100) / 100,
      })),
    });
  }

  res.json({
    success: true,
    currentTotal,
    budget,
    overBudget: currentTotal > budget,
    amountOver:
      currentTotal > budget
        ? Math.round((currentTotal - budget) * 100) / 100
        : 0,
    alternatives,
  });
};

export const getDeliveryFee = async (req: Request, res: Response) => {
  const subtotal = Number(req.query.subtotal) || 0;
  const deliveryFee = subtotal > 50 ? 0 : 2.0;

  res.json({
    success: true,
    deliveryFee,
    freeDeliveryThreshold: 50,
    qualifiesForFreeDelivery: subtotal > 50,
    subtotal,
  });
};

export const getApplicableDiscounts = async (req: Request, res: Response) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      message: "items must be a non-empty array of { productId, quantity }",
    });
  }

  const productIds = items.map(
    (i: any) => i.productId || i.product_id || i.product,
  );
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
  });

  const discounts = products
    .filter((p) => p.originalPrice > p.price)
    .map((p) => {
      const discountPercent = Math.round(
        ((p.originalPrice - p.price) / p.originalPrice) * 100,
      );
      const savings = Math.round((p.originalPrice - p.price) * 100) / 100;
      return {
        productId: p.id,
        name: p.name,
        originalPrice: p.originalPrice,
        salePrice: p.price,
        discountPercent,
        savings,
      };
    });

  const totalSavings = discounts.reduce((sum, d) => {
    const item = items.find(
      (i: any) => (i.productId || i.product_id || i.product) === d.productId,
    );
    return sum + d.savings * ((item?.quantity as number) || 1);
  }, 0);

  res.json({
    success: true,
    discounts,
    totalSavings: Math.round(totalSavings * 100) / 100,
    note:
      discounts.length > 0
        ? `${discounts.length} product(s) are on sale.`
        : "No discounts available.",
  });
};

// ============================================================
// Consolidated Business Domain Tools (New Design)
// ============================================================

/**
 * searchProducts(query) -> Returns matching catalog items.
 */
export const searchProducts = async (req: Request, res: Response) => {
  const queryVal = String(req.body.query || req.query.query || "").trim();

  const products = await prisma.product.findMany({
    where: queryVal
      ? {
          OR: [
            { name: { contains: queryVal, mode: "insensitive" } },
            { category: { contains: queryVal, mode: "insensitive" } },
            { description: { contains: queryVal, mode: "insensitive" } },
          ],
        }
      : {},
    take: 10,
  });

  res.json({ success: true, products });
};

/**
 * getCart(userId) -> Retreives shopping cart items and totals.
 */
export const getCart = async (req: Request, res: Response) => {
  const { userId, user_id } = req.body;
  const targetUserId = userId || user_id;

  if (!targetUserId) {
    return res
      .status(400)
      .json({ message: "userId is required to fetch cart" });
  }

  let cart = await prisma.cart.findUnique({
    where: { userId: targetUserId },
    include: { items: { include: { product: true } } },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId: targetUserId },
      include: { items: { include: { product: true } } },
    });
  }

  const subtotal = cart.items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );

  res.json({
    success: true,
    cartId: cart.id,
    items: cart.items.map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      price: item.product.price,
      quantity: item.quantity,
      lineTotal: item.product.price * item.quantity,
      stock: item.product.stock,
    })),
    total: Math.round(subtotal * 100) / 100,
  });
};

/**
 * modifyCart(userId, productId, action, quantity) -> Handles insertion, subtraction, or deletion.
 */
export const modifyCart = async (req: Request, res: Response) => {
  const { userId, user_id, productId, product_id, action, quantity } = req.body;
  const targetUserId = userId || user_id;
  const targetProductId = productId || product_id;
  const act = String(action || "add")
    .toLowerCase()
    .trim();
  const qty = Number(quantity) || 1;

  if (!targetUserId) {
    return res
      .status(400)
      .json({ message: "userId is required to modify cart" });
  }

  let cart = await prisma.cart.findUnique({ where: { userId: targetUserId } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { userId: targetUserId } });
  }

  if (act === "clear") {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    return res.json({ success: true, message: "Cart cleared" });
  }

  if (!targetProductId) {
    return res
      .status(400)
      .json({ message: "productId is required for this action" });
  }

  const product = await prisma.product.findUnique({
    where: { id: targetProductId },
  });
  if (!product) {
    return res.status(404).json({ message: "Product not found" });
  }

  const existingItem = await prisma.cartItem.findUnique({
    where: {
      cartId_productId: { cartId: cart.id, productId: targetProductId },
    },
  });

  if (act === "add") {
    const currentQty = existingItem ? existingItem.quantity : 0;
    const newQty = currentQty + qty;

    // Check stock boundaries
    if (product.stock !== null && newQty > product.stock) {
      return res.status(400).json({
        message: `Stock exceeded. Available capacity: ${product.stock - currentQty}. Asked: ${qty}.`,
      });
    }

    if (existingItem) {
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQty },
      });
    } else {
      await prisma.cartItem.create({
        data: { cartId: cart.id, productId: targetProductId, quantity: qty },
      });
    }
  } else if (act === "remove") {
    if (!existingItem) {
      return res.status(400).json({ message: "Product is not in the cart" });
    }
    const newQty = existingItem.quantity - qty;
    if (newQty <= 0) {
      await prisma.cartItem.delete({ where: { id: existingItem.id } });
    } else {
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQty },
      });
    }
  } else {
    return res.status(400).json({
      message: "Invalid action type. Supported: 'add', 'remove', 'clear'",
    });
  }

  const updatedCart = await prisma.cart.findUnique({
    where: { userId: targetUserId },
    include: { items: { include: { product: true } } },
  });

  const subtotal =
    updatedCart?.items.reduce(
      (sum, item) => sum + item.product.price * item.quantity,
      0,
    ) || 0;

  res.json({
    success: true,
    items:
      updatedCart?.items.map((item) => ({
        productId: item.product.id,
        name: item.product.name,
        price: item.product.price,
        quantity: item.quantity,
        lineTotal: item.product.price * item.quantity,
      })) || [],
    total: Math.round(subtotal * 100) / 100,
  });
};

/**
 * getOrders(userId, query) -> Returns relevant user orders and shipping ETAs.
 */
export const getOrders = async (req: Request, res: Response) => {
  const { userId, user_id, query } = req.body;
  const targetUserId = userId || user_id;
  const searchStr = String(query || "")
    .toLowerCase()
    .trim();

  if (!targetUserId) {
    return res
      .status(400)
      .json({ message: "userId is required to query orders" });
  }

  let orders: any[] = [];

  if (searchStr === "latest" || searchStr === "recent") {
    const latestOrder = await prisma.order.findFirst({
      where: { userId: targetUserId },
      orderBy: { createdAt: "desc" },
    });
    orders = latestOrder ? [latestOrder] : [];
  } else if (searchStr && searchStr !== "all") {
    orders = await prisma.order.findMany({
      where: {
        userId: targetUserId,
        OR: [
          { id: { contains: searchStr, mode: "insensitive" } },
          { status: { contains: searchStr, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
    });
  } else {
    orders = await prisma.order.findMany({
      where: { userId: targetUserId },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
  }

  res.json({
    success: true,
    orders: orders.map((o) => ({
      orderId: o.id,
      status: o.status,
      total: o.total,
      subtotal: o.subtotal,
      tax: o.tax,
      deliveryFee: o.deliveryFee,
      createdAt: o.createdAt,
      items: o.items,
      shippingAddress: o.shippingAddress,
      etaMinutes:
        o.status.toLowerCase() === "placed"
          ? 45
          : o.status.toLowerCase() === "assigned"
            ? 30
            : o.status.toLowerCase() === "picked_up"
              ? 15
              : 0,
    })),
  });
};

/**
 * searchDeals(query) -> Returns discount bargins of the store.
 */
export const searchDeals = async (req: Request, res: Response) => {
  const queryVal = String(req.body.query || req.query.query || "").trim();

  const deals = await prisma.product.findMany({
    where: {
      originalPrice: { gt: 0 },
      OR: queryVal
        ? [
            { name: { contains: queryVal, mode: "insensitive" } },
            { category: { contains: queryVal, mode: "insensitive" } },
          ]
        : undefined,
    },
    take: 10,
  });

  const bargains = deals.filter((d) => (d.originalPrice ?? 0) > d.price);

  res.json({
    success: true,
    deals: bargains.map((d) => ({
      productId: d.id,
      name: d.name,
      price: d.price,
      originalPrice: d.originalPrice,
      discountPercent: Math.round(
        ((d.originalPrice - d.price) / d.originalPrice) * 100,
      ),
      stock: d.stock,
      category: d.category,
    })),
  });
};

/**
 * searchReviews(productId / query) -> Retrieves reviews of a given product.
 */
export const searchReviews = async (req: Request, res: Response) => {
  const { productId, product_id, query } = req.body;
  const targetProductId = productId || product_id;
  const productSearch = String(query || "").trim();

  let finalProductId = targetProductId;

  if (!finalProductId && productSearch) {
    const matchedProduct = await prisma.product.findFirst({
      where: {
        OR: [
          { name: { contains: productSearch, mode: "insensitive" } },
          { category: { contains: productSearch, mode: "insensitive" } },
        ],
      },
    });
    if (matchedProduct) {
      finalProductId = matchedProduct.id;
    } else {
      return res.status(404).json({
        success: false,
        message: `Product matching '${productSearch}' not found.`,
      });
    }
  }

  if (!finalProductId) {
    return res.status(400).json({
      message: "productId or query search terms required to look reviews up",
    });
  }

  const product = await prisma.product.findUnique({
    where: { id: finalProductId },
  });
  if (!product) {
    return res.status(404).json({ message: "Product not found" });
  }

  const reviews = await prisma.review.findMany({
    where: { productId: finalProductId },
    include: { user: { select: { name: true } } },
    take: 5,
  });

  res.json({
    success: true,
    productId: product.id,
    productName: product.name,
    rating: product.rating,
    reviewCount: product.reviewCount,
    reviews: reviews.map((r) => ({
      user: r.user.name,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    })),
  });
};

/**
 * getProductCatalog() -> Returns ALL products with static fields only.
 * Used by the Python RAG service to build product embeddings.
 * Does NOT include price/stock (those are live data fetched via tools).
 */
export const getProductCatalog = async (req: Request, res: Response) => {
  const products = await prisma.product.findMany({
    select: {
      id: true,
      name: true,
      category: true,
      description: true,
    },
  });

  res.json({ success: true, products });
};
