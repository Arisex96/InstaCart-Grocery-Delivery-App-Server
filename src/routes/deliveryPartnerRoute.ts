import express from "express";
import { loginPartner, getMyDeliveries, getOrderDetails, completeDelivery, cancelDelivery, updateOrderStatus, updateLiveLocation } from "../controllers/deliveryPartnerController.js";
import deliveryAuth from "../middleware/deliveryAuth.js";

const deliveryPartnerRouter = express.Router();

deliveryPartnerRouter.post("/login", loginPartner);
deliveryPartnerRouter.get("/my-deliveries", deliveryAuth, getMyDeliveries);
deliveryPartnerRouter.get("/my-deliveries/:id", deliveryAuth, getOrderDetails);
deliveryPartnerRouter.put("/my-deliveries/:id/complete", deliveryAuth, completeDelivery);
deliveryPartnerRouter.put("/my-deliveries/:id/cancel", deliveryAuth, cancelDelivery);
deliveryPartnerRouter.put("/my-deliveries/:id/status", deliveryAuth, updateOrderStatus);
deliveryPartnerRouter.put("/my-deliveries/:id/location", deliveryAuth, updateLiveLocation);


export default deliveryPartnerRouter;