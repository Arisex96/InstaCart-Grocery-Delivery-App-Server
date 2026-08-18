// ES module imports are evaluated before any statement in server.ts runs, so
// `dotenv.config()` there is too late for a module that reads process.env at
// import time. Loading dotenv here makes this module self-sufficient.
import "dotenv/config";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export default cloudinary;
