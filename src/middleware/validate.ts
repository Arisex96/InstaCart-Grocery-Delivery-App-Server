import { Request, Response, NextFunction } from "express";
import { ZodType } from "zod";
import { fail } from "../utils/http.js";

/**
 * Validates and *replaces* the request segment with the parsed result, so
 * controllers receive coerced, defaulted, trimmed values rather than raw input.
 *
 * `req.query` is a getter-only property in Express 5, so the parsed query is
 * stashed on `req.validatedQuery` instead of being assigned back.
 */

declare global {
  namespace Express {
    interface Request {
      validatedQuery?: unknown;
    }
  }
}

const firstIssueMessage = (error: unknown): string => {
  const issues = (error as { issues?: Array<{ path: PropertyKey[]; message: string }> })
    .issues;
  if (!issues?.length) return "Invalid request";
  const issue = issues[0]!;
  const path = issue.path.join(".");
  return path ? `${path}: ${issue.message}` : issue.message;
};

export const validateBody =
  (schema: ZodType) => (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return fail(res, 400, firstIssueMessage(result.error), "VALIDATION_ERROR");
    }
    req.body = result.data;
    next();
  };

export const validateQuery =
  (schema: ZodType) => (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return fail(res, 400, firstIssueMessage(result.error), "VALIDATION_ERROR");
    }
    req.validatedQuery = result.data;
    next();
  };
