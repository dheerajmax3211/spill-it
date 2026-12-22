// R18: settle is safe to repeat and safe to race.
import { afterAll, describe, expect, it } from "vitest";
import type { Story } from "@/contract/api";
import {
  Browser, answer, groupOf, ist, join, ok, profile, resetClock, round, setNow, sql, today,
} from "./helpers";

afterAll(resetClock);

const rounds = (groupId: string) => sql`
  select day, outcome, finished_at from rounds where group_id = ${groupId} and kind = 'daily' order by created_at, day`;
const eventsFor = async (groupId: string, name: string) =>
  (await sql`select 1 from events where group_id = ${groupId} and name = ${name}`).length;

describe("two final guesses arriving together", () => {
  it("reveal the round exactly once", async () => {
    await setNow(ist("2033-01-10T10:00:00"));
    // Several groups, to give a race more than one chance to show.
    for (let attempt = 0; attempt < 4; attempt++) {
      const game = await groupOf(3);
      await answer(game, 1);
      const { current, others } = await round(game);
      const replies = await Promise.all(
        others.map((p) => p.post(`/api/rounds/${current.roundId}/guess`, { questionId: current.question.id, choice: 1 })),
      );
      expect(replies.map((r) => r.status)).toEqual([200, 200]);
      expect(replies.filter((r) => r.body.revealed).length).toBeGreaterThanOrEqual(1);

      const all = await rounds(game.groupId);
      expect(all.map((r) => r.outcome)).toEqual(["revealed", null]);
      expect(await eventsFor(game.groupId, "round_revealed")).toBe(1);
      expect((await today(game)).group.streak).toBe(1);
    }
  });

  it("count one guess when the same person sends it many times", async () => {
    await setNow(ist("2033-01-11T10:00:00"));
    const game = await groupOf(3);
    const { current, others } = await round(game);
    const body = { questionId: current.question.id, choice: 0 };
    const replies = await Promise.all(Array.from({ length: 8 }, () => others[0]!.post(`/api/rounds/${current.roundId}/guess`, body)));
    expect(replies.filter((r) => r.status === 200)).toHaveLength(1);
    expect(replies.filter((r) => r.body?.error?.code === "ALREADY_GUESSED")).toHaveLength(7);
    expect(await sql`select 1 from guesses where round_id = ${current.roundId}`).toHaveLength(1);
  });

  it("start one first round when two join together", async () => {
    await setNow(ist("2033-01-12T10:00:00"));
    const game = await groupOf(1);
    await join(game);
    const late = await Promise.all([Browser.signedIn(), Browser.signedIn(), Browser.signedIn()]);
    const replies = await Promise.all(late.map((b, i) => b.post(`/api/g/${game.token}/join`, profile(i + 2))));
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await rounds(game.groupId)).toHaveLength(1);
  });

  it("never let more than 20 in", async () => {
    await setNow(ist("2033-01-13T10:00:00"));
    const game = await groupOf(19);
    const two = await Promise.all([Browser.signedIn(), Browser.signedIn()]);
    const replies = await Promise.all(two.map((b, i) => b.post(`/api/g/${game.token}/join`, profile(19 + i))));
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(replies.find((r) => r.status === 409)!.body.error.code).toBe("GROUP_FULL");
    expect(await sql`select 1 from memberships where group_id = ${game.groupId} and left_at is null`).toHaveLength(20);
    const info = ok(await new Browser().get(`/api/g/${game.token}`));
    expect(info).toMatchObject({ full: true, memberCount: 20 });
    // O3: no two members look alike.
    const looks = await sql`
      select colour, accessory from players p join memberships m on m.player_id = p.id where m.group_id = ${game.groupId}`;
    expect(looks.map((l) => `${l.colour}-${l.accessory}`)).not.toContain(`${info.suggestedLook.colour}-${info.suggestedLook.accessory}`);
  });
});

describe("after five idle days", () => {
  it("exactly one round finishes and one starts, however many times it is read", async () => {
    await setNow(ist("2033-02-01T10:00:00"));
    const game = await groupOf(3);
    await answer(game, 2);
    expect(await rounds(game.groupId)).toHaveLength(1);

    await setNow(ist("2033-02-06T12:00:00"));
    const readers = [...game.players, ...game.players, ...game.players];
    const views = await Promise.all(readers.map((p) => p.get(`/api/groups/${game.groupId}/today`)));
    expect(views.every((v) => v.status === 200)).toBe(true);

    const all = await rounds(game.groupId);
    expect(all.map((r) => [r.day, r.outcome])).toEqual([["2033-02-01", "revealed"], ["2033-02-06", null]]);
    // Finished at its reveal time, not when somebody happened to look.
    expect(all[0]!.finishedAt.toISOString()).toBe(new Date(ist("2033-02-01T21:00:00")).toISOString());
    expect(await eventsFor(game.groupId, "round_revealed")).toBe(1);

    const view = await today(game);
    expect(view.group.streak).toBe(0); // days were missed
    expect(view.current).toMatchObject({ day: "2033-02-06", isOpen: true });
    const story = ok(await game.host.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(story.items).toHaveLength(2); // the first answer and one round: nothing back-filled

    for (let i = 0; i < 3; i++) await today(game);
    expect(await rounds(game.groupId)).toHaveLength(2);
  });
});
