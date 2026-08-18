import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import { asyncHandler, created, HttpError, ok } from "../utils/http.js";

const listAddresses = (userId: string) =>
  prisma.address.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });

/** Clears the default flag on every other address for this user. */
const clearOtherDefaults = (userId: string, exceptId?: string) =>
  prisma.address.updateMany({
    where: { userId, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    data: { isDefault: false },
  });

// GET /api/addresses
export const getUserAddresses = asyncHandler(async (req: Request, res: Response) => {
  ok(res, await listAddresses(req.user!.id));
});

// POST /api/addresses
export const addUserAddress = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const body = req.body as {
    label: string;
    address: string;
    city: string;
    state: string;
    zip: string;
    isDefault: boolean;
    lat: number;
    lng: number;
  };

  const addresses = await prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({ where: { userId } });
    // The first address a user saves is always their default.
    const makeDefault = body.isDefault || existingCount === 0;

    if (makeDefault) {
      await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    }

    await tx.address.create({
      data: { ...body, isDefault: makeDefault, userId },
    });

    return tx.address.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  });

  created(res, addresses);
});

// PUT /api/addresses/:id
export const updateUserAddress = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const id = req.params.id as string;

  const existing = await prisma.address.findFirst({ where: { id, userId } });
  if (!existing) throw new HttpError(404, "Address not found", "ADDRESS_NOT_FOUND");

  const addresses = await prisma.$transaction(async (tx) => {
    if (req.body.isDefault === true) {
      await tx.address.updateMany({
        where: { userId, NOT: { id } },
        data: { isDefault: false },
      });
    }

    await tx.address.update({ where: { id }, data: req.body });

    return tx.address.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  });

  ok(res, addresses);
});

// DELETE /api/addresses/:id
export const deleteUserAddress = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const id = req.params.id as string;

  const existing = await prisma.address.findFirst({ where: { id, userId } });
  // Was an unconditional delete inside a try/catch that turned a missing row
  // into a 500 rather than a 404.
  if (!existing) throw new HttpError(404, "Address not found", "ADDRESS_NOT_FOUND");

  const addresses = await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id } });

    // Deleting the default previously left the user with no default at all.
    // Promote the oldest remaining address so the invariant holds.
    if (existing.isDefault) {
      const next = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: "asc" },
      });
      if (next) {
        await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }

    return tx.address.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  });

  ok(res, addresses);
});

// Exported for reuse if a "set default" endpoint is added later.
export { clearOtherDefaults, listAddresses };
