import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { asyncHandler, HttpError, ok } from "../utils/http.js";
import {
  ACTIVE_DELIVERY_STATUSES,
  appendStatusHistory,
  isTerminal,
} from "../domain/constants.js";
import { toJson } from "../utils/json.js";

const jwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return secret;
};

/**
 * Every partner-scoped lookup goes through this, so an order is only ever
 * visible to the partner it is assigned to. `getOrderDetails` previously
 * filtered on `id` alone, which let any partner read any order — including the
 * customer's name, email, phone, address and the delivery OTP.
 */
const findOwnOrder = async (orderId: string, partnerId: string) =>
  prisma.order.findFirst({
    where: { id: orderId, deliveryPartnerId: partnerId },
  });

// POST /api/delivery/login
export const loginPartner = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };

  const partner = await prisma.deliveryPartner.findUnique({ where: { email } });

  if (!partner || !(await bcrypt.compare(password, partner.password))) {
    throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  if (!partner.isActive) {
    throw new HttpError(403, "This account has been deactivated", "PARTNER_INACTIVE");
  }

  const token = jwt.sign({ id: partner.id, role: "delivery" }, jwtSecret(), {
    expiresIn: "30d",
  });

  const { password: _password, ...safePartner } = partner;

  ok(res, { token, partner: safePartner });
});

// GET /api/delivery/my-deliveries
export const getMyDeliveries = asyncHandler(async (req: Request, res: Response) => {
  const { status } = (req.validatedQuery ?? {}) as { status?: "active" | "completed" };

  const orders = await prisma.order.findMany({
    where: {
      deliveryPartnerId: req.partner!.id,
      ...(status === "active"
        ? { status: { in: [...ACTIVE_DELIVERY_STATUSES] } }
        : status === "completed"
          ? { status: { in: ["Delivered", "Cancelled"] } }
          : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  ok(res, orders);
});

// GET /api/delivery/my-deliveries/:id
export const getOrderDetails = asyncHandler(async (req: Request, res: Response) => {
  const order = await prisma.order.findFirst({
    where: { id: req.params.id as string, deliveryPartnerId: req.partner!.id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
    },
  });

  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");

  ok(res, order);
});

// PUT /api/delivery/my-deliveries/:id/status
export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.body as { status: "Packed" | "Out for Delivery" };

  const order = await findOwnOrder(req.params.id as string, req.partner!.id);
  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
  if (isTerminal(order.status)) {
    throw new HttpError(409, `Order is already ${order.status}`, "ORDER_TERMINAL");
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status,
      statusHistory: toJson(
        appendStatusHistory(order.statusHistory, {
          status,
          note: `Order status updated to ${status} by delivery partner`,
        }),
      ),
    },
  });

  ok(res, updated);
});

// PUT /api/delivery/my-deliveries/:id/complete
export const completeDelivery = asyncHandler(async (req: Request, res: Response) => {
  const { otp } = req.body as { otp: string };

  const order = await findOwnOrder(req.params.id as string, req.partner!.id);
  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
  if (isTerminal(order.status)) {
    throw new HttpError(409, `Order is already ${order.status}`, "ORDER_TERMINAL");
  }

  if (!order.deliveryOtp || order.deliveryOtp !== otp) {
    throw new HttpError(400, "Invalid OTP", "INVALID_OTP");
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: "Delivered",
      // Was `date:` here and in cancel, but `timestamp:` everywhere else — so
      // the Delivered and Cancelled steps rendered with no time on the client.
      statusHistory: toJson(
        appendStatusHistory(order.statusHistory, {
          status: "Delivered",
          note: "Delivery completed successfully",
        }),
      ),
      deliveryOtp: "",
    },
  });

  ok(res, updated);
});

// PUT /api/delivery/my-deliveries/:id/cancel
export const cancelDelivery = asyncHandler(async (req: Request, res: Response) => {
  const { reason } = req.body as { reason: string };

  const order = await findOwnOrder(req.params.id as string, req.partner!.id);
  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
  if (isTerminal(order.status)) {
    throw new HttpError(409, `Order is already ${order.status}`, "ORDER_TERMINAL");
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: "Cancelled",
      statusHistory: toJson(
        appendStatusHistory(order.statusHistory, {
          status: "Cancelled",
          note: reason || "Delivery cancelled by delivery partner",
        }),
      ),
      deliveryOtp: "",
    },
  });

  ok(res, updated);
});

// PUT /api/delivery/my-deliveries/:id/location
export const updateLiveLocation = asyncHandler(async (req: Request, res: Response) => {
  const { lat, lng } = req.body as { lat: number; lng: number };

  const order = await prisma.order.findFirst({
    where: {
      id: req.params.id as string,
      deliveryPartnerId: req.partner!.id,
      status: { in: [...ACTIVE_DELIVERY_STATUSES] },
    },
  });

  if (!order) {
    throw new HttpError(404, "No active order found", "ORDER_NOT_FOUND");
  }

  await prisma.order.update({
    where: { id: order.id },
    data: { liveLocation: { lat, lng, updatedAt: new Date().toISOString() } },
  });

  ok(res, { lat, lng });
});
