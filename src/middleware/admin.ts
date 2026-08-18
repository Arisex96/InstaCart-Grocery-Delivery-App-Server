import { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma.js";
import { fail } from "../utils/http.js";
import { isAdminEmail } from "../controllers/authController.js";

/**
 * Admin rights had two sources of truth: the `User.isAdmin` column (written at
 * registration and then never read) and the `ADMIN_EMAILS` env allowlist (the
 * only thing actually enforced).
 *
 * The column is authoritative now. The allowlist still grants access — so
 * nobody is locked out by this change — and when it does, the column is
 * back-filled so the two converge over time.
 */
const admin = async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) return fail(res, 401, "Unauthorized", "NO_SESSION");

  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return fail(res, 401, "Session is no longer valid", "SESSION_INVALID");

    const allowlisted = isAdminEmail(user.email);

    if (!user.isAdmin && !allowlisted) {
      return fail(res, 403, "Admin access required", "NOT_ADMIN");
    }

    if (!user.isAdmin && allowlisted) {
      await prisma.user.update({ where: { id: user.id }, data: { isAdmin: true } });
    }

    req.user!.isAdmin = true;
    next();
  } catch (error) {
    next(error);
  }
};

export default admin;
