import express from "express";
import {
  createOrder,
  getUserOrders,
  getOrder,
  updateOrderStatus,
  getAllOrders,
  getOrderLocation,
  getOrderStatusOnly,
  getOrderHistory,
  getFrequentlyPurchased,
  getRecentlyPurchased,
  getDeliveryInfo,
  getDeliveryEta,
} from "../controllers/orderControllers.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";

const orderRouter = express.Router();

orderRouter.post("/", auth, createOrder);
orderRouter.get("/", auth, getUserOrders);
orderRouter.get("/all", auth, admin, getAllOrders);
orderRouter.get("/frequently-purchased", auth, getFrequentlyPurchased);
orderRouter.get("/recently-purchased", auth, getRecentlyPurchased);
orderRouter.get("/:id", auth, getOrder);
orderRouter.get("/:id/status", auth, getOrderStatusOnly);
orderRouter.get("/:id/history", auth, getOrderHistory);
orderRouter.get("/:id/delivery", auth, getDeliveryInfo);
orderRouter.get("/:id/eta", auth, getDeliveryEta);
orderRouter.get("/:id/location", auth, getOrderLocation);
orderRouter.put("/:id/status", auth, admin, updateOrderStatus);

export default orderRouter;
