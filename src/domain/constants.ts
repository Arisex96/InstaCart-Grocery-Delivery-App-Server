/**
 * Single source of truth for the domain vocabularies that were previously
 * spelled differently in the schema, the controllers and the client.
 *
 * These are deliberately plain string unions rather than Prisma enums: the
 * columns stay `String`, so adopting them needs no destructive column-type
 * migration. Enforcement happens at the request boundary (see
 * `src/validation/schemas.ts`) and at every write site. Promoting these to real
 * Prisma enums is the follow-up once there is a tested data migration.
 */

export const ORDER_STATUSES = [
  "Placed",
  "Confirmed",
  "Assigned",
  "Packed",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Statuses a delivery partner is allowed to set on their own order. */
export const PARTNER_SETTABLE_STATUSES = ["Packed", "Out for Delivery"] as const;

/** Statuses that mean the order is finished and must not be mutated further. */
export const TERMINAL_STATUSES: readonly OrderStatus[] = ["Delivered", "Cancelled"];

/** Statuses during which a rider is actively holding the order. */
export const ACTIVE_DELIVERY_STATUSES: readonly OrderStatus[] = [
  "Assigned",
  "Packed",
  "Out for Delivery",
];

export const PAYMENT_METHODS = ["COD", "Card", "UPI"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const VEHICLE_TYPES = ["bike", "scooter", "car"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

/** A single entry in `Order.statusHistory`. The key is `timestamp` everywhere. */
export interface StatusHistoryEntry {
  status: OrderStatus;
  timestamp: string;
  note: string;
}

export const isTerminal = (status: string): boolean =>
  TERMINAL_STATUSES.includes(status as OrderStatus);

/**
 * `statusHistory` is a Json column, so anything could be in there — including
 * the `{ push: ... }` object that the previous auto-assign job wrote into it.
 * Always read it through this so a malformed value degrades to an empty log
 * instead of throwing `history.push is not a function`.
 */
export const readStatusHistory = (value: unknown): StatusHistoryEntry[] =>
  Array.isArray(value) ? (value as StatusHistoryEntry[]) : [];

export const appendStatusHistory = (
  value: unknown,
  entry: { status: OrderStatus; note: string },
): StatusHistoryEntry[] => [
  ...readStatusHistory(value),
  { ...entry, timestamp: new Date().toISOString() },
];

/** 6 digits, matching the client's OTP input (`maxLength={6}`). */
export const generateOtp = (): string =>
  String(Math.floor(100000 + Math.random() * 900000));
