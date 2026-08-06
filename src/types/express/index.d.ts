import { DeliveryPartner } from "@prisma/client";
import { Express } from "express";
declare global {
    namespace Express {
        interface Request {
            user?: {
                id: string;
                isAdmin?: boolean;
            },
            partner?: DeliveryPartner
        }
    }
}