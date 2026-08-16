import express from "express";
import auth from "../middleware/auth.js";
import { getUserAddresses, addUserAddress, updateUserAddress, deleteUserAddress } from "../controllers/addressController.js";

const addressRouter = express.Router();

addressRouter.get("/", auth, getUserAddresses);
addressRouter.post("/", auth, addUserAddress);
addressRouter.put("/:id", auth, updateUserAddress);
addressRouter.delete("/:id", auth, deleteUserAddress);

export default addressRouter;