import express from "express";
import { createOrder, getUserOrders, getOrder, updateOrderStatus, getAllOrders, getOrderLocation } from "../controllers/orderControllers.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";

const router = express.Router();

router.post("/", auth, createOrder);
router.get("/", auth, getUserOrders);
router.get("/:id", auth, getOrder);
router.put("/:id/status", auth, admin, updateOrderStatus);
router.get("/all", auth, admin, getAllOrders);
router.get("/:id/location", auth, getOrderLocation);

export default router;