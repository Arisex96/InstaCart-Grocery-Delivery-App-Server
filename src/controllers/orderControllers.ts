import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import { inngest } from "../inngest/inngest.js";

//Post /api/orders

export const createOrder = async (req: Request, res: Response) => {
  const { items, shippingAddress, PaymentMethod } = req.body;

  //check if items where send in req and if send they are empty or not
  if (!items || items.length === 0) {
    return res.status(400).json({
      message: "items are required",
    });
  }

  //get all the products

  const ProdustIds = items.map((it: any) => it.product);

  const Products = await prisma.product.findMany({
    where: {
      id: {
        in: ProdustIds,
      },
    },
  });

  const ProductMap: Record<string, (typeof Products)[0] | null> = {};

  Products.forEach((it) => {
    ProductMap[it.id] = it;
  });

  //check if the product is in the stock
  for (const item of items) {
    const product = ProductMap[item.product];
    if (!product) {
      return res.status(400).json({
        message: `Product ${item.product} not found`,
      });
    }
    if (typeof item.quantity !== "number" || item.quantity <= 0) {
      return res.status(400).json({
        message: `Quantity for product ${product.name} must be a positive number`,
      });
    }
    if (product.stock !== null && product.stock < item.quantity) {
      return res.status(400).json({
        message: `Product ${product.name} is out of stock`,
      });
    }
  }

  const orderItems = items.map((it: any) => {
    const product = ProductMap[it.product];

    if (!product) throw new Error(`Product ${it.product} not found`);
    return {
      product: product.id,
      name: product.name,
      price: product.price,
      quantity: it.quantity,
      image: product.image,
      unit: product.unit,
    };
  });

  const subtotal = orderItems.reduce(
    (acc: number, it: any) => acc + it.price * it.quantity,
    0,
  );

  const deliveryFee = subtotal > 50 ? 0 : 2.0;

  const tax = Math.round(subtotal * 0.18 * 100) / 100;

  const total = Math.round((subtotal + deliveryFee + tax) * 100) / 100;

  const order = await prisma.order.create({
    data: {
      userId: req.user!.id,
      items: orderItems,
      shippingAddress: shippingAddress,
      paymentmethod: PaymentMethod,
      subtotal: subtotal,
      deliveryFee: deliveryFee,
      tax: tax,
      total: total,
      statusHistory: [
        {
          status: "Placed",
          timestamp: new Date().toISOString(),
          note: "Order placed successfully",
        },
      ],
    },
  });

  if (PaymentMethod === "card") {
    //stripe payment
  }

  //decrease stock of each item

  for (const it of orderItems) {
    await prisma.product.update({
      where: { id: it.product },
      data: {
        stock: {
          decrement: it.quantity,
        },
      },
    });
  }

  //send stock update event

  for (const it of orderItems) {
    await inngest.send({
      name: "inventory/stock.updated",
      data: {
        productId: it.product,
      },
    });
  }

  await inngest.send({
    name: "order/placed",
    data: {
      orderId: order.id,
    },
  });

  res.json({
    message: "Order created successfully",
    order,
  });
};

//get isers order
//GET api/orders

export const getUserOrders = async (req: Request, res: Response) => {
  const { status } = req.query;

  const where: any = {
    userId: req.user!.id,
    NOT: [
      {
        paymentmethod: "card",
        isPaid: false,
      },
    ],
  };

  if (status) {
    where.status = status;
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      deliveryPartner: {
        select: {
          id: true,
          name: true,
          phone: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.json(orders);
};

//Get single order
//GET /api/orders/:id

export const getOrder = async (req: Request, res: Response) => {
  const { id } = req.params;

  const order = await prisma.order.findUnique({
    where: {
      id: id as string,
      userId: req.user!.id,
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
    },
  });

  if (!order) {
    return res.status(404).json({
      message: "Order not found",
    });
  }

  res.json(order);
};

//update order status (admin)
// PUT /api/orders/:id/status

export const updateOrderStatus = async (req: Request, res: Response) => {
  const { status, note } = req.body;

  const allowedStatuses = [
    "Placed",
    "Confirmed",
    "Assigned",
    "Packed",
    "Out for Delivery",
    "Delivered",
    "Cancelled",
  ];
  if (status && !allowedStatuses.includes(status)) {
    return res.status(400).json({
      message: `Invalid status. Allowed statuses are: ${allowedStatuses.join(", ")}`,
    });
  }

  const order = await prisma.order.findUnique({
    where: {
      id: req.params.id as string,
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

  if (!order) {
    return res.status(404).json({
      message: "Order not found",
    });
  }

  const statusHistory = Array.isArray(order.statusHistory)
    ? [...order.statusHistory]
    : [];

  statusHistory.push({
    status: status,
    timestamp: new Date().toISOString(),
    note: note || `Order status updated to ${status}`,
  });

  const updatedOrder = await prisma.order.update({
    where: {
      id: req.params.id as string,
    },
    data: {
      status: status,
      statusHistory: statusHistory,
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
    message: "Order status updated successfully",
    order: updatedOrder,
  });
};

// Get all order (admin)
// GET /api/orders/all

export const getAllOrders = async (req: Request, res: Response) => {
  const orders = await prisma.order.findMany({
    where: {
      NOT: {
        paymentmethod: "card",
        isPaid: false,
      },
    },
    include: {
      user: {
        select: {
          name: true,
          email: true,
        },
      },
      deliveryPartner: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.json(orders);
};

//Get order location
// GET /api/orders/:id/location

export const getOrderLocation = async (req: Request, res: Response) => {
  const { id } = req.params;

  const order = await prisma.order.findUnique({
    where: {
      id: id as string,
      userId: req.user!.id,
    },
    select: {
      liveLocation: true,
      status: true,
    },
  });

  if (!order) {
    return res.status(404).json({
      message: "Order not found",
    });
  }

  res.json({
    liveLocation: order.liveLocation,
    status: order.status,
  });
};
