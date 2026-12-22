/** Shared by the proxy and the route handlers. The browser client reads these cookies, so not httpOnly. */
export function cookieOptions(): { path: string; sameSite: "lax"; secure: boolean } {
  return { path: "/", sameSite: "lax", secure: (process.env.APP_URL ?? "").startsWith("https:") };
}
