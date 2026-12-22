import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions } from "@/server/cookies";

const CHANGES = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** A change must come from our own pages (X8). Browsers send Origin on every such request. */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    const app = process.env.APP_URL;
    return new URL(origin).host === host || (!!app && origin === new URL(app).origin);
  } catch {
    return false;
  }
}

export function contentSecurityPolicy(nonce: string, options: { dev: boolean; https: boolean; turnstile: boolean }): string {
  const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321").origin;
  const captcha = options.turnstile ? " https://challenges.cloudflare.com" : "";
  return [
    "default-src 'self'",
    // Development needs eval for React's error overlay; production does not.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${options.dev ? " 'unsafe-eval'" : ""}${captcha}`,
    // Characters and animations set style attributes, which a nonce cannot cover.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `media-src 'self' blob: ${supabase}`,
    `connect-src 'self' ${supabase}${options.dev ? " ws:" : ""}${captcha}`,
    `frame-src 'self'${captcha}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(options.https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

function securityHeaders(headers: Headers, csp: string, https: boolean): void {
  headers.set("Content-Security-Policy", csp);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  // Group and seat links are secrets: never leak the path to another site.
  headers.set("Referrer-Policy", "same-origin");
  headers.set("Permissions-Policy", "microphone=(self), camera=(), geolocation=(), payment=()");
  if (https) headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const https = (process.env.APP_URL ?? "").startsWith("https:");
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce, {
    dev: process.env.NODE_ENV === "development",
    https,
    turnstile: !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  });

  // The dev-only test clock accepts scripts that send no Origin, but never another site's.
  const scripted = request.nextUrl.pathname.startsWith("/api/test/") && !request.headers.has("origin");
  if (CHANGES.has(request.method) && !scripted && !sameOrigin(request)) {
    const refused = NextResponse.json(
      { error: { code: "FORBIDDEN", message: "That request didn't come from Spotlight." } },
      { status: 403 },
    );
    securityHeaders(refused.headers, csp, https);
    return refused;
  }

  // Refresh the session here, so the cookie is re-set by the server and Safari keeps it.
  const refreshed: { name: string; value: string; options: object }[] = [];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key && request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    const supabase = createServerClient(url, key, {
      cookieOptions: cookieOptions(),
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (all) => {
          for (const cookie of all) {
            request.cookies.set(cookie.name, cookie.value);
            refreshed.push(cookie);
          }
        },
      },
    });
    await supabase.auth.getClaims();
  }

  const forwarded = new Headers(request.headers);
  forwarded.set("x-nonce", nonce);
  // Next reads the nonce from this header and puts it on its own scripts.
  forwarded.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: forwarded } });
  for (const { name, value, options } of refreshed) response.cookies.set(name, value, options);
  securityHeaders(response.headers, csp, https);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
