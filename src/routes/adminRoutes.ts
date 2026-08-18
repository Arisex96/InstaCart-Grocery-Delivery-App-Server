import express from "express";
import {
  getDashboardStats,
  getDeliveryPartners,
  createDeliveryPartner,
  updateDeliveryPartner,
  assignDeliveryPartner,
} from "../controllers/adminController.js";
import admin from "../middleware/admin.js";
import auth from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import {
  assignPartnerSchema,
  partnerCreateSchema,
  partnerUpdateSchema,
} from "../validation/schemas.js";

const adminRouter = express.Router();

// Every route in this router is admin-only.
adminRouter.use(auth, admin);

adminRouter.get("/stats", getDashboardStats);

adminRouter.get("/delivery-partners", getDeliveryPartners);
adminRouter.post(
  "/delivery-partners",
  validateBody(partnerCreateSchema),
  createDeliveryPartner,
);
adminRouter.put(
  "/delivery-partners/:id",
  validateBody(partnerUpdateSchema),
  updateDeliveryPartner,
);

adminRouter.post(
  "/orders/:id/assign-partner",
  validateBody(assignPartnerSchema),
  assignDeliveryPartner,
);

export default adminRouter;
