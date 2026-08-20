import { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import jwt, { JwtPayload } from "jsonwebtoken";

const auth = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "No token provided, authorization denied",
      });
    }

    const token = authHeader.split(" ")[1];
    let decodedToken;
    try {
      decodedToken = jwt.verify(
        token,
        process.env.JWT_SECRET as string,
      ) as JwtPayload;
    } catch (jwtError) {
      return res.status(401).json({
        message: "Token is invalid, expired, or tampered",
      });
    }
    req.user = { id: decodedToken.id as string };
    next();
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export default auth;
