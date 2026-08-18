// Read at import time, so dotenv must already have run (see cloudinary.ts).
import "dotenv/config";

/**
 * Order pricing rules.
 *
 * These were hardcoded as `subtotal > 20 ? 0 : 2.99` and an 8% tax rate —
 * dollar-scale rules sitting against rupee-scale seed data (prices of 45/140/420),
 * which meant every order cleared the free-delivery threshold and the 2.99
 * branch was dead code. They are configurable now so the thresholds can match
 * whatever currency the deployment actually uses.
 */

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const FREE_DELIVERY_THRESHOLD = num(
  process.env.FREE_DELIVERY_THRESHOLD,
  20,
);

export const DELIVERY_FEE = num(process.env.DELIVERY_FEE, 2.99);

/** Fractional rate, e.g. 0.08 for 8%. */
export const TAX_RATE = num(process.env.TAX_RATE, 0.08);

/** Money is stored as Float today; round to cents at every boundary. */
export const round2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export const calculateTotals = (subtotalRaw: number) => {
  const subtotal = round2(subtotalRaw);
  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const tax = round2(subtotal * TAX_RATE);
  const total = round2(subtotal + deliveryFee + tax);
  return { subtotal, deliveryFee, tax, total };
};
