import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";

export const getDashboardStats = async (req: Request, res: Response) => {
  const [
    totalOrders,
    totalUsers,
    totalProducts,
    outOfStock,
    _totalPartners,
    recentOrders,
  ] = await Promise.all([
    prisma.order.count({
      where: {
        NOT: {
          paymentmethod: "card",
          isPaid: false,
        },
      },
    }),
    prisma.user.count(),
    prisma.product.count(),
    prisma.product.count({
      where: {
        stock: 0,
      },
    }),
    prisma.deliveryPartner.count(),
    prisma.order.findMany({
      where: {
        NOT: {
          paymentmethod: "card",
          isPaid: false,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 8,
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
        deliveryPartner: {
          select: {
            name: true,
            phone: true,
          },
        },
      },
    }),
  ]);

  return res.status(200).json({
    totalOrders,
    totalUsers,
    totalProducts,
    outOfStock,
    recentOrders,
  });
};

// getting delivery partners list for the admin panel

export const getDeliveryPartners = async (req: Request, res: Response) => {
  const deliveryPartners = await prisma.deliveryPartner.findMany({
    orderBy: {
      createdAt: "desc",
    },
  });
  return res.status(200).json(deliveryPartners);
};

//create new delivery partner profile

export const createDeliveryPartner = async (req: Request, res: Response) => {
  const { name, email, phone, password, vehicleType } = req.body;

  if (!name || !email || !phone || !password || !vehicleType) {
    return res.status(400).json({ message: "All fields are required" });
  }

  //encrypt the password

  const hashedPassword = await bcrypt.hash(password, 10);

  const deliveryPartner = await prisma.deliveryPartner.create({
    data: {
      name,
      email: email.toLowerCase(),
      phone,
      password: hashedPassword,
      vehicleType,
    },
  });
  return res.status(201).json(deliveryPartner);
};

//update delivery partner profile

export const updateDeliveryPartner = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, email, phone, password, vehicleType, isActive } = req.body;

  //only update whats given

  const data: any = {};
  if (name) data.name = name;
  if (email) data.email = email.toLowerCase();
  if (phone) data.phone = phone;
  if (password) data.password = await bcrypt.hash(password, 10);
  if (vehicleType) data.vehicleType = vehicleType;
  if (isActive !== undefined) data.isActive = isActive;

  try {
    const partner = await prisma.deliveryPartner.update({
      where: {
        id: id as string,
      },
      data,
    });
    return res.status(200).json(partner);
  } catch (error) {
    console.log(error);
    return res.status(404).json({ message: "Partner not found" });
  }
};

//assign delivery partner for order

export const assignDeliveryPartner = async (req: Request, res: Response) => {
  const { partnerId } = req.body;
  const { id } = req.params;

  const order = await prisma.order.findUnique({
    where: {
      id: id as string,
    },
  });

  if (!order) {
    return res.status(404).json({ message: "Order not found" });
  }

  const partner = await prisma.deliveryPartner.findUnique({
    where: {
      id: partnerId as string,
    },
  });

  if (!partner) {
    return res.status(404).json({ message: "Delivery partner not found" });
  }

  const opt = String(Math.floor(100000 + Math.random() * 900000));

  let status = order.status;

  const history: any = Array.isArray(order.statusHistory)
    ? order.statusHistory
    : [];

  if (order.status === "Placed" || order.status === "Confirmed") {
    status = "Assigned";
    history.push({
      status: "Assigned",
      note: `Order assigned to ${partner.name}`,
      timestamp: new Date().toISOString(),
    });
  }

  const updatedOrder = await prisma.order.update({
    where: {
      id: order.id,
    },
    data: {
      status,
      statusHistory: history,
      deliveryPartnerId: partner.id,
      deliveryOtp: opt,
    },
    include: {
      deliveryPartner: {
        select: {
          id: true,
          name: true,
          phone: true,
          avatar: true,
          vehicleType: true,
        },
      },
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });

  res.json({
    order: updatedOrder,
  });
};
