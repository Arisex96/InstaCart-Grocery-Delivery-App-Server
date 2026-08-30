import express from "express";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";
import {
  getFlashDeals,
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  createReview,
  checkProductStock,
  compareProducts,
  findSimilarProducts,
  getTopRatedProducts,
} from "../controllers/productController.js";

const productRouter = express.Router();

productRouter.get("/flash-deals", getFlashDeals);
productRouter.get("/top-rated", getTopRatedProducts);
productRouter.post("/compare", compareProducts);
productRouter.get("/", getProducts);
productRouter.get("/:id", getProductById);
productRouter.get("/:id/stock", checkProductStock);
productRouter.get("/:id/similar", findSimilarProducts);

productRouter.post("/:id/reviews", auth, createReview);
productRouter.post("/", auth, admin, createProduct);
productRouter.put("/:id", auth, admin, updateProduct);
productRouter.delete("/:id", auth, admin, deleteProduct);

export default productRouter;
