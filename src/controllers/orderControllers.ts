import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import { inngest } from "../inngest/inngest.js";
import { asyncHandler, created, HttpError, ok } from "../utils/http.js";
import { toJson } from "../utils/json.js";
import { calculateTotals } from "../config/pricing.js";
import { appendStatusHistory, isTerminal, OrderStatus } from "../domain/constants.js";

interface ValidatedOrderItem {
  product: string;
  quantity: number;
}

/** Snapshot of a product at the moment of ordering. */
interface OrderItemSnapshot {
  product: string;
  name: string;
  image: string;
  price: number;
  quantity: number;
  unit: string;
}

// POST /api/orders
export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const { items, shippingAddress, paymentMethod } = req.body as {
    items: ValidatedOrderItem[];
    shippingAddress: Record<string, unknown>;
    paymentMethod: string;
  };

  // Everything that mutates state happens inside one transaction, and the
  // response is sent only after it commits. Previously `res.json()` fired
  // before stock was decremented, so a later failure tried to write to an
  // already-sent response.
  const order = await prisma.$transaction(async (tx) => {
    const products = await tx.product.findMany({
      where: { id: { in: items.map((item) => item.product) } },
    });
    const productById = new Map(products.map((product) => [product.id, product]));

    const orderItems: OrderItemSnapshot[] = items.map((item) => {
      const product = productById.get(item.product);
      if (!product) {
        throw new HttpError(400, `Product ${item.product} not found`, "PRODUCT_NOT_FOUND");
      }
      return {
        product: product.id,
        name: product.name,
        // `image` and `unit` were never persisted, which is why order
        // thumbnails and unit labels were blank on every order screen.
        image: product.image,
        price: product.price,
        quantity: item.quantity,
        unit: product.unit,
      };
    });

    // Conditional decrement: `updateMany` with `stock >= quantity` in the WHERE
    // makes the check and the decrement a single atomic statement, so two
    // concurrent checkouts cannot both claim the last unit.
    for (const item of orderItems) {
      const { count } = await tx.product.updateMany({
        where: { id: item.product, stock: { gte: item.quantity } },
        data: { stock: { decrement: item.quantity } },
      });
      if (count === 0) {
        throw new HttpError(409, `${item.name} is out of stock`, "OUT_OF_STOCK");
      }
    }

    const totals = calculateTotals(
      orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    );

    return tx.order.create({
      data: {
        userId: req.user!.id,
        items: toJson(orderItems),
        shippingAddress: toJson(shippingAddress),
        paymentMethod,
        ...totals,
        // The first history entry said "pending" while `status` defaulted to
        // "Placed", so the tracking timeline's first step never lit up.
        status: "Placed",
        statusHistory: toJson(
          appendStatusHistory([], {
            status: "Placed",
            note: "Order placed successfully",
          }),
        ),
      },
    });
  });

  created(res, order);

  // Fire-and-forget after the response. Errors are swallowed deliberately: the
  // order is already committed, and an Inngest outage must not surface as a
  // failed checkout (nor write to a response that has already been sent).
  void (async () => {
    for (const item of order.items as unknown as OrderItemSnapshot[]) {
      await inngest.send({
        name: "inventory/stock.updated",
        data: { productId: item.product },
      });
    }
    await inngest.send({ name: "order/placed", data: { orderId: order.id } });
  })().catch((error) => console.error("[inngest] failed to emit order events", error));
});

// GET /api/orders
export const getUserOrders = asyncHandler(async (req: Request, res: Response) => {
  const { status } = (req.validatedQuery ?? {}) as { status?: OrderStatus };

  const orders = await prisma.order.findMany({
    where: {
      userId: req.user!.id,
      // Hide card orders that were never paid for.
      NOT: { paymentMethod: "Card", isPaid: false },
      ...(status ? { status } : {}),
    },
    include: {
      deliveryPartner: { select: { id: true, name: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  ok(res, orders);
});

// GET /api/orders/all  (admin) — registered before /:id, see orderRoutes.ts
export const getAllOrders = asyncHandler(async (_req: Request, res: Response) => {
  const orders = await prisma.order.findMany({
    where: { NOT: { paymentMethod: "Card", isPaid: false } },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      deliveryPartner: {
        select: { id: true, name: true, phone: true, email: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  ok(res, orders);
});

// GET /api/orders/:id
export const getOrder = asyncHandler(async (req: Request, res: Response) => {
  const order = await prisma.order.findFirst({
    where: { id: req.params.id as string, userId: req.user!.id },
    include: {
      deliveryPartner: {
        select: {
          id: true,
          name: true,
          phone: true,
          avatar: true,
          // Was `vechicleType` — a typo against the schema field, which made
          // Prisma throw and 500 every single-order fetch.
          vehicleType: true,
        },
      },
    },
  });

  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");

  ok(res, order);
});

// PUT /api/orders/:id/status  (admin)
export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  // Was `req.body()` — called as a function, so this threw on every request.
  const { status, note } = req.body as { status: OrderStatus; note: string };

  // No `userId` filter: this is an admin endpoint, and scoping it to the
  // admin's own orders meant they could never manage anyone else's.
  const order = await prisma.order.findUnique({
    where: { id: req.params.id as string },
  });

  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");

  if (isTerminal(order.status)) {
    throw new HttpError(
      409,
      `Order is already ${order.status}`,
      "ORDER_TERMINAL",
    );
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status,
      statusHistory: toJson(
        appendStatusHistory(order.statusHistory, {
          status,
          note: note || `Status updated to ${status}`,
        }),
      ),
    },
  });

  // Returns the updated order; the previous version returned the stale one.
  ok(res, updated);
});

// GET /api/orders/:id/location
export const getOrderLocation = asyncHandler(async (req: Request, res: Response) => {
  const order = await prisma.order.findFirst({
    where: { id: req.params.id as string, userId: req.user!.id },
    select: { liveLocation: true, status: true },
  });

  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");

  ok(res, { liveLocation: order.liveLocation, status: order.status });
});
