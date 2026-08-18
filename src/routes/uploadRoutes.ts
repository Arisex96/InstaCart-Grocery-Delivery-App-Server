import multer from "multer";
import { Request, Response } from "express";
import express from "express";
// Import the configured client, not the bare SDK — the previous version
// imported `cloudinary` directly, so `cloudinary.config()` never ran and the
// upload had no credentials.
import cloudinary from "../config/cloudinary.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";
import { asyncHandler, HttpError, ok } from "../utils/http.js";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(new HttpError(415, "Unsupported image type", "UNSUPPORTED_MEDIA"));
    }
    cb(null, true);
  },
});

const uploadRouter = express.Router();

// This endpoint was completely unauthenticated: anyone on the internet could
// push arbitrary files into the project's Cloudinary account. It is now
// admin-only, single-file, size-capped and MIME-restricted.
uploadRouter.post(
  "/",
  auth,
  admin,
  upload.single("image"),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) throw new HttpError(400, "No file uploaded", "NO_FILE");

    const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`;

    const result = await cloudinary.uploader.upload(dataUri, {
      folder: "grocery-app",
      resource_type: "image",
    });

    // Only the fields the client actually needs, rather than the entire
    // Cloudinary response (which includes account-level metadata).
    ok(res, {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
    });
  }),
);

export default uploadRouter;
