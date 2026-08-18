import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { fail } from "../utils/http.js";

const deliveryAuth = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return fail(res, 401, "No token provided", "NO_TOKEN");
  }

  const token = authHeader.slice("Bearer ".length).trim();

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET as string) as JwtPayload;
  } catch {
    return fail(res, 401, "Session expired, please log in again", "INVALID_TOKEN");
  }

  if (decoded.role !== "delivery") {
    return fail(res, 403, "This endpoint requires a delivery account", "WRONG_REALM");
  }

  try {
    const partner = await prisma.deliveryPartner.findUnique({
      where: { id: decoded.id as string },
    });

    if (!partner) {
      return fail(res, 401, "Session is no longer valid", "SESSION_INVALID");
    }
    if (!partner.isActive) {
      return fail(res, 403, "This account has been deactivated", "PARTNER_INACTIVE");
    }

    req.partner = partner;
    next();
  } catch (error) {
    next(error);
  }
};

export default deliveryAuth;
