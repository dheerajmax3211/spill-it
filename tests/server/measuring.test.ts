// M1: every event is recorded. M2: funnel.sql answers each signal, proven on seeded data.
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import type { TeaserReveal } from "@/contract/api";
import { ROOT } from "./config";
import {
  Browser, answer, createGroup, guess, ist, join, ok, resetClock, round, setNow, sql, today,
} from "./helpers";

afterAll(resetClock);

const EVENTS = [
  "group_created", "link_opened", "teaser_guessed", "member_joined", "answer_saved", "guess_saved", "round_revealed",
  "round_skipped", "question_posted", "reveal_posted", "poke_tapped", "birthday_saved", "reminder_added", "gift_requested",
];

describe("M1: events", () => {
  it("records every event in ARCHITECTURE §14", async () => {
    await setNow(ist("2038-01-04T10:00:00"));
    const visitorId = `funnel-${Date.now()}`;
    const game = await createGroup();
    const visitor = await Browser.signedIn();
    ok(await visitor.post("/api/events", { name: "link_opened", token: game.token, visitorId }));
    const reveal = ok(await visitor.post<TeaserReveal>(`/api/g/${game.token}/teaser-guess`, { choice: 0 }));
    await join(game, { browser: visitor, receipt: reveal.receipt });
    await join(game);

    await answer(game, 1);
    const { current, spotlight, others } = await round(game);
    ok(await spotlight.post(`/api/rounds/${current.roundId}/posted`, { kind: "question" }));
    ok(await others[0]!.post("/api/events", { name: "poke_tapped", groupId: game.groupId, visitorId }));
    for (const other of others) ok(await guess(game, other, 1));
    ok(await others[0]!.post(`/api/rounds/${current.roundId}/posted`, { kind: "reveal" }));
    // The next one is never answered.
    await setNow(ist("2038-01-05T21:00:01"));
    await today(game);

    ok(await others[0]!.patch("/api/me", { birthDay: 12, birthMonth: 1 }));
    const asker = others[1]!;
    expect((await asker.get(`/api/groups/${game.groupId}/birthdays/${others[0]!.playerId}/reminder.ics`)).status).toBe(200);
    ok(await asker.post(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: others[0]!.playerId }));

    const names = await sql<{ name: string }[]>`
      select distinct name from events
      where group_id = ${game.groupId} or player_id in ${sql(game.players.map((p) => p.playerId))}`;
    expect(names.map((n) => n.name).sort()).toEqual([...EVENTS].sort());

    // The visitor id kept in the browser ties the open, the guess and the join together.
    const trail = await sql`select name from events where props->>'visitorId' = ${visitorId} order by id`;
    expect(trail.map((t) => t.name)).toEqual(["link_opened", "teaser_guessed", "member_joined", "poke_tapped"]);
  });

  it("counts a link open only when the browser reports it, so preview bots are not counted", async () => {
    const game = await createGroup();
    const bot = new Browser();
    ok(await bot.get(`/api/g/${game.token}`));
    expect((await bot.get(`/api/og/${game.token}`)).status).toBe(200);
    expect(await sql`select 1 from events where group_id = ${game.groupId} and name = 'link_opened'`).toHaveLength(0);
  });
});

describe("M2: funnel.sql", () => {
  const funnel = readFileSync(`${ROOT}supabase/queries/funnel.sql`, "utf8");
  const ROLLBACK = new Error("rollback");

  it("answers each signal in DESIGN §1", async () => {
    let rows: Record<string, string>[] = [];
    // A private copy of the tables, so the numbers are exactly the seeded ones. Rolled back afterwards.
    await sql
      .begin(async (tx) => {
        await tx.unsafe("create schema funnel_test");
        for (const table of ["groups", "rounds", "guesses", "events", "gift_requests"]) {
          await tx.unsafe(`create table funnel_test.${table} (like public.${table} including all)`);
        }
        await tx.unsafe("set local search_path = funnel_test");
        const start = Date.parse("2026-01-01T06:00:00Z");
        const at = (day: number, minutes = 0) => new Date(start + day * 86_400_000 + minutes * 60_000);

        // Twelve groups. Of the first ten, three play on 4 of days 8–14; one plays on only 3;
        // one gets only one guess a day. Groups 11 and 12 play daily but are not among the first ten.
        const playing: Record<number, { days: number[]; guesses: number }> = {
          0: { days: [7, 8, 9, 10], guesses: 2 },
          1: { days: [7, 9, 11, 13], guesses: 3 },
          2: { days: [8, 9, 10, 11, 12, 13], guesses: 2 },
          3: { days: [7, 8, 9], guesses: 2 },
          4: { days: [7, 8, 9, 10, 11], guesses: 1 },
          5: { days: [1, 2, 3, 4, 5, 6], guesses: 3 },
          10: { days: [7, 8, 9, 10], guesses: 2 },
          11: { days: [7, 8, 9, 10], guesses: 2 },
        };
        const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
        for (let g = 0; g < 12; g++) {
          await tx`
            insert into groups (id, name, host_id, timezone, invite_token, created_at)
            values (${uuid(g)}, 'g', ${uuid(900)}, 'Asia/Kolkata', ${`t${g}`}, ${at(0, g)})`;
          await tx`insert into events (name, group_id, created_at) values ('group_created', ${uuid(g)}, ${at(0, g)})`;
          for (const day of playing[g]?.days ?? []) {
            const roundId = uuid(1000 + g * 100 + day);
            await tx`
              insert into rounds (id, group_id, kind, day, question_id, spotlight_id, opens_at, reveals_at, finished_at, outcome)
              values (${roundId}, ${uuid(g)}, 'daily', ${at(day).toISOString().slice(0, 10)}, ${uuid(901)}, ${uuid(900)},
                      ${at(day)}, ${at(day, 600)}, ${at(day, 600)}, 'revealed')`;
            for (let p = 0; p < playing[g]!.guesses; p++) {
              await tx`insert into guesses (round_id, player_id, choice, created_at) values (${roundId}, ${uuid(p)}, 0, ${at(day, p)})`;
            }
          }
        }

        const event = (name: string, visitor: string, member = false) =>
          tx`insert into events (name, group_id, props, created_at) values (${name}, ${uuid(0)}, ${tx.json({ visitorId: visitor, member })}, ${at(1)})`;
        // Ten visitors open (one twice), 7 guess, 3 of those join. A member's open does not count.
        for (let v = 0; v < 10; v++) await event("link_opened", `visitor-${v}`);
        await event("link_opened", "visitor-0");
        await event("link_opened", "a-member", true);
        for (let v = 0; v < 7; v++) await event("teaser_guessed", `visitor-${v}`);
        for (let v = 0; v < 3; v++) await event("member_joined", `visitor-${v}`);

        for (const group of [0, 0, 2]) {
          await tx`insert into gift_requests (group_id, requester_id, for_player_id, created_at) values (${uuid(group)}, ${uuid(1)}, ${uuid(2)}, ${at(3)})`;
        }
        rows = await tx.unsafe(funnel);
        throw ROLLBACK;
      })
      .catch((error) => {
        if (error !== ROLLBACK) throw error;
      });

    expect(rows.map((r) => [r.signal, r.value, r.detail])).toEqual([
      ["First 10 groups still playing on day 14", "3", "10 of 10 groups have reached day 14"],
      ["Link opened → guess made", "70%", "7 of 10 visitors"],
      ["Guesser → joins the group", "43%", "3 of 7 guessers"],
      ["Groups that asked for a gift", "2", "3 requests; payment happens by UPI outside the app"],
    ]);
  });
});
