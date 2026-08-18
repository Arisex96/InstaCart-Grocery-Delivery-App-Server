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
} from "../controllers/productController.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import {
  productCreateSchema,
  productQuerySchema,
  productUpdateSchema,
} from "../validation/schemas.js";

const productRouter = express.Router();

// Literal path before the `/:id` parameter route.
productRouter.get("/flash-deals", getFlashDeals);
productRouter.get("/", validateQuery(productQuerySchema), getProducts);
productRouter.get("/:id", getProductById);

productRouter.post("/", auth, admin, validateBody(productCreateSchema), createProduct);
productRouter.put("/:id", auth, admin, validateBody(productUpdateSchema), updateProduct);
productRouter.delete("/:id", auth, admin, deleteProduct);

export default productRouter;
