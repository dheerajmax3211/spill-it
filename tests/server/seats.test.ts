// O14 and the reviews' S1, S2, H1, H2, M1, S7: a seat link gives one group's seat and nothing else.
import { afterAll, describe, expect, it } from "vitest";
import type { MeResult, Recordings, SeatLinkResult, SeatPreview, Story, TodayView } from "@/contract/api";
import {
  Browser, type Game, answer, errorOf, groupOf, guess, HOUR, advance, ist, join, ok, resetClock, round, setNow, sql,
  today, uploadAudio,
} from "./helpers";
import { tone } from "./tone";

afterAll(resetClock);

async function seatPath(game: Game, playerId: string): Promise<string> {
  const link = ok(await game.host.post<SeatLinkResult>(`/api/groups/${game.groupId}/members/${playerId}/seat-link`));
  return `/api/seat/${link.url.split("/seat/")[1]}`;
}

const groupIds = async (who: Browser) =>
  ok(await who.get("/api/groups")).groups.map((g: { id: string }) => g.id).sort();
const player = async (who: Browser) => ok(await who.get<MeResult>("/api/me")).player!;
const deleted = async (...ids: string[]) =>
  (await sql`select 1 from players where id in ${sql(ids)} and deleted_at is not null`).length;

describe("S1: a seat link gives access to that group's seat only", () => {
  it("does not hand over the person's other groups, hosting or recordings", async () => {
    await setNow(ist("2042-03-03T10:00:00"));
    // The victim hosts their own group, with a recording in it, and also plays in the attacker's.
    const own = await groupOf(3);
    const victim = own.host;
    const current = (await round(own)).current;
    const clip = await uploadAudio(victim, tone(2), "audio/webm");
    await sql`update answers set media_id = ${clip.mediaId}, text = null where round_id = ${own.teaserId}`;
    const theirs = await groupOf(2);
    await join(theirs, { browser: victim });
    const seat = (await today(theirs)).members.find((m) => m.name === "Riya")!.id;

    const attacker = await Browser.signedIn();
    ok(await attacker.post(await seatPath(theirs, seat)));

    expect(await groupIds(attacker)).toEqual([theirs.groupId]);
    expect((await attacker.get(`/api/groups/${own.groupId}/today`)).status).toBe(404);
    expect(ok(await attacker.get<Recordings>("/api/me/recordings")).items).toEqual([]);
    expect((await attacker.del(`/api/media/${clip.mediaId}`)).status).toBe(404);
    expect((await today(theirs, attacker)).me.name).toBe("Riya");

    expect(await groupIds(victim)).toEqual([own.groupId]);
    expect((await today(own, victim)).group.isHost).toBe(true);
    expect((await today(own, victim)).current!.roundId).toBe(current.roundId);
    expect(ok(await victim.get<Recordings>("/api/me/recordings")).items).toHaveLength(1);
    expect(await deleted(victim.playerId, (await player(attacker)).id)).toBe(0);
  });

  it("does not hand over an email account", async () => {
    await setNow(ist("2042-03-10T10:00:00"));
    const game = await groupOf(3);
    const target = game.players[1]!;
    await sql`update auth.users set email = ${`seat-${Date.now()}@example.com`} where id = ${await target.authUserId()}`;

    const claimer = await Browser.signedIn();
    ok(await claimer.post(await seatPath(game, target.playerId)));

    const mine = await player(claimer);
    expect(mine.id).not.toBe(target.playerId);
    expect(mine).toMatchObject({ name: "Arjun", email: null });
    expect((await today(game, claimer)).members.map((m) => m.id)).toContain(mine.id);
    // The email login is untouched; it just no longer holds this seat.
    expect((await player(target)).id).toBe(target.playerId);
    expect((await target.get(`/api/groups/${game.groupId}/today`)).status).toBe(404);
  });

  it("does not show the spotlight's answer, recording or not, to whoever took the seat before the reveal", async () => {
    await setNow(ist("2042-03-14T10:00:00"));
    const game = await groupOf(3);
    const { current, spotlight } = await round(game);
    const clip = await uploadAudio(spotlight, tone(2), "audio/webm");
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 3, mediaId: clip.mediaId }));
    await advance(1000);

    const host = await Browser.signedIn();
    ok(await host.post(await seatPath(game, spotlight.playerId)));
    const seen = (await today(game, host)).current!;
    expect(seen).toMatchObject({ spotlightAnswered: true, myAnswer: null });
    expect(ok(await host.get<Recordings>("/api/me/recordings")).items).toEqual([]);

    // Once revealed it is the group's to hear, this login included.
    await setNow(ist("2042-03-14T21:00:30"));
    expect((await today(game, host)).last!.audio).not.toBeNull();
    expect(ok(await host.get<Recordings>("/api/me/recordings")).items).toHaveLength(1);
  });

  it("still shows the answer to a login that was there when it was saved", async () => {
    await setNow(ist("2042-03-16T10:00:00"));
    const game = await groupOf(3);
    const { spotlight } = await round(game);
    await answer(game, 2, "Mine to see");
    expect((await today(game, spotlight)).current!.myAnswer).toMatchObject({ choice: 2, text: "Mine to see" });
  });
});

describe("S2 and H2: nobody is merged or deleted without knowing", () => {
  it("names the seat and what it would replace, and asks before replacing", async () => {
    await setNow(ist("2042-03-17T10:00:00"));
    const game = await groupOf(4);
    const [, , riya, sam] = game.players;
    const path = await seatPath(game, riya!.playerId);

    expect(ok(await sam!.get<SeatPreview>(path))).toEqual({ name: "Riya", groupName: "College idiots", replaces: "Sam", canClaim: true });
    expect(ok(await new Browser().get<SeatPreview>(path))).toMatchObject({ name: "Riya", replaces: null, canClaim: true });
    expect(ok(await riya!.get<SeatPreview>(path))).toMatchObject({ name: "Riya", replaces: null, canClaim: true });

    expect(errorOf(await sam!.post(path))).toEqual([409, "ALREADY_MEMBER"]);
    expect(errorOf(await sam!.post(path, { confirmReplace: false }))).toEqual([409, "ALREADY_MEMBER"]);
    expect((await today(game)).members).toHaveLength(4);
    // Neither looking nor refusing used the link up.
    ok(await (await Browser.signedIn()).post(path));
    expect(errorOf(await new Browser().get(path))).toEqual([410, "SEAT_LINK_INVALID"]);
    expect(errorOf(await new Browser().get("/api/seat/no-such-link"))).toEqual([410, "SEAT_LINK_INVALID"]);
  });

  it.each([
    ["has another group", async (_game: Game, who: Browser) => { await join(await groupOf(1), { browser: who }); }],
    ["has a saved email", async (_game: Game, who: Browser) => {
      await sql`update auth.users set email = ${`keep-${Date.now()}@example.com`} where id = ${await who.authUserId()}`;
    }],
    ["has answered", async (game: Game, who: Browser) => {
      await sql`update rounds set spotlight_id = ${who.playerId} where id = ${game.teaserId}`;
    }],
    ["has a finished guess", async (game: Game, who: Browser) => {
      await setNow(ist("2042-03-21T09:00:00"));
      await answer(game, 0);
      for (const other of (await round(game)).others) ok(await guess(game, other, 0));
      expect(await sql`select 1 from guesses where player_id = ${who.playerId}`).toHaveLength(1);
    }],
  ])("refuses a browser whose player %s, confirmed or not", async (_what, prepare) => {
    await setNow(ist("2042-03-20T10:00:00"));
    const game = await groupOf(4);
    const newest = game.players[3]!;
    await prepare(game, newest);
    const before = await groupIds(newest);
    const path = await seatPath(game, game.players[2]!.playerId);

    expect(ok(await newest.get<SeatPreview>(path))).toMatchObject({ replaces: null, canClaim: false });
    expect(errorOf(await newest.post(path, { confirmReplace: true }))).toEqual([409, "ALREADY_MEMBER"]);
    expect(await groupIds(newest)).toEqual(before);
    expect((await today(game)).members).toHaveLength(4);
    ok(await (await Browser.signedIn()).post(path));
  });

  it("refuses a friend from outside who hosts their own group, and takes nothing from them", async () => {
    await setNow(ist("2042-03-24T10:00:00"));
    const game = await groupOf(3);
    const friends = await groupOf(3);
    const path = await seatPath(game, game.players[2]!.playerId);

    expect(errorOf(await friends.host.post(path, { confirmReplace: true }))).toEqual([409, "ALREADY_MEMBER"]);
    expect(await groupIds(friends.host)).toEqual([friends.groupId]);
    expect((await player(friends.host)).id).toBe(friends.host.playerId);
    expect((await today(game)).members).toHaveLength(3);
  });
});

describe("M1: a second seat that has only just started is folded into the first", () => {
  it("keeps the pending guess and earlier history, and clears only the replaced seat", async () => {
    await setNow(ist("2042-04-07T10:00:00"));
    const game = await groupOf(3);
    const arjun = game.players[1]!;
    // Arjun is on the spot; this round reveals at once, before Arjun loses the seat.
    await answer(game, 1, "Arjun's own words");
    for (const other of (await round(game)).others) ok(await guess(game, other, 1));
    const again = await join(game, { browser: await Browser.signedIn() });

    // Riya's round: the second seat has guessed, and it is not finished.
    await setNow(ist("2042-04-08T09:00:00"));
    await answer(game, 2);
    ok(await guess(game, again, 3));

    const before = await today(game);
    ok(await again.post(await seatPath(game, arjun.playerId), { confirmReplace: true }));
    const after = ok(await again.get<TodayView>(`/api/groups/${game.groupId}/today`));

    expect(after.me.name).toBe("Arjun");
    expect(after.members.map((m) => m.name)).toEqual(["Priya", "Arjun", "Riya"]);
    expect(after.current).toMatchObject({ roundId: before.current!.roundId, myGuess: 3 });
    expect(after.group.streak).toBe(before.group.streak);
    const story = ok(await again.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(story.items.find((i) => i.day === "2042-04-07")).toMatchObject({ mine: true, text: "Arjun's own words" });
    expect(await deleted(arjun.playerId)).toBe(0);
    expect(await deleted(again.playerId)).toBe(1);
    expect((await arjun.get(`/api/groups/${game.groupId}/today`)).status).toBeGreaterThanOrEqual(401);
  });

  it("hands an open turn of the second seat to the seat instead of skipping it", async () => {
    await setNow(ist("2042-04-10T10:00:00"));
    const game = await groupOf(3);
    const riya = game.players[2]!;
    const again = await join(game, { browser: await Browser.signedIn() });
    const { current } = await round(game);
    await sql`update rounds set spotlight_id = ${again.playerId} where id = ${current.roundId}`;

    ok(await again.post(await seatPath(game, riya.playerId), { confirmReplace: true }));

    const view = await today(game, again);
    expect(view.current).toMatchObject({ roundId: current.roundId, spotlight: { id: view.me.id, name: "Riya" } });
    expect(await sql`select 1 from rounds where group_id = ${game.groupId} and outcome = 'skipped'`).toHaveLength(0);
  });
});

describe("O14 and S7: once, within 24 hours, and only while its maker hosts", () => {
  it("refuses a second use, a replaced link, an expired one and one for someone who left", async () => {
    await setNow(ist("2042-04-14T10:00:00"));
    const game = await groupOf(4);
    const [, a, b] = game.players;
    const replaced = await seatPath(game, a!.playerId);
    const current = await seatPath(game, a!.playerId);
    const gone = await seatPath(game, b!.playerId);
    const phone = await Browser.signedIn();
    expect(errorOf(await phone.post(replaced))).toEqual([410, "SEAT_LINK_INVALID"]);
    ok(await game.host.del(`/api/groups/${game.groupId}/members/${b!.playerId}`));
    expect(errorOf(await phone.post(gone))).toEqual([410, "SEAT_LINK_INVALID"]);
    expect(errorOf(await new Browser().post(current))).toEqual([401, "UNAUTHENTICATED"]);
    await advance(24 * HOUR + 1000);
    expect(errorOf(await phone.post(current))).toEqual([410, "SEAT_LINK_INVALID"]);
    expect(errorOf(await phone.get(current))).toEqual([410, "SEAT_LINK_INVALID"]);

    const fresh = await seatPath(game, a!.playerId);
    ok(await phone.post(fresh));
    expect((await today(game, phone)).me.id).toBe(a!.playerId);
    expect((await a!.get(`/api/groups/${game.groupId}/today`)).status).toBe(401);
    expect(errorOf(await (await Browser.signedIn()).post(fresh))).toEqual([410, "SEAT_LINK_INVALID"]);
  });

  it("dies when the host who made it leaves", async () => {
    await setNow(ist("2042-04-21T10:00:00"));
    const game = await groupOf(4);
    const path = await seatPath(game, game.players[2]!.playerId);
    ok(await game.host.post(`/api/groups/${game.groupId}/leave`));
    expect(errorOf(await (await Browser.signedIn()).post(path))).toEqual([410, "SEAT_LINK_INVALID"]);
  });
});
