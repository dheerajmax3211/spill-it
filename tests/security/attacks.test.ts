// Attacks from SECURITY-REVIEW.md, run against a production build. `pnpm test` does not include
// them, because they need that build. From app/:
//   NEXT_DIST_DIR=.next-sec pnpm build     (Next rewrites tsconfig.json; restore it afterwards)
//   APP_URL=http://localhost:3300 GIFT_REQUEST_ENABLED=true OWNER_WHATSAPP=919000000000 NEXT_DIST_DIR=.next-sec pnpm start -p 3300
//   pnpm vitest run --config tests/security/vitest.config.ts
// `it.fails` marks an open finding: the body states the safe behaviour. Once it is fixed the test
// goes red; change it to `it`.
import { setTimeout as sleep } from "node:timers/promises";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { CreateMediaResult, GroupList, Recordings, SeatLinkResult } from "@/contract/api";
import {
  answer, Browser, errorOf, type Game, createGroup, groupOf, guess, join, ok, profile, round, sql, today,
} from "../server/helpers";
import { tone } from "../server/tone";
import { BASE, testEnv } from "./config";

// The app's browser client, kept in memory: a test has no cookies for it to live in.
vi.mock("@supabase/ssr", async (actual) => {
  const { createClient } = await import("@supabase/supabase-js");
  const kept = new Map<string, string>();
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  return {
    ...(await actual<typeof import("@supabase/ssr")>()),
    createBrowserClient: (url: string, key: string) =>
      createClient(url, key, { auth: { storage, autoRefreshToken: false, detectSessionInUrl: false } }),
  };
});
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", testEnv.NEXT_PUBLIC_SUPABASE_URL!);
vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", testEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
vi.stubGlobal("location", { protocol: "http:" });
// The client code calls its own server by path; send those to the build under attack.
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
  typeof input === "string" && input.startsWith("/")
    ? realFetch(`${BASE}${input}`, { ...init, headers: { ...(init?.headers as Record<string, string>), Origin: BASE } })
    : realFetch(input, init),
);

beforeAll(async () => {
  const reply = await fetch(`${BASE}/api/test/clock`).catch(() => null);
  if (reply?.status !== 404) throw new Error(`Start a production build on ${BASE} first (see the top of this file).`);
});

async function seatPath(game: Game, seat: Browser): Promise<string> {
  const link = ok(await game.host.post<SeatLinkResult>(`/api/groups/${game.groupId}/members/${seat.playerId}/seat-link`));
  return `/api/seat/${link.url.split("/seat/")[1]}`;
}

const files = (mediaId: string) => sql`select name from storage.objects where bucket_id = 'audio' and name like ${`%${mediaId}%`}`;

async function rawUpload(who: Browser, seconds: number) {
  const made = ok(await who.post<CreateMediaResult>("/api/media", { contentType: "audio/webm", bytes: 1000 }));
  const put = () =>
    fetch(made.uploadUrl, { method: "PUT", headers: { "Content-Type": "audio/webm" }, body: new Uint8Array(tone(seconds)) });
  expect((await put()).status).toBe(200);
  return { id: made.mediaId, put };
}

/** The code in the newest of `count` emails to an address, from the local test inbox. */
async function newestCode(to: string, count: number): Promise<string> {
  const inbox = "http://127.0.0.1:54324/api/v1";
  for (let i = 0; i < 50; i++) {
    const found = (await (await fetch(`${inbox}/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as { messages: { ID: string }[] };
    if (found.messages.length >= count) {
      const mail = (await (await fetch(`${inbox}/message/${found.messages[0]!.ID}`)).json()) as { HTML: string };
      return />\s*(\d{6})\s*</.exec(mail.HTML)?.[1] ?? "";
    }
    await sleep(200);
  }
  throw new Error(`No email for ${to}`);
}

describe("findings", () => {
  it("S1: a host cannot read the spotlight's answer early by claiming their seat", async () => {
    const game = await groupOf(3);
    await answer(game, 3, "before the reveal");
    const { spotlight } = await round(game);
    const sock = await Browser.signedIn();
    await sock.post(await seatPath(game, spotlight));
    const seen = await sock.get(`/api/groups/${game.groupId}/today`);
    expect(seen.bytes.toString()).not.toContain("before the reveal");
  });

  it("S1: a seat link for one group gives nothing in the member's other groups", async () => {
    const game = await groupOf(3);
    const victim = game.players[1]!;
    const other = await createGroup();
    ok(await victim.post(`/api/g/${other.token}/join`, profile(5)));
    const sock = await Browser.signedIn();
    await sock.post(await seatPath(game, victim));
    expect((await sock.get(`/api/groups/${other.groupId}/today`)).status).not.toBe(200);
  });

  it("S2: opening a stranger's seat link does not hand over the groups you already have", async () => {
    const trap = await groupOf(2);
    const victims = await groupOf(3);
    await victims.host.post(await seatPath(trap, trap.players[1]!));
    const groups = ok(await victims.host.get<GroupList>("/api/groups")).groups;
    expect(ok(await victims.host.get("/api/me")).player.id).toBe(victims.host.playerId);
    expect(groups.map((g) => g.id)).toEqual([victims.groupId]);
  });

  it("S2: a real member who joined later is not deleted by opening someone else's link", async () => {
    const game = await groupOf(4);
    await game.players[3]!.post(await seatPath(game, game.players[1]!));
    expect((await today(game)).members).toHaveLength(4);
  });

  it("S3: a removed member cannot walk back in with the same link", async () => {
    const game = await groupOf(4);
    const removed = game.players[3]!;
    ok(await game.host.del(`/api/groups/${game.groupId}/members/${removed.playerId}`));
    expect((await removed.post(`/api/g/${game.token}/join`, profile(6))).status).not.toBe(200);
  });

  it("S4: deleting a recording while it is converting leaves no file", async () => {
    const { host } = await groupOf(1);
    const { id } = await rawUpload(host, 19);
    const converting = host.post(`/api/media/${id}/complete`);
    await sleep(120);
    ok(await host.del(`/api/media/${id}`));
    await converting;
    expect(await files(id)).toHaveLength(0);
  });

  it("S5: an upload URL is no use once its recording is deleted", async () => {
    const { host } = await groupOf(1);
    const { id, put } = await rawUpload(host, 2);
    ok(await host.post(`/api/media/${id}/complete`));
    ok(await host.del(`/api/media/${id}`));
    await put();
    expect(await files(id)).toHaveLength(0);
  });

  it("S6: a code from someone else's request does not move this browser into their account", async () => {
    const email = `mixup-${Date.now()}@example.com`;
    const [victim, attacker] = [(await groupOf(1)).host, (await groupOf(1)).host];
    // The victim's browser, running the app's own client code.
    const { sendEmailCode, verifyEmailCode, supabase } = await import("@/client/supabase");
    const who = async () => (await supabase().auth.getSession()).data.session!.user.id;
    await supabase().auth.setSession((await victim.supabase.auth.getSession()).data.session!);
    const mine = await who();

    expect(await sendEmailCode(email)).toBe("email_change");
    await newestCode(email, 1);
    await attacker.supabase.auth.updateUser({ email });
    const newest = await newestCode(email, 2);
    await expect(verifyEmailCode(email, newest, "email_change")).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await who()).toBe(mine);
    // By now the address is the attacker's. Signing in to it would leave the victim's seat: ask first.
    await expect(sendEmailCode(email)).rejects.toThrow(/already has a seat/);
    expect(await who()).toBe(mine);
  });

  it("S7: a seat link dies when the host who made it leaves", async () => {
    const game = await groupOf(4);
    const path = await seatPath(game, game.players[2]!);
    ok(await game.host.post(`/api/groups/${game.groupId}/leave`));
    expect((await (await Browser.signedIn()).post(path)).status).toBe(410);
  });

  it("S9: a former member does not learn the group's new name", async () => {
    const game = await groupOf(4);
    const { current, spotlight } = await round(game);
    const { id } = await rawUpload(spotlight, 2);
    ok(await spotlight.post(`/api/media/${id}/complete`));
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId: id }));
    ok(await spotlight.post(`/api/groups/${game.groupId}/leave`));
    ok(await game.host.patch(`/api/groups/${game.groupId}`, { name: "Renamed since" }));
    expect(ok(await spotlight.get<Recordings>("/api/me/recordings")).items[0]!.groupName).not.toBe("Renamed since");
  });

  it("S10: a NUL character is refused as bad input, not a server error", async () => {
    const { host } = await groupOf(1);
    expect((await host.get("/api/g/%00")).status).toBeLessThan(500);
  });
});

describe("found in the second round", () => {
  it("S13: a host cannot read a guesser's pick early by claiming their seat", async () => {
    const game = await groupOf(4);
    const guesser = (await round(game)).others.find((p) => p !== game.host)!;
    ok(await guess(game, guesser, 2));
    const sock = await Browser.signedIn();
    ok(await sock.post(await seatPath(game, guesser)));
    expect((await today(game, sock)).current!.myGuess).toBeNull();
  });

  it("S14: deleting an account also clears the copy a seat link made", async () => {
    const game = await groupOf(3);
    const member = game.players[1]!;
    const other = await createGroup();
    ok(await member.post(`/api/g/${other.token}/join`, { ...profile(1), name: "Real Name" }));
    ok(await member.patch("/api/me", { birthDay: 4, birthMonth: 5 }));
    ok(await (await Browser.signedIn()).post(await seatPath(game, member)));
    ok(await member.del("/api/me", { confirm: "DELETE" }));
    const names = (await today(game)).members.map((m) => m.name);
    expect(names).not.toContain("Real Name");
  });

  it("S16: whoever took a seat cannot play an answer whose round was skipped", async () => {
    const game = await groupOf(4);
    const { current, spotlight } = await round(game);
    const { id } = await rawUpload(spotlight, 2);
    ok(await spotlight.post(`/api/media/${id}/complete`));
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId: id }));
    const sock = await Browser.signedIn();
    ok(await sock.post(await seatPath(game, spotlight)));
    ok(await sock.post(`/api/groups/${game.groupId}/leave`));
    expect(ok(await sock.get<Recordings>("/api/me/recordings")).items).toHaveLength(0);
  });

  it("a refused seat claim costs nothing, and replacing your own second seat needs a yes", async () => {
    const game = await groupOf(3);
    const outsider = (await groupOf(3)).players[2]!;
    const path = await seatPath(game, game.players[1]!);
    expect(ok(await outsider.get(path)).canClaim).toBe(false);
    expect(errorOf(await outsider.post(path, { confirmReplace: true }))).toEqual([409, "ALREADY_MEMBER"]);
    const second = await join(game);
    expect(ok(await second.get(path)).replaces).toBe(second.name);
    expect(errorOf(await second.post(path))).toEqual([409, "ALREADY_MEMBER"]);
    ok(await second.post(path, { confirmReplace: true }));
    expect(errorOf(await outsider.get(path))).toEqual([410, "SEAT_LINK_INVALID"]);
  });

  it("the author can take down a typed answer after the reveal, not before, and other members never", async () => {
    const game = await groupOf(3);
    const { current, spotlight, others } = await round(game);
    const path = `/api/rounds/${current.roundId}/clip`;
    await answer(game, 1, "typed words");
    expect((await spotlight.del(path)).status).toBe(404);
    for (const other of others) ok(await guess(game, other, 1));
    expect((await others.find((p) => p !== game.host)!.del(path)).status).toBe(403);
    ok(await spotlight.del(path));
    expect((await game.host.get(`/api/groups/${game.groupId}/story`)).bytes.toString()).not.toContain("typed words");
  });
});

describe("found in the third round", () => {
  it("S17: a second seat claim does not reveal the pick the first one hid", async () => {
    const game = await groupOf(4);
    const members = (await round(game)).others.filter((p) => p !== game.host);
    const [older, guesser] = [members[0]!, members.at(-1)!];
    ok(await guess(game, guesser, 2));
    const sock = await Browser.signedIn();
    ok(await sock.post(await seatPath(game, guesser)));
    ok(await sock.post(await seatPath(game, older), { confirmReplace: true }));
    expect((await today(game, sock)).current!.myGuess).toBeNull();
  });

  it("S18: deleting an account leaves alone what the claimer of its seat did elsewhere", async () => {
    const game = await groupOf(3);
    const member = game.players[1]!;
    ok(await member.post(`/api/g/${(await createGroup()).token}/join`, profile(1)));
    const claimer = await Browser.signedIn();
    ok(await claimer.post(await seatPath(game, member)));
    const own = ok(await claimer.post("/api/groups", { ...profile(2), groupName: "Their own", timezone: "Asia/Kolkata" }));
    ok(await member.del("/api/me", { confirm: "DELETE" }));
    expect((await claimer.get(`/api/groups/${own.groupId}/today`)).status).toBe(200);
  });

  it("S15: a group joined while a seat is being claimed is not handed over", async () => {
    const game = await groupOf(3);
    const member = game.players[1]!;
    const other = await createGroup();
    const sock = await Browser.signedIn();
    const path = await seatPath(game, member);
    const login = await member.authUserId();
    // Holding the login's row keeps the claim open while the member joins the other group.
    const calls = await sql.begin(async (tx) => {
      await tx`select 1 from identities where auth_user_id = ${login} for update`;
      const claim = sock.post(path);
      await sleep(500);
      const joining = member.post(`/api/g/${other.token}/join`, profile(4));
      await sleep(500);
      return { claim, joining };
    });
    ok(await calls.claim);
    ok(await calls.joining);
    expect((await sock.get(`/api/groups/${other.groupId}/today`)).status).toBe(404);
  });
});

describe("found in the fourth round", () => {
  it("S19: a guess on its way while the seat is claimed is not shown to the claimer", async () => {
    const game = await groupOf(4);
    const { current, others } = await round(game);
    const guesser = others.find((p) => p !== game.host)!;
    const sock = await Browser.signedIn();
    const path = await seatPath(game, guesser);
    // The lock only fixes the order: the claim first, the guess waiting behind it.
    const calls = await sql.begin(async (tx) => {
      await tx`select 1 from groups where id = ${game.groupId} for update`;
      const claim = sock.post(path);
      await sleep(500);
      const late = guesser.post(`/api/rounds/${current.roundId}/guess`, { questionId: current.question.id, choice: 2 });
      await sleep(500);
      return { claim, late };
    });
    ok(await calls.claim);
    await calls.late;
    expect((await today(game, sock)).current!.myGuess).toBeNull();
  });
});

describe("found in the sixth round", () => {
  it("S23: an address someone else signed up with does not cost a player their seat", async () => {
    const email = `squatted-${Date.now()}@example.com`;
    await new Browser().supabase.auth.signUp({ email, password: "attacker-password" });
    const victim = (await groupOf(1)).host;
    vi.resetModules();
    const { sendEmailCode, verifyEmailCode, supabase } = await import("@/client/supabase");
    await supabase().auth.setSession((await victim.supabase.auth.getSession()).data.session!);
    await newestCode(email, 1);
    await sleep(1100);
    // Told "That email already has a seat", which is not true, the player goes on as it suggests.
    const kind = await sendEmailCode(email).catch(() => sendEmailCode(email));
    await verifyEmailCode(email, await newestCode(email, 2), kind).catch(() => undefined);
    const login = (await supabase().auth.getSession()).data.session!.user.id;
    expect(await sql`select 1 from identities where auth_user_id = ${login}`).toHaveLength(1);
  });
});

describe("attacks that fail", () => {
  it("V3: the test clock and the gallery do not exist in production", async () => {
    const browser = new Browser();
    expect((await browser.get("/api/test/clock")).status).toBe(404);
    expect((await browser.post("/api/test/clock", { advanceMs: 1, resetLimits: true })).status).toBe(404);
    expect((await browser.get("/dev/screens")).status).toBe(404);
  });

  it("X4: before the reveal no page or route gives a guesser the answer, and errors do not hint at it", async () => {
    const game = await groupOf(3);
    const { current, others } = await round(game);
    const report = () => others[0]!.post(`/api/rounds/${current.roundId}/report`);
    const before = errorOf(await report());
    await answer(game, 3, "UNIQUE-SECRET");
    expect(errorOf(await report())).toEqual(before);
    for (const path of [
      `/api/groups/${game.groupId}/today`, `/api/groups/${game.groupId}/story`, "/api/groups", "/api/me/recordings",
      `/api/rounds/${current.roundId}/card.png`, `/groups/${game.groupId}`, `/g/${game.token}`,
    ]) {
      expect((await others[0]!.get(path)).bytes.toString(), path).not.toContain("UNIQUE-SECRET");
    }
    expect((await today(game, others[0]!)).current!.myAnswer).toBeNull();
    expect((await others[0]!.get(`/api/rounds/${current.roundId}/card.png`)).status).toBe(404);
    expect(ok(await guess(game, others[0]!, 3))).toEqual({ revealed: false });
  });

  it("O14: four claims at once give one seat, and an expired link gives none", async () => {
    const game = await groupOf(3);
    const path = await seatPath(game, game.players[1]!);
    const thieves = await Promise.all([1, 2, 3, 4].map(() => Browser.signedIn()));
    const statuses = (await Promise.all(thieves.map((t) => t.post(path)))).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 410, 410, 410]);
    const next = await seatPath(game, game.players[1]!);
    await sql`update seat_links set expires_at = now() - interval '1 second' where group_id = ${game.groupId} and used_at is null`;
    expect((await (await Browser.signedIn()).post(next)).status).toBe(410);
  });

  it("X8: other sites cannot make a change, even with Next's internal header", async () => {
    const { host } = await groupOf(1);
    const attempts: Record<string, string>[] = [
      { Origin: "https://evil.test" },
      { Origin: "null" },
      { Origin: `${BASE}.evil.test` },
      { Origin: "https://evil.test", "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy" },
    ];
    for (const extra of attempts) {
      expect((await host.request("PATCH", "/api/me", { name: "Hacked" }, extra)).status).toBe(403);
    }
  });

  it("an address signed up with a password first cannot be used to get into the account later", async () => {
    const email = `prehijack-${Date.now()}@example.com`;
    const password = "chosen-by-attacker-1";
    expect((await new Browser().supabase.auth.signUp({ email, password })).data.session).toBeNull();
    // The owner of the address later signs in with a code, which confirms it.
    await sleep(1200);
    const owner = new Browser();
    expect((await owner.supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })).error).toBeNull();
    expect((await owner.supabase.auth.verifyOtp({ email, token: await newestCode(email, 2), type: "email" })).error).toBeNull();
    const { error } = await new Browser().supabase.auth.signInWithPassword({ email, password });
    expect(error?.code).toBe("invalid_credentials");
  });

  it("X10: the session of a deleted account can do nothing", async () => {
    const game = await createGroup();
    const member = await join(game);
    const cookie = member.cookieNames().map((n) => `${n}=${encodeURIComponent(member.cookie(n)!)}`).join("; ");
    ok(await member.del("/api/me", { confirm: "DELETE" }));
    const reply = await fetch(`${BASE}/api/g/${game.token}/join`, {
      method: "POST",
      headers: { Origin: BASE, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify(profile(1)),
    });
    expect(reply.status).toBe(401);
  });

  it("audio: a playlist dressed as a recording is refused", async () => {
    const { host } = await groupOf(1);
    const made = ok(await host.post<CreateMediaResult>("/api/media", { contentType: "audio/mpeg", bytes: 100 }));
    const body = "ID3#EXTM3U\n#EXTINF:10,\nfile:///etc/passwd\n#EXT-X-ENDLIST\n";
    await fetch(made.uploadUrl, { method: "PUT", headers: { "Content-Type": "audio/mpeg" }, body });
    expect(errorOf(await host.post(`/api/media/${made.mediaId}/complete`))).toEqual([400, "BAD_AUDIO"]);
  });
});
