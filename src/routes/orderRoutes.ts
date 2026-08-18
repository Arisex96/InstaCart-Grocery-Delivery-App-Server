import express from "express";
import {
  createOrder,
  getUserOrders,
  getOrder,
  updateOrderStatus,
  getAllOrders,
  getOrderLocation,
} from "../controllers/orderControllers.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import {
  orderCreateSchema,
  orderListQuerySchema,
  orderStatusUpdateSchema,
} from "../validation/schemas.js";

const orderRouter = express.Router();

// Literal paths MUST stay above `/:id`. Previously `/all` was registered after
// it, so Express matched `/api/orders/all` as `/:id` with id="all" and the
// admin order list always 404'd.
orderRouter.get("/all", auth, admin, getAllOrders);

orderRouter.post("/", auth, validateBody(orderCreateSchema), createOrder);
orderRouter.get("/", auth, validateQuery(orderListQuerySchema), getUserOrders);

orderRouter.get("/:id", auth, getOrder);
orderRouter.get("/:id/location", auth, getOrderLocation);
orderRouter.put(
  "/:id/status",
  auth,
  admin,
  validateBody(orderStatusUpdateSchema),
  updateOrderStatus,
);

export default orderRouter;
