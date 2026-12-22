// The second security round: S13–S16.
import { setTimeout as sleep } from "node:timers/promises";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import type { MeResult, Recordings, SeatLinkResult, Story } from "@/contract/api";
import { testEnv } from "./config";
import {
  Browser, type Game, answer, createGroup, groupOf, guess, ist, join, ok, profile, resetClock, round, setNow, sql, today,
  uploadAudio,
} from "./helpers";
import { tone } from "./tone";

const other = postgres(testEnv.DATABASE_URL!, { max: 3, onnotice: () => {} });
afterAll(async () => {
  await other.end();
  await resetClock();
});

async function seatPath(game: Game, playerId: string): Promise<string> {
  const link = ok(await game.host.post<SeatLinkResult>(`/api/groups/${game.groupId}/members/${playerId}/seat-link`));
  return `/api/seat/${link.url.split("/seat/")[1]}`;
}
const groupIds = async (who: Browser) => ok(await who.get("/api/groups")).groups.map((g: { id: string }) => g.id);
const row = async (playerId: string) =>
  (await sql`select display_name, birth_day, deleted_at from players where id = ${playerId}`)[0]!;
const me = async (who: Browser) => ok(await who.get<MeResult>("/api/me")).player!;

/** A member of `game` who is also in another group, with a birthday. */
async function memberOfTwo(game: Game) {
  const member = game.players[1]!;
  const elsewhere = await createGroup();
  await join(elsewhere, { browser: member });
  ok(await member.patch("/api/me", { birthDay: 4, birthMonth: 5 }));
  return { member, elsewhere };
}

describe("S13: a guess is the guesser's own until the reveal", () => {
  it("is not shown to a login attached afterwards", async () => {
    await setNow(ist("2044-03-07T10:00:00"));
    const game = await groupOf(4);
    await setNow(ist("2044-03-08T09:00:00"));
    const guesser = (await round(game)).others.find((p) => p !== game.host)!;
    ok(await guess(game, guesser, 2));
    expect((await today(game, guesser)).current!.myGuess).toBe(2);
    const claimer = await Browser.signedIn();
    ok(await claimer.post(await seatPath(game, guesser.playerId)));
    const view = await today(game, claimer);
    expect(view.current!.myGuess).toBeNull();
    // The screen can still tell that this seat has guessed.
    expect(view.current!.guessedPlayerIds).toContain(view.me.id);
  });
});

describe("S14: no named copy is left behind", () => {
  it("is cleared when the original account is deleted, and so is a copy of the copy", async () => {
    await setNow(ist("2044-03-14T10:00:00"));
    const game = await groupOf(3);
    const { member } = await memberOfTwo(game);
    const first = await Browser.signedIn();
    ok(await first.post(await seatPath(game, member.playerId)));
    const copy = (await me(first)).id;
    await join(await groupOf(1), { browser: first });
    const second = await Browser.signedIn();
    ok(await second.post(await seatPath(game, copy)));
    const copyOfCopy = (await me(second)).id;
    expect(new Set([member.playerId, copy, copyOfCopy]).size).toBe(3);

    ok(await member.del("/api/me", { confirm: "DELETE" }));
    for (const id of [member.playerId, copyOfCopy]) {
      expect(await row(id)).toMatchObject({ displayName: "Deleted player", birthDay: null });
    }
    expect((await today(game)).members).toHaveLength(2);
    expect((await second.get("/api/me")).body.player).toBeNull();
    // The first copy has a group of its own: it keeps its login and that group, without the name.
    expect(await row(copy)).toMatchObject({ displayName: "Player", birthDay: null, deletedAt: null });
    expect(await groupIds(first)).toHaveLength(1);
  });

  it("does not take the original with it when the copy is deleted", async () => {
    await setNow(ist("2044-03-16T10:00:00"));
    const game = await groupOf(3);
    const { member, elsewhere } = await memberOfTwo(game);
    const claimer = await Browser.signedIn();
    ok(await claimer.post(await seatPath(game, member.playerId)));
    ok(await claimer.del("/api/me", { confirm: "DELETE" }));
    expect(await row(member.playerId)).toMatchObject({ displayName: "Arjun", deletedAt: null });
    expect(await groupIds(member)).toEqual([elsewhere.groupId]);
  });

  it("clears a replaced second seat that no login can reach", async () => {
    await setNow(ist("2044-03-18T10:00:00"));
    const game = await groupOf(3);
    const again = await join(game);
    const secondSeat = again.playerId;
    ok(await again.patch("/api/me", { birthDay: 4, birthMonth: 5 }));
    ok(await again.post(await seatPath(game, game.players[1]!.playerId), { confirmReplace: true }));
    expect(await row(secondSeat)).toMatchObject({ displayName: "Deleted player", birthDay: null });
    expect((await me(again)).name).toBe("Arjun");
  });
});

describe("S18: deleting an account takes back only what came from it", () => {
  async function claimed() {
    const game = await groupOf(3);
    const { member } = await memberOfTwo(game);
    const { current, spotlight } = await round(game);
    expect(spotlight).toBe(member);
    const { mediaId } = await uploadAudio(member, tone(2), "audio/webm");
    ok(await member.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId }));
    const claimer = await Browser.signedIn();
    ok(await claimer.post(await seatPath(game, member.playerId)));
    const copy = (await me(claimer)).id;
    return { game, member, claimer, copy, mediaId };
  }
  const gone = async (mediaId: string) =>
    (await sql`select 1 from media where id = ${mediaId} and deleted_at is not null and storage_path is null`).length === 1;

  it("leaves the holder's own group, name, answers and recordings", async () => {
    await setNow(ist("2044-04-04T10:00:00"));
    const { game, member, claimer, copy, mediaId } = await claimed();
    const own = ok(await claimer.post("/api/groups", { ...profile(7), groupName: "Their own", timezone: "Asia/Kolkata" }));
    const clip = await uploadAudio(claimer, tone(2), "audio/webm");
    ok(await claimer.post(`/api/rounds/${own.teaser.roundId}/answer`, { questionId: own.teaser.question.id, choice: 0, mediaId: clip.mediaId }));

    ok(await member.del("/api/me", { confirm: "DELETE" }));

    expect(await groupIds(claimer)).toEqual([own.groupId]);
    expect(await row(copy)).toMatchObject({ displayName: profile(7).name, birthDay: null, deletedAt: null });
    expect(ok(await claimer.get<Recordings>("/api/me/recordings")).items.map((i) => i.mediaId)).toEqual([clip.mediaId]);
    expect(await gone(mediaId)).toBe(true);
    expect((await today(game)).members.map((m) => m.id)).not.toContain(copy);
    expect((await claimer.get(`/api/groups/${game.groupId}/today`)).status).toBe(404);
  });

  it("keeps an email holder signed in, and takes the copied name", async () => {
    await setNow(ist("2044-04-06T10:00:00"));
    const { member, claimer, copy, mediaId } = await claimed();
    await sql`update auth.users set email = ${`copy-${Date.now()}@example.com`} where id = ${await claimer.authUserId()}`;
    ok(await member.del("/api/me", { confirm: "DELETE" }));
    expect((await me(claimer)).id).toBe(copy);
    expect(await row(copy)).toMatchObject({ displayName: "Player", birthDay: null, deletedAt: null });
    expect(await gone(mediaId)).toBe(true);
  });

  it("keeps a birthday the holder set themselves", async () => {
    await setNow(ist("2044-04-08T10:00:00"));
    const { member, claimer, copy } = await claimed();
    await join(await groupOf(1), { browser: claimer });
    ok(await claimer.patch("/api/me", { birthDay: 9, birthMonth: 9, name: "Mine now" }));
    ok(await member.del("/api/me", { confirm: "DELETE" }));
    expect(await row(copy)).toMatchObject({ displayName: "Mine now", birthDay: 9 });
  });
});

describe("S17: a taken-over guess stays hidden through a second claim", () => {
  it("is not re-dated by replacing the seat that was claimed", async () => {
    await setNow(ist("2044-04-11T10:00:00"));
    const game = await groupOf(4);
    await setNow(ist("2044-04-12T09:00:00"));
    const others = (await round(game)).others.filter((p) => p !== game.host);
    const [older, guesser] = [others[0]!, others.at(-1)!];
    ok(await guess(game, guesser, 2));
    const claimer = await Browser.signedIn();
    ok(await claimer.post(await seatPath(game, guesser.playerId)));
    ok(await claimer.post(await seatPath(game, older.playerId), { confirmReplace: true }));
    expect((await today(game, claimer)).current!.myGuess).toBeNull();
  });
});

describe("S15: nothing moves under a claim while it decides", () => {
  it("makes a join and an email wait, so the claimer gets neither", async () => {
    await setNow(ist("2044-03-21T10:00:00"));
    const game = await groupOf(3);
    const victim = game.players[1]!;
    const victimLogin = await victim.authUserId();
    const elsewhere = await createGroup();
    const claimer = await Browser.signedIn();
    const path = await seatPath(game, victim.playerId);

    // Hold the claim open just after it has decided, by locking the login row it is about to remove.
    let release!: () => void;
    let held!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const locked = new Promise<void>((r) => (held = r));
    const holding = other.begin(async (tx) => {
      await tx`select 1 from identities where auth_user_id = ${victimLogin} for update`;
      held();
      await gate;
    });
    let claim, joining, attaching;
    try {
      await locked;
      claim = claimer.post(path);
      await sleep(700);

      joining = victim.post(`/api/g/${elsewhere.token}/join`, profile(1));
      let attached = false;
      const email = `lock-${Date.now()}@example.com`;
      attaching = other`update auth.users set email = ${email} where id = ${victimLogin}`.then(() => (attached = true));
      await sleep(700);
      expect(attached).toBe(false);
    } finally {
      release();
      await holding;
    }
    ok(await claim);
    await joining;
    await attaching;
    expect(await groupIds(claimer)).toEqual([game.groupId]);
    expect((await me(claimer)).email).toBeNull();
  });
});

describe("S16: an answer that was never revealed stays unheard", () => {
  it("is not in the recordings of whoever took the seat, even once its round is skipped", async () => {
    await setNow(ist("2044-03-23T10:00:00"));
    const game = await groupOf(4);
    const { current, spotlight } = await round(game);
    const { mediaId } = await uploadAudio(spotlight, tone(2), "audio/webm");
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId }));
    const claimer = await Browser.signedIn();
    ok(await claimer.post(await seatPath(game, spotlight.playerId)));
    ok(await claimer.post(`/api/groups/${game.groupId}/leave`));
    expect(ok(await claimer.get<Recordings>("/api/me/recordings")).items).toEqual([]);
  });
});

describe("an author who has left", () => {
  it("can still remove their typed answer", async () => {
    await setNow(ist("2044-03-28T10:00:00"));
    const game = await groupOf(4);
    await setNow(ist("2044-03-29T09:00:00"));
    const { current, spotlight, others } = await round(game);
    await answer(game, 1, "words I left behind");
    for (const member of others) ok(await guess(game, member, 1));
    const stays = others.find((p) => p !== game.host)!;
    ok(await spotlight.post(`/api/groups/${game.groupId}/leave`));
    ok(await spotlight.del(`/api/rounds/${current.roundId}/clip`));
    const story = ok(await stays.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(story.items.find((i) => i.roundId === current.roundId)).toMatchObject({ text: null, removed: true });
    // Only their own: the rest of the group's past is closed to them.
    expect((await spotlight.del(`/api/rounds/${game.teaserId}/clip`)).status).toBe(404);
  });
});

describe("S19: a request still waiting when its seat is claimed is refused", () => {
  /**
   * Holds the claim open with the group locked (it waits to remove the old login row), then sends
   * the member's own request, which passes the login check and queues for the group.
   */
  async function behindAClaim(game: Game, member: Browser, request: () => Promise<{ status: number }>) {
    const claimer = await Browser.signedIn();
    const path = await seatPath(game, member.playerId);
    const login = await member.authUserId();
    const calls = await other.begin(async (tx) => {
      await tx`select 1 from identities where auth_user_id = ${login} for update`;
      const claim = claimer.post(path);
      await blocked("delete from identities");
      const late = request();
      await blocked("from groups where id");
      return { claim, late };
    });
    ok(await calls.claim);
    return { claimer, status: (await calls.late).status };
  }

  /** Waits until a query like this is waiting for a lock: the order is then fixed, however slow the server. */
  async function blocked(query: string): Promise<void> {
    for (let i = 0; i < 300; i++) {
      const found = await sql`
        select 1 from pg_stat_activity where wait_event_type = 'Lock' and query ilike ${`%${query}%`}`;
      if (found.length > 0) return;
      await sleep(100);
    }
    throw new Error(`Nothing is waiting on: ${query}`);
  }

  it("for an answer, and for leaving the group", async () => {
    await setNow(ist("2044-04-18T10:00:00"));
    const game = await groupOf(4);
    const { current, spotlight } = await round(game);
    const answered = await behindAClaim(game, spotlight, () =>
      spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, text: "mine" }),
    );
    expect(answered.status).toBe(401);
    expect((await today(game, answered.claimer)).current).toMatchObject({ spotlightAnswered: false, myAnswer: null });

    const leaver = game.players[3]!;
    const left = await behindAClaim(game, leaver, () => leaver.post(`/api/groups/${game.groupId}/leave`));
    expect(left.status).toBe(401);
    expect((await today(game, left.claimer)).members).toHaveLength(4);
  });
});
