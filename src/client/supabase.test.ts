import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getSession: vi.fn(), verifyOtp: vi.fn(), setSession: vi.fn(), updateUser: vi.fn(), signInWithOtp: vi.fn(), signInWithOAuth: vi.fn() };
vi.mock("@supabase/ssr", () => ({ createBrowserClient: () => ({ auth }) }));

const release = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }));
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
  vi.stubGlobal("fetch", release);
  auth.signInWithOAuth.mockResolvedValue({ error: null });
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

describe("S23: an address held by a login with no seat", () => {
  it("is cleared before anything is asked of Auth, in a browser with a seat or without", async () => {
    const { sendEmailCode } = await import("./supabase");
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await sendEmailCode("f@example.com");
    expect(release).toHaveBeenCalledWith("/api/me/email", expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "f@example.com" }) }));
    expect(release.mock.invocationCallOrder[0]!).toBeLessThan(auth.signInWithOtp.mock.invocationCallOrder[0]!);

    auth.getSession.mockResolvedValue(session("mine"));
    await sendEmailCode("g@example.com");
    expect(release.mock.invocationCallOrder[1]!).toBeLessThan(auth.updateUser.mock.invocationCallOrder[0]!);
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

describe("Google sign-in", () => {
  const chrome = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36";
  const whatsapp = `${chrome} WhatsApp/2.24`;
  const settings = (google: boolean) => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ external: { google } }) });
  const to = { provider: "google", options: { redirectTo: "http://localhost:3000/auth/callback" } };

  const page = { cookie: "" };

  beforeEach(() => {
    page.cookie = "";
    vi.stubGlobal("location", { protocol: "http:", origin: "http://localhost:3000" });
    vi.stubGlobal("document", page);
  });

  // Never linkIdentity: Auth would tie whoever opened the address to the sender's login (S20).
  it("asks the callback to keep this seat when saving it", async () => {
    const { startGoogle } = await import("./supabase");
    await startGoogle("save");
    expect(auth.signInWithOAuth).toHaveBeenCalledWith(to);
    expect(page.cookie).toBe("google_switch=1; Path=/auth/callback; SameSite=Lax; Max-Age=0");
  });

  it("says it is switching when signing in, so the account's own seat is opened", async () => {
    const { startGoogle } = await import("./supabase");
    await startGoogle("sign-in");
    expect(auth.signInWithOAuth).toHaveBeenCalledWith(to);
    expect(page.cookie).toBe("google_switch=1; Path=/auth/callback; SameSite=Lax; Max-Age=600");
  });

  it("says so when Auth refuses to start", async () => {
    const { startGoogle } = await import("./supabase");
    auth.signInWithOAuth.mockResolvedValue({ error: { code: "provider_disabled", message: "no", status: 400 } });
    await expect(startGoogle("save")).rejects.toMatchObject({ code: "SERVER" });
  });

  it("is offered only when the server has it switched on", async () => {
    const { googleOffered } = await import("./supabase");
    vi.stubGlobal("fetch", settings(true));
    await expect(googleOffered(chrome)).resolves.toBe(true);
    vi.stubGlobal("fetch", settings(false));
    await expect(googleOffered(chrome)).resolves.toBe(false);
  });

  it("is not offered inside a chat app's browser, where Google refuses to sign people in", async () => {
    const { googleOffered } = await import("./supabase");
    vi.stubGlobal("fetch", settings(true));
    await expect(googleOffered(whatsapp)).resolves.toBe(false);
  });

  it("is not offered when the settings cannot be read", async () => {
    const { googleOffered } = await import("./supabase");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(googleOffered(chrome)).resolves.toBe(false);
  });
});
