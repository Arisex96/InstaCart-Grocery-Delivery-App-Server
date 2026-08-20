import { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma.js";
import jwt from "jsonwebtoken";

const admin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }
    const adminUser = await prisma.user.findUnique({
      where: {
        id: userId,
      },
    });
    if (!adminUser) {
      return res.status(403).json({
        message: "User does not exist",
      });
    }

    const allAdmins = process.env.ADMIN_EMAILS
      ? process.env.ADMIN_EMAILS.split(",").map((email) =>
          email.replace(/"/g, "").trim().toLowerCase(),
        )
      : [];

    const isAdmin =
      adminUser.isAdmin || allAdmins.includes(adminUser.email.toLowerCase());

    if (!isAdmin) {
      return res.status(403).json({
        message: "Admin access required",
      });
    } else {
      if (req.user) req.user.isAdmin = true;
      next();
    }
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export default admin;
