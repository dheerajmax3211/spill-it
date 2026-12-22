// R14, R17, R19–R21, O10, O11, O14, X10, X11 and W3.
import { afterAll, describe, expect, it } from "vitest";
import type { GroupList, LinkInfo, SeatLinkResult, Story, TodayView } from "@/contract/api";
import { BASE } from "./config";
import {
  Browser, HOUR, advance, answer, createGroup, errorOf, groupOf, guess, ist, join, ok, profile, resetClock, round,
  setNow, sql, today, uploadAudio,
} from "./helpers";
import { tone } from "./tone";

afterAll(resetClock);

const seatPath = (url: string) => `/api/seat/${url.split("/seat/")[1]}`;

describe("R14 and R17: a spotlight who goes, and a group below three", () => {
  it("skips an open round at once, and starts again at three", async () => {
    await setNow(ist("2036-01-07T10:00:00"));
    const game = await groupOf(3);
    const { current, spotlight } = await round(game);
    ok(await spotlight.post(`/api/groups/${game.groupId}/leave`));

    const view = await today(game);
    expect(view.last).toMatchObject({ roundId: current.roundId, outcome: "skipped" });
    expect(view.current).toBeNull();
    expect(view.members).toHaveLength(2);

    await setNow(ist("2036-01-08T10:00:00"));
    await join(game);
    const next = (await today(game)).current!;
    expect(next).toMatchObject({ day: "2036-01-08", isOpen: true });
  });

  it("skips a round that has not opened yet, and gives the next one the following day", async () => {
    await setNow(ist("2036-01-14T10:00:00"));
    const game = await groupOf(4);
    await answer(game, 0);
    const first = await round(game);
    for (const other of first.others.slice(0, 2)) ok(await guess(game, other, 0));
    const tomorrow = (await today(game)).current!;
    expect(tomorrow).toMatchObject({ day: "2036-01-15", isOpen: false });
    // The spotlight had already recorded an answer, which nobody must get to see.
    await answer(game, 2, "Recorded early, then removed");

    ok(await game.host.del(`/api/groups/${game.groupId}/members/${tomorrow.spotlight.id}`));
    const view = await today(game);
    expect(view.last).toMatchObject({ roundId: tomorrow.roundId, day: "2036-01-15", outcome: "skipped", answer: null, text: null, audio: null });
    expect(view.current).toMatchObject({ day: "2036-01-16", isOpen: false });
    expect(view.current!.spotlight.id).not.toBe(tomorrow.spotlight.id);
    expect(view.group.streak).toBe(0); // nobody could play it (DESIGN §4: fewer than needed)

    await setNow(ist("2036-01-16T09:00:00"));
    expect((await today(game)).current).toMatchObject({ roundId: view.current!.roundId, day: "2036-01-16", isOpen: true });
    const days = await sql`select day, outcome from rounds where group_id = ${game.groupId} and kind = 'daily' order by day`;
    expect(days.map((r) => [r.day, r.outcome])).toEqual([["2036-01-14", "revealed"], ["2036-01-15", "skipped"], ["2036-01-16", null]]);
  });

  it("keeps the day of an open first round that is skipped before it", async () => {
    await setNow(ist("2036-01-21T20:00:00")); // under 2 hours left, so the first round is tomorrow's
    const game = await groupOf(3);
    const { current, spotlight } = await round(game);
    expect(current).toMatchObject({ day: "2036-01-22", isOpen: true });
    ok(await spotlight.post(`/api/groups/${game.groupId}/leave`));
    expect((await today(game)).last).toMatchObject({ roundId: current.roundId, day: "2036-01-22", outcome: "skipped" });
  });
});

describe("R19 and R20: the host", () => {
  it("renames, and a new reveal hour applies from the next round", async () => {
    await setNow(ist("2036-02-04T10:00:00"));
    const game = await groupOf(3);
    expect((await today(game)).group.revealHour).toBe(21);
    ok(await game.host.patch(`/api/groups/${game.groupId}`, { name: "Flat 4B", revealHour: 18 }));
    let view = await today(game);
    expect(view.group).toMatchObject({ name: "Flat 4B", revealHour: 18 });
    expect(view.current!.revealsAt).toBe(new Date(ist("2036-02-04T21:00:00")).toISOString());
    await setNow(ist("2036-02-04T21:00:01"));
    view = await today(game);
    expect(view.current!.revealsAt).toBe(new Date(ist("2036-02-05T18:00:00")).toISOString());
    for (const bad of [{ revealHour: 17 }, { revealHour: 24 }, { name: "" }, { name: "x".repeat(33) }]) {
      expect(errorOf(await game.host.patch(`/api/groups/${game.groupId}`, bad))).toEqual([400, "VALIDATION"]);
    }
  });

  it("replaces the link (O11), and a removed member can read nothing but keeps their past answers (R21)", async () => {
    await setNow(ist("2036-02-10T10:00:00"));
    const game = await groupOf(4);
    const removed = (await round(game)).spotlight;
    await answer(game, 2, "my answer stays");
    for (const other of (await round(game)).others.slice(0, 2)) ok(await guess(game, other, 2));

    ok(await game.host.del(`/api/groups/${game.groupId}/members/${removed.playerId}`));
    for (const path of ["today", "story", "birthdays"]) {
      expect((await removed.get(`/api/groups/${game.groupId}/${path}`)).status).toBe(404);
    }
    expect(ok(await removed.get<GroupList>("/api/groups")).groups).toEqual([]);
    const story = ok(await game.host.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(story.items[0]).toMatchObject({ text: "my answer stays", spotlight: { name: removed.name } });

    const old = game.token;
    const { token } = ok(await game.host.post(`/api/groups/${game.groupId}/new-link`));
    expect(token).not.toBe(old);
    expect(Buffer.from(token, "base64url").length).toBeGreaterThanOrEqual(16);
    expect((await new Browser().get(`/api/g/${old}`)).status).toBe(404);
    expect((await removed.post(`/api/g/${old}/join`, profile(1))).status).toBe(404);
    expect((await new Browser().get(`/api/g/${token}`)).status).toBe(200);
  });

  it("passes to the earliest-joined member when the host leaves, and the old teaser is no longer played", async () => {
    await setNow(ist("2036-02-17T10:00:00"));
    const game = await groupOf(4);
    ok(await game.host.post(`/api/groups/${game.groupId}/leave`));
    const next = game.players[1]!;
    const view = await today(game, next);
    expect(view.group.isHost).toBe(true);
    expect(view.members.filter((m) => m.isHost).map((m) => m.id)).toEqual([next.playerId]);
    const info = ok(await new Browser().get<LinkInfo>(`/api/g/${game.token}`));
    expect(info.host.id).toBe(next.playerId);
    expect(info.teaser).toBeNull();
    expect((await new Browser().post(`/api/g/${game.token}/teaser-guess`, { choice: 0 })).status).toBe(404);
  });

  it("R22: someone in two groups sees both", async () => {
    await setNow(ist("2036-02-20T10:00:00"));
    const first = await groupOf(3);
    const second = await createGroup();
    const player = first.players[1]!;
    await join(second, { browser: player });
    const { groups } = ok(await player.get<GroupList>("/api/groups"));
    expect(groups.map((g) => g.id)).toEqual([first.groupId, second.groupId]);
    expect(groups[0]).toMatchObject({ memberCount: 3, isHost: false, youAreUp: true });
    expect(groups[0]!.spotlight!.id).toBe(player.playerId);
    expect(errorOf(await player.post(`/api/g/${second.token}/join`, profile(1)))).toEqual([409, "ALREADY_MEMBER"]);
  });
});

describe("O10: no teaser to play", () => {
  it("offers none when it was never made or has been deleted", async () => {
    await setNow(ist("2036-03-03T10:00:00"));
    const never = await createGroup({ answerTeaser: false });
    expect(ok(await new Browser().get<LinkInfo>(`/api/g/${never.token}`)).teaser).toBeNull();
    const pending = (await today(never)).teaserPending!;
    expect(pending.roundId).toBe(never.teaserId);

    const { mediaId, complete } = await uploadAudio(never.host, tone(2), "audio/webm");
    ok(complete);
    ok(await never.host.post(`/api/rounds/${never.teaserId}/answer`, { questionId: pending.question.id, choice: 0, mediaId }));
    expect((await today(never)).teaserPending).toBeNull();
    expect(ok(await new Browser().get<LinkInfo>(`/api/g/${never.token}`)).teaser).not.toBeNull();
    ok(await never.host.del(`/api/media/${mediaId}`));
    expect(ok(await new Browser().get<LinkInfo>(`/api/g/${never.token}`)).teaser).toBeNull();
    // Joining still works, without a receipt.
    const member = await join(never);
    expect(member.playerId).toBeTruthy();
  });
});

describe("O14: seat links", () => {
  it("moves the seat once, within 24 hours, and removes the duplicate", async () => {
    await setNow(ist("2036-04-07T10:00:00"));
    const game = await groupOf(3);
    const lost = game.players[1]!;
    const link = ok(await game.host.post<SeatLinkResult>(`/api/groups/${game.groupId}/members/${lost.playerId}/seat-link`));
    expect(link.url.startsWith(`${BASE}/seat/`)).toBe(true);
    const secret = link.url.split("/seat/")[1]!;
    expect(Buffer.from(secret, "base64url").length).toBeGreaterThanOrEqual(16);
    expect(JSON.stringify(await sql`select * from seat_links where group_id = ${game.groupId}`)).not.toContain(secret);

    // The person lost their browser, and joined again as a second player.
    const newPhone = await Browser.signedIn();
    const duplicate = ok(await newPhone.post(`/api/g/${game.token}/join`, { ...profile(3), name: "Arjun again" }));
    expect((await today(game)).members).toHaveLength(4);

    expect(ok(await newPhone.post(seatPath(link.url)))).toEqual({ groupId: game.groupId });
    const view = ok(await newPhone.get<TodayView>(`/api/groups/${game.groupId}/today`));
    expect(view.me.id).toBe(lost.playerId);
    expect(view.members).toHaveLength(3);
    expect(view.members.map((m) => m.id)).not.toContain(duplicate.player.id);
    // The old browser no longer has the seat.
    expect((await lost.get(`/api/groups/${game.groupId}/today`)).status).toBe(401);
    expect(errorOf(await (await Browser.signedIn()).post(seatPath(link.url)))).toEqual([410, "SEAT_LINK_INVALID"]);
  });

  it("never treats the host, or anyone who was there first, as the duplicate", async () => {
    await setNow(ist("2036-04-10T10:00:00"));
    const game = await groupOf(4);
    const [host, earlier, later] = game.players;
    const link = ok(await game.host.post<SeatLinkResult>(`/api/groups/${game.groupId}/members/${later!.playerId}/seat-link`));
    // The link is opened in the wrong browser: the host's own, or another long-standing member's.
    for (const wrong of [host!, earlier!]) {
      expect(errorOf(await wrong.post(seatPath(link.url)))).toEqual([409, "ALREADY_MEMBER"]);
      expect((await today(game, wrong)).me.id).toBe(wrong.playerId);
    }
    expect((await today(game)).members).toHaveLength(4);
    // The link was not used up by the mistake.
    ok(await (await Browser.signedIn()).post(seatPath(link.url)));
  });

  it("refuses an expired link, a replaced one and one for someone who left", async () => {
    await setNow(ist("2036-04-14T10:00:00"));
    const game = await groupOf(4);
    const path = (id: string) => `/api/groups/${game.groupId}/members/${id}/seat-link`;
    const [, a, b] = game.players;
    const replaced = ok(await game.host.post<SeatLinkResult>(path(a!.playerId)));
    const current = ok(await game.host.post<SeatLinkResult>(path(a!.playerId)));
    const gone = ok(await game.host.post<SeatLinkResult>(path(b!.playerId)));
    const phone = await Browser.signedIn();
    expect(errorOf(await phone.post(seatPath(replaced.url)))).toEqual([410, "SEAT_LINK_INVALID"]);
    ok(await game.host.del(`/api/groups/${game.groupId}/members/${b!.playerId}`));
    expect(errorOf(await phone.post(seatPath(gone.url)))).toEqual([410, "SEAT_LINK_INVALID"]);
    await advance(24 * HOUR + 1000);
    expect(errorOf(await phone.post(seatPath(current.url)))).toEqual([410, "SEAT_LINK_INVALID"]);
    expect((await a!.get(`/api/groups/${game.groupId}/today`)).status).toBe(200);
    expect(errorOf(await new Browser().post(seatPath(current.url)))).toEqual([401, "UNAUTHENTICATED"]);
  });
});

describe("X10: deleting an account", () => {
  it("needs DELETE typed, and removes name, birthday and recordings while keeping anonymous guesses", async () => {
    await setNow(ist("2036-05-05T10:00:00"));
    const game = await groupOf(4);
    const leaver = game.host;
    const guesser = (await round(game)).others.find((p) => p === leaver)!;
    const first = await round(game);
    ok(await guess(game, guesser, 1));
    ok(await leaver.patch("/api/me", { birthDay: 5, birthMonth: 9 }));
    const [teaser] = await sql`select id from rounds where group_id = ${game.groupId} and kind = 'teaser'`;
    const authId = await leaver.authUserId();
    const recording = await uploadAudio(leaver, tone(2), "audio/webm");
    ok(recording.complete);

    expect(errorOf(await leaver.del("/api/me", {}))).toEqual([400, "VALIDATION"]);
    expect(errorOf(await leaver.del("/api/me", { confirm: "delete" }))).toEqual([400, "VALIDATION"]);
    ok(await leaver.del("/api/me", { confirm: "DELETE" }));
    expect(leaver.cookieNames().filter((n) => n.startsWith("sb-"))).toEqual([]);

    const [player] = await sql`select * from players where id = ${leaver.playerId}`;
    expect(player).toMatchObject({ displayName: "Deleted player", birthDay: null, birthMonth: null });
    expect(player!.deletedAt).not.toBeNull();
    expect(await sql`select 1 from identities where player_id = ${leaver.playerId}`).toHaveLength(0);
    expect(await sql`select 1 from auth.users where id = ${authId}`).toHaveLength(0);
    expect(await sql`select 1 from media where owner_id = ${leaver.playerId} and deleted_at is null`).toHaveLength(0);
    expect(await sql`select 1 from storage.objects where name like ${`%${recording.mediaId}%`}`).toHaveLength(0);
    expect((await sql`select text from answers where round_id = ${teaser!.id}`)[0]!.text).toBeNull();
    expect(await sql`select 1 from guesses where player_id = ${leaver.playerId} and round_id = ${first.current.roundId}`).toHaveLength(1);

    const next = game.players[1]!;
    const view = await today(game, next);
    expect(view.group.isHost).toBe(true);
    expect(JSON.stringify(view.members)).not.toContain(leaver.playerId);
    const story = ok(await next.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(JSON.stringify(story)).not.toContain("Priya");
    expect(JSON.stringify(story)).not.toContain("Obviously the third one");
  });
});

describe("X11: reporting", () => {
  it("hides the clip for the reporter at once, marks it for the host, who can remove it for everyone", async () => {
    await setNow(ist("2036-06-02T10:00:00"));
    const game = await groupOf(3);
    const { current, spotlight, others } = await round(game);
    const { mediaId, complete } = await uploadAudio(spotlight, tone(2), "audio/webm");
    ok(complete);
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 0, mediaId }));
    for (const other of others) ok(await guess(game, other, 0));

    const reporter = others.find((p) => p !== game.host)!;
    expect(errorOf(await spotlight.post(`/api/rounds/${current.roundId}/report`))).toEqual([400, "VALIDATION"]);
    ok(await reporter.post(`/api/rounds/${current.roundId}/report`));
    ok(await reporter.post(`/api/rounds/${current.roundId}/report`));

    const mine = ok(await reporter.get<Story>(`/api/groups/${game.groupId}/story`)).items[0]!;
    expect(mine).toMatchObject({ hidden: true, audio: null, text: null, reported: false });
    expect((await today(game, reporter)).last).toMatchObject({ hidden: true, audio: null });
    const hosts = ok(await game.host.get<Story>(`/api/groups/${game.groupId}/story`)).items[0]!;
    expect(hosts).toMatchObject({ hidden: false, reported: true });
    expect(hosts.audio).not.toBeNull();
    const bystander = others.find((p) => p !== reporter)!;
    if (bystander !== game.host) {
      expect(ok(await bystander.get<Story>(`/api/groups/${game.groupId}/story`)).items[0]!.reported).toBe(false);
    }

    ok(await game.host.del(`/api/rounds/${current.roundId}/clip`));
    for (const who of game.players) {
      const item = ok(await who.get<Story>(`/api/groups/${game.groupId}/story`)).items[0]!;
      expect(item).toMatchObject({ removed: true, audio: null, text: null, reported: false });
    }
    expect(await sql`select 1 from storage.objects where name like ${`%${mediaId}%`}`).toHaveLength(0);
  });
});

describe("W3: posting", () => {
  it("records who posted the reveal first, and only the spotlight posts the question", async () => {
    await setNow(ist("2036-07-07T10:00:00"));
    const game = await groupOf(3);
    const { current, spotlight, others } = await round(game);
    const posted = `/api/rounds/${current.roundId}/posted`;
    expect(errorOf(await others[0]!.post(posted, { kind: "reveal" }))).toEqual([400, "VALIDATION"]);
    expect(errorOf(await others[0]!.post(posted, { kind: "question" }))).toEqual([403, "FORBIDDEN"]);
    await answer(game, 0);
    ok(await spotlight.post(posted, { kind: "question" }));
    for (const other of others) ok(await guess(game, other, 0));
    expect((await today(game)).last!.postedBy).toBeNull();
    ok(await others[1]!.post(posted, { kind: "reveal" }));
    ok(await others[0]!.post(posted, { kind: "reveal" }));
    expect((await today(game)).last!.postedBy!.id).toBe(others[1]!.playerId);
  });
});

describe("R7: no question twice in 180 days", () => {
  it("picks the only one the group has not been asked, even by swapping", async () => {
    await setNow(ist("2036-08-04T10:00:00"));
    const game = await createGroup();
    const free = (await sql<{ id: string }[]>`
      select id from questions where active and id not in (select question_id from rounds where group_id = ${game.groupId})
      limit 1`)[0]!.id;
    // Past rounds, one per earlier day, that have used every other question.
    await sql`
      insert into rounds (group_id, kind, day, question_id, spotlight_id, opens_at, reveals_at, finished_at, outcome, created_at)
      select ${game.groupId}, 'daily', date '2036-01-01' + (row_number() over ())::int, q.id, ${game.host.playerId},
             ${new Date(ist("2036-03-01T10:00:00"))}, ${new Date(ist("2036-03-01T21:00:00"))},
             ${new Date(ist("2036-03-01T21:00:00"))}, 'skipped', ${new Date(ist("2036-03-01T10:00:00"))}
      from questions q
      where q.active and q.id <> ${free} and q.id not in (select question_id from rounds where group_id = ${game.groupId})`;
    await join(game);
    await join(game);
    expect((await today(game)).current!.question.id).toBe(free);
  });
});
