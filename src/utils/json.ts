import { Prisma } from "@prisma/client";

/**
 * Prisma's `Json` columns accept `Prisma.InputJsonValue`, which is a structural
 * type requiring an index signature. A typed interface (e.g. `OrderItemSnapshot[]`)
 * is not assignable to it even though it serialises to perfectly valid JSON, so
 * a cast is unavoidable at the boundary.
 *
 * Routing every such write through this helper keeps the casts in one place and
 * documents why they exist — rather than scattering `as any` across controllers.
 *
 * Worth noting: because `InputJsonValue` accepts any object, Prisma also
 * accepted `{ push: … }` on this column. That is why the old auto-assign job
 * silently replaced `statusHistory` with `{"push": {...}}` instead of failing —
 * `push` is a scalar-list operator and was never valid here.
 */
export const toJson = <T>(value: T): Prisma.InputJsonValue =>
  value as unknown as Prisma.InputJsonValue;
