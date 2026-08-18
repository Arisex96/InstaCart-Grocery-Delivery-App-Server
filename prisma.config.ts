import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * The datasource URL is declared in schema.prisma as `env("DATABASE_URL")`,
 * which Prisma resolves lazily — only when a command actually needs to reach
 * the database.
 *
 * Overriding it here with `env("DATABASE_URL")` from `prisma/config` made the
 * variable mandatory at *config load* time, so `prisma generate` (and therefore
 * the `postinstall` hook, and therefore `npm ci` on a fresh CI checkout) failed
 * with "Missing required environment variable: DATABASE_URL" on any machine
 * without a database configured.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
});
