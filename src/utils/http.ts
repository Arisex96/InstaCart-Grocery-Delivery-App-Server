import { Response } from "express";

/**
 * The single response envelope (contract decision H2).
 *
 * Previously the API returned five different shapes — bare arrays, bare
 * objects, `{ products }`, `{ orders }`, `{ success, message, ... }` — which
 * meant no generic client wrapper could unwrap a response without knowing
 * which endpoint it came from.
 *
 *   success →  { success: true,  data: <payload> }
 *   failure →  { success: false, message: string, code?: string }
 */

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  message: string;
  code?: string;
}

export const ok = <T>(res: Response, data: T, status = 200) =>
  res.status(status).json({ success: true, data } satisfies ApiSuccess<T>);

export const created = <T>(res: Response, data: T) => ok(res, data, 201);

export const fail = (
  res: Response,
  status: number,
  message: string,
  code?: string,
) =>
  res
    .status(status)
    .json({ success: false, message, ...(code ? { code } : {}) } satisfies ApiFailure);

/**
 * Thrown by controllers to produce a specific status code. The central error
 * handler in `server.ts` turns it into a `fail(...)` response; anything else
 * becomes a generic 500 so internal messages are never leaked to clients.
 */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/**
 * Wraps an async controller so a rejected promise reaches Express's error
 * handler. Express 5 forwards rejections automatically, but being explicit
 * keeps the behaviour identical if the handler signature ever changes.
 */
export const asyncHandler =
  <T extends (...args: any[]) => Promise<any>>(handler: T) =>
  (req: any, res: any, next: any) =>
    Promise.resolve(handler(req, res, next)).catch(next);
