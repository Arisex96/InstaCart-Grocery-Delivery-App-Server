import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import { fail } from "../utils/http.js";

const auth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return fail(res, 401, "No token provided", "NO_TOKEN");
  }

  const token = authHeader.slice("Bearer ".length).trim();

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as JwtPayload;

    // Delivery-partner tokens are signed with the same secret, so without this
    // check a partner token satisfied the user middleware purely because the
    // signature was valid.
    if (decoded.role !== "user") {
      return fail(res, 403, "This endpoint requires a user account", "WRONG_REALM");
    }

    req.user = { id: decoded.id as string };
    next();
  } catch {
    // An invalid or expired token is a 401, not a 500 — the client needs to be
    // able to tell "log in again" apart from "the server is broken".
    return fail(res, 401, "Session expired, please log in again", "INVALID_TOKEN");
  }
};

export default auth;
