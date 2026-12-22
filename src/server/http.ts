import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { ApiErrorBody, Ok } from "@/contract/api";
import { ApiError } from "./errors";

const PRIVATE = { "Cache-Control": "private, no-store" };

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: PRIVATE });
}

export const ok: Ok = { ok: true };

function errorResponse(error: unknown): NextResponse {
  const known = error instanceof ApiError ? error : new ApiError("SERVER");
  // Only unexpected failures are logged, and without request data.
  if (!(error instanceof ApiError)) console.error(error);
  const body: ApiErrorBody = { error: { code: known.code, message: known.message } };
  return json(body, known.status);
}

/** Wraps a route handler: returned objects become JSON, thrown errors become `{ error }`. */
export function route<P extends Record<string, string> = Record<string, never>>(
  handler: (request: NextRequest, params: P) => Promise<object | Response>,
) {
  return async (request: NextRequest, context: { params: Promise<P> }): Promise<Response> => {
    try {
      const result = await handler(request, await context.params);
      return result instanceof Response ? result : json(result);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export async function body<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError("VALIDATION", "Send a JSON body.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.join(".");
    throw new ApiError("VALIDATION", where ? `${where}: ${issue?.message}` : issue?.message);
  }
  return parsed.data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id from the URL. Anything that is not a uuid cannot exist. */
export function id(value: string): string {
  if (!UUID.test(value)) throw new ApiError("NOT_FOUND");
  return value.toLowerCase();
}
