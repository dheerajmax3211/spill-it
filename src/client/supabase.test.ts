import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getSession: vi.fn(), verifyOtp: vi.fn(), setSession: vi.fn() };
vi.mock("@supabase/ssr", () => ({ createBrowserClient: () => ({ auth }) }));

const session = (id: string) => ({ data: { session: { user: { id }, access_token: `${id}-access`, refresh_token: `${id}-refresh` } } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("location", { protocol: "http:" });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "key");
  auth.verifyOtp.mockResolvedValue({ error: null });
  auth.setSession.mockResolvedValue({ error: null });
});

describe("S6: adding an email never moves this browser into another account", () => {
  it("restores the session and says so when the code belonged to someone else's request", async () => {
    const { verifyEmailCode } = await import("./supabase");
    auth.getSession.mockResolvedValueOnce(session("mine")).mockResolvedValueOnce(session("theirs"));
    await expect(verifyEmailCode("a@example.com", "123456", "email_change")).rejects.toMatchObject({ code: "VALIDATION" });
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: "mine-access", refresh_token: "mine-refresh" });
  });

  it("accepts a code that keeps the same account", async () => {
    const { verifyEmailCode } = await import("./supabase");
    auth.getSession.mockResolvedValue(session("mine"));
    await verifyEmailCode("a@example.com", "123456", "email_change");
    expect(auth.setSession).not.toHaveBeenCalled();
  });

  it("lets a sign-in code change the account, which is what it is for", async () => {
    const { verifyEmailCode } = await import("./supabase");
    await verifyEmailCode("a@example.com", "123456", "email");
    expect(auth.setSession).not.toHaveBeenCalled();
  });
});
