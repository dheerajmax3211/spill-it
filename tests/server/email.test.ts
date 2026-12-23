// O15: add an email, then sign in on another browser with the 6-digit code and get the same seat.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MeResult, SeatLinkResult } from "@/contract/api";
import { Browser, groupOf, ist, ok, resetClock, setNow, sql, today } from "./helpers";

afterAll(resetClock);

const MAIL = "http://127.0.0.1:54324";

/** The latest email to an address in the local test inbox. */
async function mail(to: string, after: Set<string> = new Set()): Promise<{ id: string; html: string; code: string }> {
  for (let i = 0; i < 50; i++) {
    const found = (await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as {
      messages: { ID: string }[];
    };
    const message = found.messages.find((m) => !after.has(m.ID));
    if (message) {
      const full = (await (await fetch(`${MAIL}/api/v1/message/${message.ID}`)).json()) as { HTML: string };
      const code = />\s*(\d{6})\s*</.exec(full.HTML)?.[1] ?? "";
      return { id: message.ID, html: full.HTML, code };
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`No email for ${to}`);
}

const address = (name: string) => `${name}-${Date.now()}@example.com`;

// For about ten seconds after `supabase start`, Auth has not yet loaded our templates and sends
// its stock ones. Wait that out, so the tests below judge the real template.
beforeAll(async () => {
  for (let attempt = 0; attempt < 30; attempt++) {
    const browser = await Browser.signedIn();
    const email = address(`warmup${attempt}`);
    await browser.supabase.auth.updateUser({ email });
    if ((await mail(email)).code) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Auth never used supabase/templates/code.html.");
});

describe("O15: email codes", () => {
  it("keeps the seat across browsers, with wrong and expired codes refused", async () => {
    await setNow(ist("2039-01-03T10:00:00"));
    const game = await groupOf(3);
    const player = game.players[1]!;
    const email = address("arjun");

    expect((await player.supabase.auth.updateUser({ email })).error).toBeNull();
    const first = await mail(email);
    expect(first.code).toMatch(/^\d{6}$/);
    expect(first.html).toContain("Your Spill It code");
    expect(first.html).not.toContain("<a "); // a code, not a link
    const wrong = first.code === "000000" ? "111111" : "000000";
    expect((await player.supabase.auth.verifyOtp({ email, token: wrong, type: "email_change" })).error?.code).toBe("otp_expired");
    expect((await player.supabase.auth.verifyOtp({ email, token: first.code, type: "email_change" })).error).toBeNull();
    expect(ok(await player.get<MeResult>("/api/me")).player!.email).toBe(email);

    // Another browser, no account yet.
    const laptop = new Browser();
    expect((await laptop.supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })).error).toBeNull();
    const second = await mail(email, new Set([first.id]));
    expect(second.html).not.toContain("<a ");

    // An hour-old code no longer works.
    const userId = await player.authUserId();
    await sql`update auth.users set recovery_sent_at = now() - interval '2 hours' where id = ${userId}`;
    expect((await laptop.supabase.auth.verifyOtp({ email, token: second.code, type: "email" })).error?.code).toBe("otp_expired");

    await new Promise((r) => setTimeout(r, 1100));
    expect((await laptop.supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })).error).toBeNull();
    const third = await mail(email, new Set([first.id, second.id]));
    expect((await laptop.supabase.auth.verifyOtp({ email, token: third.code, type: "email" })).error).toBeNull();

    const me = ok(await laptop.get<MeResult>("/api/me")).player!;
    expect(me.id).toBe(player.playerId);
    expect((await today(game, laptop)).me.id).toBe(player.playerId);
  });

  it("says an address is taken, so the app can send a sign-in code instead", async () => {
    await setNow(ist("2039-03-07T10:00:00"));
    const [first, second] = [await groupOf(1), await groupOf(1)];
    const email = address("taken");
    await first.host.supabase.auth.updateUser({ email });
    expect((await first.host.supabase.auth.verifyOtp({ email, token: (await mail(email)).code, type: "email_change" })).error).toBeNull();
    expect((await second.host.supabase.auth.updateUser({ email })).error?.code).toBe("email_exists");
  });

  it("does not create an account for an address nobody saved", async () => {
    const { error } = await new Browser().supabase.auth.signInWithOtp({ email: address("nobody"), options: { shouldCreateUser: false } });
    expect(error?.code).toBe("otp_disabled");
  });

  it("a seat link leaves an email login able to sign back in", async () => {
    await setNow(ist("2039-02-07T10:00:00"));
    const game = await groupOf(3);
    const player = game.players[2]!;
    const email = address("riya");
    await player.supabase.auth.updateUser({ email });
    expect((await player.supabase.auth.verifyOtp({ email, token: (await mail(email)).code, type: "email_change" })).error).toBeNull();

    const link = ok(await game.host.post<SeatLinkResult>(`/api/groups/${game.groupId}/members/${player.playerId}/seat-link`));
    const phone = await Browser.signedIn();
    ok(await phone.post(`/api/seat/${link.url.split("/seat/")[1]}`));
    // The seat moves; the email account is not handed to whoever opened the link.
    expect((await today(game, phone)).me).toMatchObject({ name: "Riya" });
    expect((await today(game, phone)).me.id).not.toBe(player.playerId);
    expect(ok(await player.get<MeResult>("/api/me")).player).toMatchObject({ id: player.playerId, email });
  });
});

describe("S23: a login with no seat does not hold an address against its owner", () => {
  const password = "attacker-password";

  it("is removed when the address is about to be saved", async () => {
    const email = address("squatted");
    await new Browser().supabase.auth.signUp({ email, password });
    const player = (await groupOf(1)).host;
    expect((await player.supabase.auth.updateUser({ email })).error?.code).toBe("email_exists");

    ok(await player.post("/api/me/email", { email: email.toUpperCase() }));
    expect((await player.supabase.auth.updateUser({ email })).error).toBeNull();
    expect((await new Browser().supabase.auth.signInWithPassword({ email, password })).error).not.toBeNull();
  });

  it("leaves a login that has a seat, and answers the same for any address", async () => {
    const email = address("seated");
    const owner = (await groupOf(1)).host;
    await sql`update auth.users set email = ${email}, email_confirmed_at = now(), is_anonymous = false
              where id = ${await owner.authUserId()}`;

    expect(ok(await new Browser().post("/api/me/email", { email }))).toEqual({ ok: true });
    expect(ok(await new Browser().post("/api/me/email", { email: address("unknown") }))).toEqual({ ok: true });
    expect(await sql`select 1 from auth.users where email = ${email}`).toHaveLength(1);
  });

  it("takes an address with accented letters, as the screen and Auth do", async () => {
    expect(ok(await new Browser().post("/api/me/email", { email: "jo@münchen.de" }))).toEqual({ ok: true });
  });

  it("wants an address", async () => {
    expect((await new Browser().post("/api/me/email", { email: "nonsense" })).status).toBe(400);
  });
});
