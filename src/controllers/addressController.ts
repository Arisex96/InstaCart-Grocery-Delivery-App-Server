import { Request, Response } from "express";
import prisma from "../config/prisma.js";

//Get user address
//GET /api/addresses

export const getUserAddresses = async (req: Request, res: Response) => {
  const addresses = await prisma.address.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: "asc" },
  });
  res.json(addresses);
};

//Add user address
//POST /api/addresses

export const addUserAddress = async (req: Request, res: Response) => {
  const { label, address, city, state, zip, isDefault, lat, lng } = req.body;

  let latitude = 0;
  let longitude = 0;

  if (lat !== undefined && lat !== null && lng !== undefined && lng !== null) {
    latitude = Number(lat);
    longitude = Number(lng);
    if (
      isNaN(latitude) ||
      isNaN(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({
        message:
          "Latitude must be between -90 and 90, and longitude between -180 and 180",
      });
    }
  }

  const currentAddresses = await prisma.address.findMany({
    where: { userId: req.user!.id },
  });

  let makeDefault = isDefault;

  if (currentAddresses.length === 0) {
    makeDefault = true;
  }

  if (makeDefault) {
    await prisma.address.updateMany({
      where: { userId: req.user!.id },
      data: { isDefault: false },
    });
  }

  const userAddress = await prisma.address.create({
    data: {
      label,
      address,
      city,
      state,
      zip,
      isDefault: makeDefault,
      lat: latitude,
      lng: longitude,
      userId: req.user!.id,
    },
  });

  const addresses = await prisma.address.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: "asc" },
  });
  res.status(201).json({ message: "Address added successfully", addresses });
};

//update user address
//PUT /api/addresses/:id

export const updateUserAddress = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { label, address, city, state, zip, isDefault, lat, lng } = req.body;

  try {
    const userAddress = await prisma.address.findUnique({
      where: {
        id: id as string,
        userId: req.user!.id,
      },
    });
    if (!userAddress) {
      return res.status(404).json({ message: "Address not found" });
    }
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal server error" });
  }

  let latitude = 0;
  let longitude = 0;

  if (lat !== undefined && lat !== null && lng !== undefined && lng !== null) {
    latitude = Number(lat);
    longitude = Number(lng);
    if (
      isNaN(latitude) ||
      isNaN(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({
        message:
          "Latitude must be between -90 and 90, and longitude between -180 and 180",
      });
    }
  }

  const currentAddresses = await prisma.address.findMany({
    where: { userId: req.user!.id },
  });

  if (isDefault) {
    await prisma.address.updateMany({
      where: { userId: req.user!.id },
      data: { isDefault: false },
    });
  }

  const userAddress = await prisma.address.update({
    where: {
      id: id as string,
      userId: req.user!.id,
    },
    data: {
      label,
      address,
      city,
      state,
      zip,
      isDefault,
      lat: latitude,
      lng: longitude,
    },
  });

  const addresses = await prisma.address.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: "asc" },
  });

  res.status(200).json({ message: "Address updated successfully", addresses });
};

//delete the address
//DELETE /api/addresses/:id

export const deleteUserAddress = async (req: Request, res: Response) => {
  try {
    await prisma.address.delete({
      where: {
        id: req.params.id as string,
        userId: req.user!.id,
      },
    });

    const addresses = await prisma.address.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "asc" },
    });

    res
      .status(200)
      .json({ message: "Address deleted successfully", addresses });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/**
 * 
 * model Address{
  id String @id @default(uuid())
  userId String
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  label String
  address String
  city String
  state String
  zip String
  isDefault Boolean @default(false)
  lat Float
  lng Float
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
 */
