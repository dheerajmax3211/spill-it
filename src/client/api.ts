import type { ApiErrorBody, ErrorCode } from "@/contract/api";

export type ClientErrorCode = ErrorCode | "OFFLINE";

export class ApiError extends Error {
  constructor(
    public code: ClientErrorCode,
    message: string,
    public status = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const toApiError = (error: unknown): ApiError =>
  error instanceof ApiError ? error : new ApiError("SERVER", "Something went wrong. Try again.");

/** Every call is same-origin, so the session cookie goes along and the Origin check passes. */
export async function api<T>(path: string, init: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown; keepalive?: boolean } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      keepalive: init.keepalive,
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("OFFLINE", "You're offline. Check your connection and try again.");
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (payload as ApiErrorBody | null)?.error;
    throw new ApiError(error?.code ?? "SERVER", error?.message ?? "Something went wrong. Try again.", response.status);
  }
  if (payload === null) throw new ApiError("SERVER", "Something went wrong. Try again.", response.status);
  return payload as T;
}
