-- "Exactly one default address per user" was enforced only by application code,
-- and not at all on delete. A partial unique index makes the database the
-- authority. Prisma's schema language cannot express a partial index, so this
-- migration is hand-written and intentionally not represented in schema.prisma.

-- Collapse any pre-existing duplicates before adding the constraint, keeping
-- the oldest default for each user.
UPDATE "Address" a
SET "isDefault" = false
WHERE a."isDefault"
  AND a."id" <> (
    SELECT b."id"
    FROM "Address" b
    WHERE b."userId" = a."userId" AND b."isDefault"
    ORDER BY b."createdAt" ASC
    LIMIT 1
  );

CREATE UNIQUE INDEX "Address_one_default_per_user"
  ON "Address" ("userId")
  WHERE "isDefault";
