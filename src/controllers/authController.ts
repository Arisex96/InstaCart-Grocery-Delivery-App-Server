import { Request, Response } from "express";
import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { asyncHandler, created, HttpError, ok } from "../utils/http.js";

const jwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return secret;
};

/**
 * User tokens now carry `role: "user"`. Previously they carried only `id`,
 * while delivery-partner tokens carried `role: "delivery"` — signed with the
 * same secret. That meant a partner token satisfied the user `auth` middleware,
 * because it only verified the signature and read `decoded.id`. The two realms
 * are separated by an explicit claim now rather than by convention.
 */
const generateToken = (id: string): string =>
  jwt.sign({ id, role: "user" }, jwtSecret(), { expiresIn: "15d" });

export const isAdminEmail = (email: string): boolean =>
  process.env.ADMIN_EMAILS?.split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase()) ?? false;

// POST /api/auth/register
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password } = req.body as {
    name: string;
    email: string;
    password: string;
  };

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new HttpError(409, "User already exists", "USER_EXISTS");

  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: await bcrypt.hash(password, 10),
      isAdmin: isAdminEmail(email),
    },
  });

  const { password: _password, ...safeUser } = user;

  created(res, { token: generateToken(user.id), user: safeUser });
});

// POST /api/auth/login
export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };

  const user = await prisma.user.findUnique({ where: { email } });

  // Same message and status for "no such user" and "wrong password", so the
  // endpoint cannot be used to enumerate registered addresses.
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }

  const { password: _password, ...safeUser } = user;

  ok(res, { token: generateToken(user.id), user: safeUser });
});

// GET /api/auth/me
export const me = asyncHandler(async (req: Request, res: Response) => {
  // Lets the client rehydrate a session on refresh instead of trusting a
  // cached user object; there was no such endpoint before.
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { addresses: { orderBy: { createdAt: "asc" } } },
  });

  if (!user) throw new HttpError(401, "Session is no longer valid", "SESSION_INVALID");

  const { password: _password, ...safeUser } = user;

  ok(res, safeUser);
});
