// X8 and O17 against the running server: origin checks, headers and session refresh.
import { describe, expect, it } from "vitest";
import { BASE } from "./config";
import { errorOf, groupOf, ok, sql } from "./helpers";

describe("X8 on the running app", () => {
  it("refuses a change from another site, and changes nothing", async () => {
    const game = await groupOf(3);
    const attempts: [string, string, unknown][] = [
      ["PATCH", "/api/me", { name: "Evil" }],
      ["DELETE", "/api/me", { confirm: "DELETE" }],
      ["POST", `/api/groups/${game.groupId}/new-link`, undefined],
      ["PATCH", `/api/groups/${game.groupId}`, { name: "Evil" }],
    ];
    for (const [method, path, body] of attempts) {
      for (const origin of ["https://evil.example", ""]) {
        const reply = await game.host.request(method, path, body, { Origin: origin });
        expect(errorOf(reply), `${method} ${path} ${origin}`).toEqual([403, "FORBIDDEN"]);
      }
    }
    const [group] = await sql`select name, invite_token from groups where id = ${game.groupId}`;
    expect(group).toMatchObject({ name: "College idiots", inviteToken: game.token });
    expect(ok(await game.host.get("/api/me")).player.name).toBe("Priya");
  });

  it("sends the security headers on pages and routes", async () => {
    for (const path of ["/", "/api/me"]) {
      const response = await fetch(`${BASE}${path}`);
      expect(response.headers.get("content-security-policy"), path).toContain("frame-ancestors 'none'");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("referrer-policy")).toBe("same-origin");
      expect(response.headers.get("x-powered-by")).toBeNull();
    }
    expect((await fetch(`${BASE}/api/me`)).headers.get("cache-control")).toContain("no-store");
  });

  it("puts the proxy's nonce on the page's own scripts", async () => {
    const response = await fetch(`${BASE}/`);
    const nonce = /'nonce-([^']+)'/.exec(response.headers.get("content-security-policy")!)![1]!;
    const html = await response.text();
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) expect(script).toContain(`nonce="${nonce}"`);
  });
});

describe("O17: the server refreshes the session", () => {
  it("re-sets the cookie when the access token has run out", async () => {
    const game = await groupOf(1);
    const name = game.host.cookieNames().find((n) => n.startsWith("sb-"))!;
    const stored = game.host.cookie(name)!;
    const session = JSON.parse(Buffer.from(stored.replace(/^base64-/, ""), "base64url").toString());
    session.expires_at = Math.floor(Date.now() / 1000) - 60;
    const stale = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;

    const response = await fetch(`${BASE}/api/me`, { headers: { Cookie: `${name}=${stale}` } });
    expect((await response.json()).player.id).toBe(game.host.playerId);
    const set = response.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))!;
    expect(set).toBeTruthy();
    expect(set.toLowerCase()).toContain("samesite=lax");
    expect(set).toContain("Path=/");
    const fresh = JSON.parse(Buffer.from(set.split(";")[0]!.slice(name.length + 1).replace(/^base64-/, ""), "base64url").toString());
    expect(fresh.refresh_token).not.toBe(session.refresh_token);
    expect(fresh.expires_at).toBeGreaterThan(Date.now() / 1000);
  });

  it("treats a made-up token as no session", async () => {
    const forged = `base64-${Buffer.from(JSON.stringify({ access_token: "a.b.c", refresh_token: "x", expires_at: 9e9, token_type: "bearer" })).toString("base64url")}`;
    const response = await fetch(`${BASE}/api/groups/00000000-0000-0000-0000-000000000000/today`, {
      headers: { Cookie: `sb-127-auth-token=${forged}` },
    });
    expect(response.status).toBe(401);
  });

  it("does not accept a token whose player id was altered", async () => {
    const [mine, theirs] = [await groupOf(1), await groupOf(1)];
    const name = mine.host.cookieNames().find((n) => n.startsWith("sb-"))!;
    const session = JSON.parse(Buffer.from(mine.host.cookie(name)!.replace(/^base64-/, ""), "base64url").toString());
    const [header, payload, signature] = session.access_token.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    claims.sub = await theirs.host.authUserId();
    session.access_token = [header, Buffer.from(JSON.stringify(claims)).toString("base64url"), signature].join(".");
    const response = await fetch(`${BASE}/api/groups/${theirs.groupId}/today`, {
      headers: { Cookie: `${name}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}` },
    });
    expect(response.status).toBe(401);
  });
});
