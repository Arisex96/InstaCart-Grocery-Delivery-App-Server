import express from "express";
import {
  loginPartner,
  getMyDeliveries,
  getOrderDetails,
  completeDelivery,
  cancelDelivery,
  updateOrderStatus,
  updateLiveLocation,
} from "../controllers/deliveryPartnerController.js";
import deliveryAuth from "../middleware/deliveryAuth.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import {
  cancelDeliverySchema,
  completeDeliverySchema,
  deliveryListQuerySchema,
  locationSchema,
  loginSchema,
  partnerStatusSchema,
} from "../validation/schemas.js";

const deliveryPartnerRouter = express.Router();

deliveryPartnerRouter.post("/login", validateBody(loginSchema), loginPartner);

deliveryPartnerRouter.get(
  "/my-deliveries",
  deliveryAuth,
  validateQuery(deliveryListQuerySchema),
  getMyDeliveries,
);
deliveryPartnerRouter.get("/my-deliveries/:id", deliveryAuth, getOrderDetails);

deliveryPartnerRouter.put(
  "/my-deliveries/:id/status",
  deliveryAuth,
  validateBody(partnerStatusSchema),
  updateOrderStatus,
);
deliveryPartnerRouter.put(
  "/my-deliveries/:id/complete",
  deliveryAuth,
  validateBody(completeDeliverySchema),
  completeDelivery,
);
deliveryPartnerRouter.put(
  "/my-deliveries/:id/cancel",
  deliveryAuth,
  validateBody(cancelDeliverySchema),
  cancelDelivery,
);
deliveryPartnerRouter.put(
  "/my-deliveries/:id/location",
  deliveryAuth,
  validateBody(locationSchema),
  updateLiveLocation,
);

export default deliveryPartnerRouter;
