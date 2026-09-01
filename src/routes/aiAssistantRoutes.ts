import express from "express";
import {
  calculateTotal,
  checkAvailability,
  findAlternatives,
  getDeliveryFee,
  getApplicableDiscounts,
  searchProducts,
  getCart,
  modifyCart,
  getOrders,
  searchDeals,
  searchReviews,
  getProductCatalog,
} from "../controllers/aiAssistantController.js";

const aiAssistantRouter = express.Router();

// Backwards-compatible legacy endpoints
aiAssistantRouter.post("/calculate-total", calculateTotal);
aiAssistantRouter.post("/check-availability", checkAvailability);
aiAssistantRouter.post("/find-alternatives", findAlternatives);
aiAssistantRouter.get("/delivery-fee", getDeliveryFee);
aiAssistantRouter.post("/applicable-discounts", getApplicableDiscounts);

// Consolidated domain endpoints
aiAssistantRouter.post("/products/search", searchProducts);
aiAssistantRouter.post("/cart/get", getCart);
aiAssistantRouter.post("/cart/modify", modifyCart);
aiAssistantRouter.post("/orders/get", getOrders);
aiAssistantRouter.post("/deals/search", searchDeals);
aiAssistantRouter.post("/reviews/search", searchReviews);
aiAssistantRouter.get("/products/catalog", getProductCatalog);

export default aiAssistantRouter;
