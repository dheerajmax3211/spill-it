// B1–B7, and B5 in particular: the birthday person learns nothing about their own.
import { afterAll, describe, expect, it } from "vitest";
import type { Birthdays, GiftRequestResult, TodayView } from "@/contract/api";
import {
  Browser, answer, errorOf, groupOf, guess, ist, ok, resetClock, round, setNow, sql, today,
} from "./helpers";

afterAll(resetClock);

describe("birthdays", () => {
  it("B1: takes a day and a month, both or neither, and refuses dates that do not exist", async () => {
    const game = await groupOf(1);
    for (const bad of [{ birthDay: 31, birthMonth: 4 }, { birthDay: 30, birthMonth: 2 }, { birthDay: 1 }, { birthMonth: 1 }, { birthDay: 1, birthMonth: 13 }, { birthDay: 0, birthMonth: 1 }]) {
      expect(errorOf(await game.host.patch("/api/me", bad)), JSON.stringify(bad)).toEqual([400, "VALIDATION"]);
    }
    expect(ok(await game.host.patch("/api/me", { birthDay: 29, birthMonth: 2 })).player).toMatchObject({ birthDay: 29, birthMonth: 2 });
    expect(ok(await game.host.patch("/api/me", { birthDay: null, birthMonth: null })).player).toMatchObject({ birthDay: null, birthMonth: null });
  });

  it("B2–B4, B6, B7: soonest first, reminder, banner and gift request for friends only", async () => {
    await setNow(ist("2037-02-20T10:00:00"));
    const game = await groupOf(4);
    const [me, leap, later, soon] = game.players;
    ok(await me!.patch("/api/me", { birthDay: 25, birthMonth: 2 }));
    ok(await leap!.patch("/api/me", { birthDay: 29, birthMonth: 2 })); // 28 February in 2037: 8 days
    ok(await later!.patch("/api/me", { birthDay: 1, birthMonth: 6 }));
    ok(await soon!.patch("/api/me", { birthDay: 22, birthMonth: 2 }));

    const list = ok(await me!.get<Birthdays>(`/api/groups/${game.groupId}/birthdays`));
    expect(list.items.map((i) => [i.player.id, i.daysAway, i.canGift])).toEqual([
      [soon!.playerId, 2, true],
      [leap!.playerId, 8, true],
      [later!.playerId, 101, false],
    ]);
    expect(list.mine).toEqual({ day: 25, month: 2 });
    expect((await today(game, me)).birthdayBanner).toEqual({ player: expect.objectContaining({ id: soon!.playerId }), daysAway: 2 });

    const reminder = async (id: string) => me!.get(`/api/groups/${game.groupId}/birthdays/${id}/reminder.ics`);
    const early = await reminder(leap!.playerId);
    expect(early.status).toBe(200);
    expect(early.headers.get("content-type")).toContain("text/calendar");
    expect(early.bytes.toString()).toContain("DTSTART;VALUE=DATE:20370221"); // 7 days before 28 February
    expect(early.bytes.toString()).toContain("28 February");
    expect((await reminder(soon!.playerId)).bytes.toString()).toContain("DTSTART;VALUE=DATE:20370220"); // passed: today
    // L1: it alerts at 09:00 on the day, whatever the phone's default for all-day events.
    expect(early.bytes.toString()).toMatch(/BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:[^\r]+\r\nTRIGGER:PT9H\r\nEND:VALARM\r\nEND:VEVENT/);

    const gift = ok(await me!.post<GiftRequestResult>(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: soon!.playerId }));
    const url = new URL(gift.whatsappUrl);
    expect(url.origin + url.pathname).toBe("https://wa.me/919000000000");
    expect(url.searchParams.get("text")).toContain(soon!.name);
    expect(await sql`select 1 from gift_requests where group_id = ${game.groupId}`).toHaveLength(1);
    expect(errorOf(await me!.post(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: later!.playerId }))).toEqual([400, "VALIDATION"]);
  });

  it("B5: nothing about their own birthday or gift reaches the birthday person, from any route", async () => {
    await setNow(ist("2037-03-02T10:00:00"));
    const game = await groupOf(3);
    const [asker, star, friend] = game.players;
    ok(await star!.patch("/api/me", { birthDay: 9, birthMonth: 3 }));
    ok(await asker!.post(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: star!.playerId }));
    // A full round, so that every screen has something on it.
    await answer(game, 0);
    for (const other of (await round(game)).others) ok(await guess(game, other, 0));
    const finished = (await today(game)).last!.roundId;

    expect((await today(game, friend)).birthdayBanner).not.toBeNull();
    const view = ok(await star!.get<TodayView>(`/api/groups/${game.groupId}/today`));
    expect(view.birthdayBanner).toBeNull();
    const list = ok(await star!.get<Birthdays>(`/api/groups/${game.groupId}/birthdays`));
    expect(list.items).toEqual([]);

    const responses = await Promise.all(
      [
        `/api/groups/${game.groupId}/today`,
        `/api/groups/${game.groupId}/story`,
        `/api/groups/${game.groupId}/birthdays`,
        "/api/groups",
        "/api/me/recordings",
        `/api/g/${game.token}`,
      ].map(async (path) => (await star!.get(path)).bytes.toString()),
    );
    for (const text of responses) {
      // Question wording comes from the bank, which has its own questions about gifts.
      const rest = JSON.stringify(JSON.parse(text, (key, value) => (key === "question" || key === "label" ? undefined : value)));
      expect(rest).not.toMatch(/gift|wa\.me|canGift":true|daysAway/i);
    }
    expect((await star!.get(`/api/groups/${game.groupId}/birthdays/${star!.playerId}/reminder.ics`)).status).toBe(404);
    expect((await star!.post(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: star!.playerId })).status).toBe(404);
    // Neither the shared card nor the preview is built from birthdays.
    expect((await star!.get(`/api/rounds/${finished}/card.png`)).status).toBe(200);
  });

  it("L2: marks the day itself with the banner, without the gift button", async () => {
    await setNow(ist("2037-05-04T10:00:00"));
    const game = await groupOf(3);
    const star = game.players[1]!;
    ok(await star.patch("/api/me", { birthDay: 4, birthMonth: 5 }));
    expect((await today(game)).birthdayBanner).toMatchObject({ daysAway: 0 });
    expect(ok(await game.host.get<Birthdays>(`/api/groups/${game.groupId}/birthdays`)).items[0]).toMatchObject({ daysAway: 0, canGift: false });
    expect((await game.host.post(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: star.playerId })).status).toBe(400);
    expect((await today(game, star)).birthdayBanner).toBeNull();
  });

  it("offers no gift or reminder for a stranger or someone without a birthday", async () => {
    await setNow(ist("2037-04-02T10:00:00"));
    const game = await groupOf(3);
    const other = await groupOf(1);
    ok(await other.host.patch("/api/me", { birthDay: 5, birthMonth: 4 }));
    for (const id of [other.host.playerId, game.players[1]!.playerId]) {
      expect((await game.host.get(`/api/groups/${game.groupId}/birthdays/${id}/reminder.ics`)).status).toBe(404);
      expect((await game.host.post(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: id })).status).toBe(404);
    }
    expect((await new Browser().get(`/api/groups/${game.groupId}/birthdays`)).status).toBe(401);
  });
});
