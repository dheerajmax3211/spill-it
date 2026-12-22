import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";
import { cookieOptions } from "./cookies";

afterEach(() => vi.unstubAllEnvs());

const request = (method: string, headers: Record<string, string> = {}, path = "/api/groups") =>
  new NextRequest(`https://spotlight.test${path}`, { method, headers: { host: "spotlight.test", ...headers } });

describe("X8: origin checks on every change", () => {
  it.each(["POST", "PUT", "PATCH", "DELETE"])("%s needs our own origin", async (method) => {
    const foreign: Record<string, string>[] = [{}, { origin: "https://evil.example" }, { origin: "null" }, { origin: "https://spotlight.test.evil.example" }];
    for (const headers of foreign) {
      expect((await proxy(request(method, headers))).status).toBe(403);
    }
    expect((await proxy(request(method, { origin: "https://spotlight.test" }))).status).toBe(200);
  });

  it("lets reads through without an Origin", async () => {
    expect((await proxy(request("GET"))).status).toBe(200);
  });

  it("never accepts another site's origin on the test clock", async () => {
    expect((await proxy(request("POST", {}, "/api/test/clock"))).status).toBe(200);
    expect((await proxy(request("POST", { origin: "https://evil.example" }, "/api/test/clock"))).status).toBe(403);
  });
});

describe("X8: headers and cookies in production over https", () => {
  it("sends a nonce CSP without eval, HSTS and no framing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://spotlight.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const first = await proxy(request("GET", {}, "/"));
    const csp = first.headers.get("content-security-policy")!;
    expect(csp).toMatch(/script-src 'self' 'nonce-[\w+/=]+' 'strict-dynamic'(;|$)/);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co;");
    expect(csp).toContain("media-src 'self' blob: https://abc.supabase.co");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("challenges.cloudflare.com");
    expect(first.headers.get("strict-transport-security")).toContain("max-age=");
    expect(first.headers.get("x-content-type-options")).toBe("nosniff");
    expect(first.headers.get("referrer-policy")).toBe("same-origin");
    // A new nonce every time.
    expect((await proxy(request("GET", {}, "/"))).headers.get("content-security-policy")).not.toBe(csp);
    expect(cookieOptions()).toEqual({ path: "/", sameSite: "lax", secure: true });
  });

  it("allows Turnstile only when its site key is set (O17)", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA");
    const csp = (await proxy(request("GET", {}, "/"))).headers.get("content-security-policy")!;
    expect(csp).toContain("frame-src 'self' https://challenges.cloudflare.com");
    expect(csp).toMatch(/connect-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  });
});
