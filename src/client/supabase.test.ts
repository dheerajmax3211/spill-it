import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getSession: vi.fn(), verifyOtp: vi.fn(), setSession: vi.fn(), updateUser: vi.fn(), signInWithOtp: vi.fn() };
vi.mock("@supabase/ssr", () => ({ createBrowserClient: () => ({ auth }) }));

const session = (id: string) => ({ data: { session: { user: { id }, access_token: `${id}-access`, refresh_token: `${id}-refresh` } } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("location", { protocol: "http:" });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "key");
  auth.verifyOtp.mockResolvedValue({ error: null });
  auth.setSession.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.signInWithOtp.mockResolvedValue({ error: null });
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

describe("S6: signing in to an address that already has a seat is asked first", () => {
  const taken = { error: { code: "email_exists", message: "Email exists" } };

  it("says so and sends nothing; the same request again is the yes", async () => {
    const { sendEmailCode } = await import("./supabase");
    auth.getSession.mockResolvedValue(session("mine"));
    auth.updateUser.mockResolvedValue(taken);
    await expect(sendEmailCode("b@example.com")).rejects.toThrow(/already has a seat/);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    await expect(sendEmailCode("b@example.com")).resolves.toBe("email");
    expect(auth.signInWithOtp).toHaveBeenCalledOnce();
  });

  it("asks again for a different address", async () => {
    const { sendEmailCode } = await import("./supabase");
    auth.getSession.mockResolvedValue(session("mine"));
    auth.updateUser.mockResolvedValue(taken);
    await expect(sendEmailCode("c@example.com")).rejects.toThrow(/already has a seat/);
    await expect(sendEmailCode("d@example.com")).rejects.toThrow(/already has a seat/);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("does not ask a browser with no seat", async () => {
    const { sendEmailCode } = await import("./supabase");
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await expect(sendEmailCode("e@example.com")).resolves.toBe("email");
  });
});
