import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

//Login Delivery Partner
//POST /api/delivery/login

export const loginPartner = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }
  const partner = await prisma.deliveryPartner.findUnique({
    where: {
      email: email.toLowerCase() as string,
    },
  });
  if (!partner) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  if (!partner.isActive) {
    return res.status(403).json({ message: "Partner is not active" });
  }
  const isPasswordValid = await bcrypt.compare(password, partner.password);
  if (!isPasswordValid) {
    return res.status(401).json({ message: "Invalid credentials" });
  }
  const token = jwt.sign(
    { id: partner.id, role: "delivery" },
    process.env.JWT_SECRET!,
    {
      expiresIn: "30d",
    },
  );
  const { password: _, ...partnerData } = partner;

  res.status(200).json({ token, partner: partnerData });
};

//get all the orders assigned to any delivery partner
//GET /api/delivery/my-deliveries

export const getMyDeliveries = async (req: Request, res: Response) => {
  const { status } = req.query;

  const where: any = {
    deliveryPartnerId: req.partner!.id,
  };

  if (status === "active") {
    where.status = {
      in: ["Assigned", "Packed", "Out for Delivery"],
    };
  } else if (status === "completed") {
    where.status = {
      in: ["Delivered", "Cancelled"],
    };
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      user: {
        select: {
          name: true,
          email: true,
          phone: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.json({ orders });
};

//get single order details
//GET /api/delivery/my-deliveries/:id

export const getOrderDetails = async (req: Request, res: Response) => {
  const { id } = req.params;

  const order = await prisma.order.findFirst({
    where: {
      id: id as string,
      deliveryPartnerId: req.partner!.id,
    },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          phone: true,
        },
      },
    },
  });

  if (!order) {
    return res.status(404).json({ message: "Order not found" });
  }

  res.json({ order });
};

//Cmplete delivery with OTP verification
//PUT /api/delivery/my-deliveries/:id/complete

export const completeDelivery = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { otp } = req.body;

  const order = await prisma.order.findUnique({
    where: {
      id: id as string,
      deliveryPartnerId: req.partner!.id,
    },
  });

  if (!order || order.status === "Cancelled" || order.status === "Delivered") {
    return res
      .status(404)
      .json({ message: "Order not found or already completed/cancelled" });
  }

  if (order.deliveryOtp !== otp) {
    return res.status(400).json({ message: "Invalid OTP" });
  }

  const history = (order.statusHistory as any[]) || [];
  history.push({
    status: "Delivered",
    note: "Delivery completed successfully",
    timestamp: new Date().toISOString(),
  });

  const updateOrder = await prisma.order.update({
    where: {
      id: id as string,
    },
    data: {
      status: "Delivered",
      statusHistory: history,
      deliveryOtp: "",
    },
  });

  res.json({ message: "Delivery completed successfully", order: updateOrder });
};

//cancel delivery
//PUT /api/delivery/my-deliveries/:id/cancel

export const cancelDelivery = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { reason } = req.body;

  const order = await prisma.order.findUnique({
    where: {
      id: id as string,
      deliveryPartnerId: req.partner!.id,
    },
  });

  if (!order || order.status === "Cancelled" || order.status === "Delivered") {
    return res
      .status(404)
      .json({ message: "Order not found or already completed/cancelled" });
  }

  const history = (order.statusHistory as any[]) || [];
  history.push({
    status: "Cancelled",
    note: reason || "Delivery cancelled by delivery partner",
    timestamp: new Date().toISOString(),
  });

  const updateOrder = await prisma.order.update({
    where: {
      id: order.id,
    },
    data: {
      status: "Cancelled",
      statusHistory: history,
      deliveryOtp: "",
    },
  });

  res.json({ message: "Delivery cancelled successfully", order: updateOrder });
};

//Update order status by delivery partner
//PUT /api/delivery/my-deliveries/:id/status

export const updateOrderStatus = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;

  const allowedStatus = ["Packed", "Out for Delivery"];

  if (!allowedStatus.includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  const order = await prisma.order.findUnique({
    where: {
      id: id as string,
      deliveryPartnerId: req.partner!.id,
    },
  });

  if (!order || order.status === "Cancelled" || order.status === "Delivered") {
    return res
      .status(404)
      .json({ message: "Order not found or already completed/cancelled" });
  }

  const history = (order.statusHistory as any[]) || [];
  history.push({
    status: status,
    note: `Order status updated to ${status} by delivery partner`,
    timestamp: new Date().toISOString(),
  });

  const updateOrder = await prisma.order.update({
    where: {
      id: id as string,
    },
    data: {
      status: status,
      statusHistory: history,
    },
  });

  res.json({
    message: "Delivery status updated successfully",
    order: updateOrder,
  });
};

//Update Live Location
//PUT /api/delivery/my-deliveries/:id/location

export const updateLiveLocation = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { lat, lng } = req.body;

  const latitude = Number(lat);
  const longitude = Number(lng);

  if (
    lat === undefined ||
    lng === undefined ||
    isNaN(latitude) ||
    isNaN(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return res
      .status(400)
      .json({ message: "Invalid latitude or longitude coordinates" });
  }

  const order = await prisma.order.findUnique({
    where: {
      id: id as string,
      deliveryPartnerId: req.partner!.id,
      status: {
        in: ["Assigned", "Packed", "Out for Delivery"],
      },
    },
  });

  if (!order) {
    return res
      .status(404)
      .json({ message: "Order not found or already completed/cancelled" });
  }

  await prisma.order.update({
    where: {
      id: id as string,
    },
    data: {
      liveLocation: {
        lat: latitude,
        lng: longitude,
        updatedAt: new Date().toISOString(),
      },
    },
  });

  res.json({ message: "Live location updated successfully" });
};
