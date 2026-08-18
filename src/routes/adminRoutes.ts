import express from "express";
import { getDashboardStats, getDeliveryPartners, createDeliveryPartner, updateDeliveryPartner, assignDeliveryPartner } from "../controllers/adminController.js";
import admin from "../middleware/admin.js";
import auth from "../middleware/auth.js";

const adminRouter = express.Router();

adminRouter.get("/stats", auth, admin, getDashboardStats);
adminRouter.get("/delivery-partners", auth, admin, getDeliveryPartners);
adminRouter.post("/delivery-partners", auth, admin, createDeliveryPartner);
adminRouter.put("/delivery-partners/:id", auth, admin, updateDeliveryPartner);
adminRouter.post("/orders/:id/assign-partner", auth, admin, assignDeliveryPartner);

export default adminRouter;
