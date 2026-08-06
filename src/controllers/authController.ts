import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

//Post /api/auth/register

const generateToken = (id: string) => {
  return jwt.sign({ id }, process.env.JWT_SECRET as string, {
    expiresIn: "15d",
  });
};

const checkAdmin = (email: string) => {
  return (
    process.env.ADMIN_EMAILS?.split(",")
      .map((e) => e.trim().toLowerCase())
      .includes(email.toLowerCase()) ?? false
  );
};

export const register = async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body;

    if (!name?.trim() || !email?.trim() || !password?.trim()) {
      return res.status(400).json({
        message: "Something is missing",
      });
    }

    const normalizedEmail = email.toLowerCase();

    //check is uper already exsists

    const checkExistingUser = await prisma.user.findUnique({
      where: {
        email: normalizedEmail,
      },
    });

    if (checkExistingUser) {
      return res.status(400).json({
        message: "User already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        name,
        email: email.toLowerCase(),
        password: hashedPassword,

        isAdmin: checkAdmin(email),
      },
    });

    const token = generateToken(newUser.id);

    const { password: _, ...userData } = newUser;

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      token,
      user: userData,
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

//Post /api/auth/login

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Something is missing",
      });
    }

    //check is user exsists

    const user = await prisma.user.findUnique({
      where: {
        email: email.toLowerCase(),
      },
    });

    if (!user) {
      return res.status(400).json({
        message: "User not found",
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(400).json({
        message: "Invalid password",
      });
    }

    const token = generateToken(user.id);

    const { password: _, ...userData } = user;

    return res.status(200).json({
      success: true,
      message: "User logged in successfully",
      token,
      user: userData,
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
