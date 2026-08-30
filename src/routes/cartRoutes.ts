import express from "express";
import auth from "../middleware/auth.js";
import {
  getCart,
  addToCart,
  removeFromCart,
  updateCartQuantity,
  clearCart,
} from "../controllers/cartController.js";

const cartRouter = express.Router();

cartRouter.get("/", auth, getCart);
cartRouter.post("/items", auth, addToCart);
cartRouter.delete("/items/:productId", auth, removeFromCart);
cartRouter.put("/items/:productId", auth, updateCartQuantity);
cartRouter.delete("/", auth, clearCart);

export default cartRouter;
