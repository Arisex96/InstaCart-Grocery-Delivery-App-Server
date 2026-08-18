import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";

const deliveryAuth = async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Unauthorized" });
    }
    const token = authHeader.split(" ")[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
        
        if(decoded.role!=="delivery"){
            return res.status(403).json({ message: "Access Denied, Not a delivery partner" });
        }

        const partner = await prisma.deliveryPartner.findUnique({
            where: {
                id: decoded.id,
            },
        });

        if(!partner || !partner.isActive){
            return res.status(403).json({ message: "Access is deactivated" });
        }
        req.partner = partner;
        next();
    } catch (error) {
        return res.status(401).json({ message: "Unauthorized" });
    }
}

export default deliveryAuth;