import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import { asyncHandler, created, HttpError, ok } from "../utils/http.js";
import { appendStatusHistory, generateOtp, isTerminal } from "../domain/constants.js";
import { toJson } from "../utils/json.js";

/** Card orders that were never paid for are excluded from admin figures. */
const paidOrCod = { NOT: { paymentMethod: "Card", isPaid: false } } as const;

// GET /api/admin/stats
export const getDashboardStats = asyncHandler(async (_req: Request, res: Response) => {
  // Previously this destructured 5 names from a 6-promise array, so
  // `recentOrders` silently received the delivery-partner *count* and the
  // actual orders were discarded. Named destructuring keeps the two in step.
  const [totalOrders, totalUsers, totalProducts, outOfStock, totalPartners, recentOrders] =
    await Promise.all([
      prisma.order.count({ where: paidOrCod }),
      prisma.user.count(),
      prisma.product.count(),
      prisma.product.count({ where: { stock: 0 } }),
      prisma.deliveryPartner.count(),
      prisma.order.findMany({
        where: paidOrCod,
        orderBy: { createdAt: "desc" },
        take: 8,
        include: {
          user: { select: { id: true, name: true, email: true } },
          deliveryPartner: { select: { id: true, name: true, phone: true } },
        },
      }),
    ]);

  ok(res, {
    totalOrders,
    totalUsers,
    totalProducts,
    outOfStock,
    // The dashboard UI reads this; it was never returned before.
    totalPartners,
    recentOrders,
  });
});

// GET /api/admin/delivery-partners
export const getDeliveryPartners = asyncHandler(async (_req: Request, res: Response) => {
  const partners = await prisma.deliveryPartner.findMany({
    orderBy: { createdAt: "desc" },
    omit: { password: true },
  });

  ok(res, partners);
});

// POST /api/admin/delivery-partners
export const createDeliveryPartner = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, phone, password, vehicleType } = req.body as {
    name: string;
    email: string;
    phone: string;
    password: string;
    vehicleType: string;
  };

  const clash = await prisma.deliveryPartner.findFirst({
    where: { OR: [{ email }, { phone }] },
  });
  if (clash) {
    throw new HttpError(
      409,
      "A delivery partner with that email or phone already exists",
      "PARTNER_EXISTS",
    );
  }

  const partner = await prisma.deliveryPartner.create({
    data: {
      name,
      email,
      phone,
      password: await bcrypt.hash(password, 10),
      vehicleType,
    },
    omit: { password: true },
  });

  created(res, partner);
});

// PUT /api/admin/delivery-partners/:id
export const updateDeliveryPartner = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const body = req.body as {
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
    vehicleType?: string;
    isActive?: boolean;
  };

  const existing = await prisma.deliveryPartner.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Partner not found", "PARTNER_NOT_FOUND");

  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.email !== undefined) data.email = body.email;
  if (body.phone !== undefined) data.phone = body.phone;
  if (body.vehicleType !== undefined) data.vehicleType = body.vehicleType;
  // `!== undefined`, not a truthiness check: the old `if (isActive)` dropped
  // `false`, so a partner could never be deactivated.
  if (body.isActive !== undefined) data.isActive = body.isActive;
  if (body.password !== undefined) data.password = await bcrypt.hash(body.password, 10);

  const partner = await prisma.deliveryPartner.update({
    where: { id },
    data,
    omit: { password: true },
  });

  ok(res, partner);
});

// POST /api/admin/orders/:id/assign-partner
export const assignDeliveryPartner = asyncHandler(async (req: Request, res: Response) => {
  const { partnerId } = req.body as { partnerId: string };
  const orderId = req.params.id as string;

  // Both lookups were previously unchecked and dereferenced with `!`, so a bad
  // id produced a TypeError and a 500 instead of a 404.
  const [order, partner] = await Promise.all([
    prisma.order.findUnique({ where: { id: orderId } }),
    prisma.deliveryPartner.findUnique({ where: { id: partnerId } }),
  ]);

  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
  if (!partner) throw new HttpError(404, "Partner not found", "PARTNER_NOT_FOUND");

  if (isTerminal(order.status)) {
    throw new HttpError(409, `Order is already ${order.status}`, "ORDER_TERMINAL");
  }
  if (!partner.isActive) {
    throw new HttpError(409, "Partner is not active", "PARTNER_INACTIVE");
  }

  const shouldAdvance = order.status === "Placed" || order.status === "Confirmed";

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      deliveryPartnerId: partner.id,
      // 6 digits, matching the client's OTP input. The previous formula
      // (1000000 + random*900000) produced 7 digits, which the UI could not
      // submit — making manual assignment impossible to complete.
      deliveryOtp: generateOtp(),
      ...(shouldAdvance
        ? {
            status: "Assigned",
            statusHistory: toJson(
              appendStatusHistory(order.statusHistory, {
                status: "Assigned",
                note: `Order assigned to ${partner.name}`,
              }),
            ),
          }
        : {}),
    },
    include: {
      deliveryPartner: { select: { id: true, name: true, phone: true } },
    },
  });

  // Returns the updated order; the previous version returned the stale one, so
  // the UI never saw the new status, partner or OTP without a refetch.
  ok(res, updated);
});
