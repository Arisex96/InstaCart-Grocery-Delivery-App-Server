import { z } from "zod";
import {
  ORDER_STATUSES,
  PARTNER_SETTABLE_STATUSES,
  PAYMENT_METHODS,
  VEHICLE_TYPES,
} from "../domain/constants.js";

/**
 * Request schemas. Every controller used to destructure `req.body` raw, which
 * is how `PaymentMethod` vs `paymentMethod` went unnoticed and how the admin
 * form's string-typed `price`/`stock` reached Prisma's Float/Int columns.
 *
 * `z.coerce` is used deliberately on numeric fields: HTML form inputs and query
 * strings are always strings, and coercing at the boundary keeps controllers
 * free of ad-hoc `Number(...)` calls.
 */

const trimmed = (min: number, label: string) =>
  z.string().trim().min(min, `${label} is required`);

/* ------------------------------------------------------------------ auth */

export const registerSchema = z.object({
  name: trimmed(1, "Name"),
  email: z.string().trim().toLowerCase().email("A valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("A valid email is required"),
  password: z.string().min(1, "Password is required"),
});

/* -------------------------------------------------------------- products */

export const productCreateSchema = z.object({
  name: trimmed(1, "Name"),
  description: z.string().default(""),
  // `.nonnegative()` rather than a truthiness check, so a legitimate price of 0
  // is accepted (the old `!price` guard rejected it).
  price: z.coerce.number().nonnegative("Price cannot be negative"),
  originalPrice: z.coerce.number().nonnegative("Original price cannot be negative"),
  image: trimmed(1, "Image"),
  category: trimmed(1, "Category"),
  unit: z.string().default("piece"),
  stock: z.coerce.number().int().nonnegative().default(0),
  isOrganic: z.coerce.boolean().default(false),
  rating: z.coerce.number().min(0).max(5).default(0),
  reviewCount: z.coerce.number().int().nonnegative().default(0),
});

/**
 * Update is a genuine partial: the admin "Mark Out of Stock" action sends only
 * `{ stock: 0 }` and previously got a 400 because every field was mandatory.
 */
export const productUpdateSchema = productCreateSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" },
);

export const productQuerySchema = z.object({
  category: z.string().optional(),
  search: z.string().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  // Accepts both the server's original vocabulary and the values the client
  // actually sends, so neither side has to change in lockstep.
  sort: z
    .enum([
      "price-low",
      "price-high",
      "price-low-to-high",
      "price-high-to-low",
      "rating",
      "discount",
      "name-asc",
      "default",
    ])
    .optional(),
});

/* ------------------------------------------------------------- addresses */

export const addressSchema = z.object({
  label: trimmed(1, "Label"),
  address: trimmed(1, "Address"),
  city: trimmed(1, "City"),
  state: trimmed(1, "State"),
  zip: trimmed(1, "ZIP"),
  isDefault: z.coerce.boolean().default(false),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const addressUpdateSchema = addressSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" },
);

/* ---------------------------------------------------------------- orders */

export const orderItemSchema = z.object({
  product: trimmed(1, "Product id"),
  quantity: z.coerce.number().int().positive("Quantity must be at least 1"),
});

export const orderCreateSchema = z.object({
  items: z.array(orderItemSchema).min(1, "At least one item is required"),
  // Snapshotted onto the order, so it is validated rather than trusted.
  shippingAddress: z.object({
    label: z.string().default(""),
    address: trimmed(1, "Address"),
    city: trimmed(1, "City"),
    state: trimmed(1, "State"),
    zip: trimmed(1, "ZIP"),
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  }),
  paymentMethod: z.enum(PAYMENT_METHODS).default("COD"),
});

export const orderStatusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().default(""),
});

export const orderListQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
});

/* ------------------------------------------------------- delivery partner */

export const partnerCreateSchema = z.object({
  name: trimmed(1, "Name"),
  email: z.string().trim().toLowerCase().email("A valid email is required"),
  phone: trimmed(1, "Phone"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  vehicleType: z.enum(VEHICLE_TYPES).default("bike"),
});

export const partnerUpdateSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().trim().min(1).optional(),
    password: z.string().min(8).optional(),
    vehicleType: z.enum(VEHICLE_TYPES).optional(),
    // Explicitly optional-boolean: the old controller used `if (isActive)`,
    // so `false` was silently dropped and a partner could never be deactivated.
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const assignPartnerSchema = z.object({
  partnerId: trimmed(1, "Partner id"),
});

export const partnerStatusSchema = z.object({
  status: z.enum(PARTNER_SETTABLE_STATUSES),
});

export const completeDeliverySchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "OTP must be exactly 6 digits"),
});

export const cancelDeliverySchema = z.object({
  reason: z.string().default(""),
});

export const locationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const deliveryListQuerySchema = z.object({
  status: z.enum(["active", "completed"]).optional(),
});
