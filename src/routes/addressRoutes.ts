import express from "express";
import auth from "../middleware/auth.js";
import {
  getUserAddresses,
  addUserAddress,
  updateUserAddress,
  deleteUserAddress,
} from "../controllers/addressController.js";
import { validateBody } from "../middleware/validate.js";
import { addressSchema, addressUpdateSchema } from "../validation/schemas.js";

const addressRouter = express.Router();

addressRouter.get("/", auth, getUserAddresses);
addressRouter.post("/", auth, validateBody(addressSchema), addUserAddress);
addressRouter.put("/:id", auth, validateBody(addressUpdateSchema), updateUserAddress);
addressRouter.delete("/:id", auth, deleteUserAddress);

export default addressRouter;
