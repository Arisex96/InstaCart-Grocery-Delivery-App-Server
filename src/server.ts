// Must be the first import: ES module imports are evaluated before any
// statement in this file, so a later `dotenv.config()` would run too late for
// modules that read process.env at import time.
import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { MulterError } from "multer";
import authRouter from "./routes/authRoutes.js";
import productRouter from "./routes/productRoutes.js";
import uploadRouter from "./routes/uploadRoutes.js";
import orderRouter from "./routes/orderRoutes.js";
import addressRouter from "./routes/addressRoutes.js";
import adminRouter from "./routes/adminRoutes.js";
import deliveryPartnerRouter from "./routes/deliveryPartnerRoute.js";
import { serve } from "inngest/express";
import { inngest, functions } from "./inngest/inngest.js";
import { fail, HttpError } from "./utils/http.js";

const app = express();

/**
 * CORS was fully open (`cors()` with no options). Origins are read from
 * CLIENT_URL as a comma-separated allowlist; if it is unset we fall back to
 * the local dev origins rather than silently allowing the whole internet.
 */
const allowedOrigins = (
  process.env.CLIENT_URL ?? "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Same-origin/non-browser callers (curl, health checks) send no Origin.
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new HttpError(403, "Origin not allowed by CORS", "CORS_BLOCKED"));
    },
  }),
);

app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, data: { status: "ok" } });
});

app.use("/api/auth", authRouter);
app.use("/api/products", productRouter);
app.use("/api/upload", uploadRouter);
app.use("/api/orders", orderRouter);
app.use("/api/addresses", addressRouter);
app.use("/api/admin", adminRouter);
app.use("/api/delivery", deliveryPartnerRouter);

app.use("/api/inngest", serve({ client: inngest, functions }));

app.use((req: Request, res: Response) => {
  fail(res, 404, `Route ${req.method} ${req.originalUrl} not found`, "NOT_FOUND");
});

/**
 * Central error handler. Previously every error became a 500 that echoed
 * `error.message` back to the caller, which both hid real status codes and
 * leaked internals.
 */
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof HttpError) {
    return fail(res, error.status, error.message, error.code);
  }

  if (error instanceof MulterError) {
    const message =
      error.code === "LIMIT_FILE_SIZE" ? "File is larger than 5MB" : error.message;
    return fail(res, 400, message, error.code);
  }

  // Prisma's known request errors carry a `code` like P2002 (unique violation).
  const prismaCode = (error as { code?: string }).code;
  if (prismaCode === "P2002") {
    return fail(res, 409, "That value is already taken", "DUPLICATE");
  }
  if (prismaCode === "P2025") {
    return fail(res, 404, "Record not found", "NOT_FOUND");
  }

  console.error("[unhandled]", error);
  return fail(res, 500, "Internal server error", "INTERNAL");
});

const PORT = Number(process.env.PORT ?? 4000);

// vercel.json routes every request into this file, and a serverless handler
// needs the app exported rather than a bound port. Only listen when running as
// a normal long-lived process.
if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));
}

export default app;
