import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/test/clock/route";
import { now, setTestClock } from "./clock";

afterEach(() => {
  vi.unstubAllEnvs();
  setTestClock(null);
});

const call = (handler: typeof POST, method: string, body?: unknown) =>
  handler(new NextRequest("http://localhost/api/test/clock", { method, body: body ? JSON.stringify(body) : undefined }), {
    params: Promise.resolve({}),
  });

describe("V3: the test clock", () => {
  it("moves time outside production", async () => {
    const response = await call(POST, "POST", { now: "2030-01-01T00:00:00+05:30" });
    expect(response.status).toBe(200);
    expect(Math.abs(now().getTime() - Date.parse("2029-12-31T18:30:00Z"))).toBeLessThan(5_000);
    setTestClock({ advanceMs: 86_400_000 });
    expect(now().toISOString().slice(0, 10)).toBe("2030-01-01");
  });

  it("cannot be read or set in production, and an earlier offset is ignored", async () => {
    setTestClock({ now: new Date("2030-01-01T00:00:00Z") });
    vi.stubEnv("NODE_ENV", "production");
    expect((await call(POST, "POST", { now: "2040-01-01T00:00:00Z" })).status).toBe(404);
    expect((await call(GET, "GET")).status).toBe(404);
    expect(() => setTestClock({ advanceMs: 1 })).toThrow(/production/);
    expect(Math.abs(now().getTime() - Date.now())).toBeLessThan(5_000);
  });
});
