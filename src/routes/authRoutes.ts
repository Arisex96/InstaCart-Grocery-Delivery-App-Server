import express from "express";
import { login, me, register } from "../controllers/authController.js";
import auth from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { loginSchema, registerSchema } from "../validation/schemas.js";

const authRouter = express.Router();

authRouter.post("/register", validateBody(registerSchema), register);
authRouter.post("/login", validateBody(loginSchema), login);
// Lets the client rehydrate a session after a refresh.
authRouter.get("/me", auth, me);

export default authRouter;
