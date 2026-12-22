import { afterAll, describe, expect, it } from "vitest";
import type { LinkInfo, Story, TeaserReveal } from "@/contract/api";
import {
  Browser, HOUR, advance, answer, createGroup, errorOf, groupOf, guess, ist, join, ok, resetClock, round, setNow, today,
} from "./helpers";

afterAll(resetClock);

describe("from a new group to the story", () => {
  it("create, invite, guess without an account, join, three days of rounds", async () => {
    await setNow(ist("2031-03-10T10:00:00"));
    const game = await createGroup();

    // A visitor with no account sees the teaser and never its answer (O7, O8).
    const visitor = new Browser();
    const info = ok(await visitor.get<LinkInfo>(`/api/g/${game.token}`));
    expect(info).toMatchObject({ viewer: "visitor", memberCount: 1, full: false, host: { name: "Priya" } });
    expect(info.teaser!.question.them).toContain("Priya");
    expect(JSON.stringify(info)).not.toContain("Obviously the third one");
    expect(info.teaser).not.toHaveProperty("answer");

    const reveal = ok(await visitor.post<TeaserReveal>(`/api/g/${game.token}/teaser-guess`, { choice: 2 }));
    expect(reveal).toMatchObject({ correct: true, answer: 2, text: "Obviously the third one", audio: null });

    const arjun = await join(game, { browser: await Browser.signedIn(), receipt: reveal.receipt });
    expect((await today(game, arjun)).current).toBeNull();

    // The third member creates the first daily round, open at once (R2), second member first (R6).
    await join(game);
    const first = (await round(game)).current;
    expect(first).toMatchObject({ day: "2031-03-10", isOpen: true, spotlightAnswered: false, myGuess: null });
    expect(first.spotlight.name).toBe("Arjun");
    expect(first.revealsAt).toBe(new Date(ist("2031-03-10T21:00:00")).toISOString());

    // Day 1: everyone guesses and the spotlight answers: an early reveal (R11).
    const [priya, , riya] = game.players;
    expect(ok(await guess(game, priya!, 1))).toEqual({ revealed: false });
    expect(ok(await guess(game, riya!, 0))).toEqual({ revealed: false });
    expect((await today(game, priya)).current!.myGuess).toBe(1);
    await answer(game, 1, "Call home, every single time");

    let view = await today(game, priya);
    expect(view.last).toMatchObject({ day: "2031-03-10", outcome: "revealed", answer: 1, text: "Call home, every single time" });
    expect(view.last!.guesses.map((g) => [g.player.name, g.correct, g.total])).toEqual([["Priya", true, 1], ["Riya", false, 0]]);
    expect(view.group.streak).toBe(1);
    // The next round is for the following day and opens at 08:00 (R4).
    expect(view.current).toMatchObject({ day: "2031-03-11", isOpen: false, spotlight: { name: "Riya" } });
    expect(view.current!.opensAt).toBe(new Date(ist("2031-03-11T08:00:00")).toISOString());
    expect(view.last!.nextSpotlight!.name).toBe("Riya");
    expect(errorOf(await guess(game, priya!))).toEqual([409, "ROUND_CLOSED"]);

    // Day 2: opens at 08:00; the last guess reveals it.
    await setNow(ist("2031-03-11T09:00:00"));
    await answer(game, 3);
    ok(await guess(game, priya!, 3));
    ok(await guess(game, arjun, 3));
    view = await today(game, priya);
    expect(view.last!.day).toBe("2031-03-11");
    expect(view.group.streak).toBe(2);

    // Day 3: the spotlight never answers, the others guess: skipped, and the streak survives (R12, R16).
    await setNow(ist("2031-03-12T09:00:00"));
    const third = await round(game);
    expect(third.current.spotlight.name).toBe("Priya");
    ok(await guess(game, arjun, 0));
    ok(await guess(game, riya!, 0));
    await setNow(ist("2031-03-12T21:00:01"));
    view = await today(game, arjun);
    expect(view.last).toMatchObject({ day: "2031-03-12", outcome: "skipped", answer: null, text: null, audio: null });
    expect(view.last!.guesses.every((g) => !g.correct)).toBe(true);
    expect(view.group.streak).toBe(3);
    expect(view.current).toMatchObject({ day: "2031-03-13", spotlight: { name: "Arjun" } });

    const story = ok(await riya!.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(story.items.map((i) => [i.day, i.outcome, i.answer])).toEqual([
      ["2031-03-12", "skipped", null],
      ["2031-03-11", "revealed", 3],
      ["2031-03-10", "revealed", 1],
      ["2031-03-10", "revealed", 2], // the host's first answer
    ]);
    expect(story).toMatchObject({ nextCursor: null, totalClips: 0, since: "2031-03-10", isHost: false });
  });

  it("reveals at the reveal time when someone is missing", async () => {
    await setNow(ist("2031-04-01T10:00:00"));
    const game = await groupOf(3);
    await answer(game, 2);
    const { others } = await round(game);
    ok(await guess(game, others[0]!, 2));
    expect((await today(game)).last).toBeNull();
    await setNow(ist("2031-04-01T20:59:00"));
    expect((await today(game)).last).toBeNull();
    await advance(2 * 60_000);
    const view = await today(game);
    expect(view.last).toMatchObject({ day: "2031-04-01", outcome: "revealed", answer: 2 });
    expect(view.group.streak).toBe(1); // 2 of 3 played
    expect(view.current!.day).toBe("2031-04-02");
  });

  it("refuses a guess or an answer at the reveal time, before anything has settled (R13)", async () => {
    await setNow(ist("2031-04-05T10:00:00"));
    const game = await groupOf(3);
    const { current, spotlight, others } = await round(game);
    await setNow(ist("2031-04-05T21:00:00"));
    expect(errorOf(await others[0]!.post(`/api/rounds/${current.roundId}/guess`, { questionId: current.question.id, choice: 0 }))).toEqual([409, "ROUND_CLOSED"]);
    expect(errorOf(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 0, text: "late" }))).toEqual([409, "ROUND_CLOSED"]);
  });

  it("gives the first round tomorrow when less than 2 hours remain, and keeps the date it reveals on (R3, R5)", async () => {
    await setNow(ist("2031-05-01T19:30:00"));
    const game = await groupOf(3);
    const { current, others } = await round(game);
    expect(current).toMatchObject({ day: "2031-05-02", isOpen: true });

    ok(await guess(game, others[0]!, 0));
    ok(await guess(game, others[1]!, 0));
    await answer(game, 0);
    const view = await today(game);
    expect(view.last!.day).toBe("2031-05-01");
    expect(view.current!.day).toBe("2031-05-02");
    expect(view.group.streak).toBe(1);
  });

  it("swaps the question once, only before anyone guesses (R9)", async () => {
    await setNow(ist("2031-05-10T10:00:00"));
    const game = await groupOf(3);
    const before = await round(game);
    expect((await today(game, before.spotlight)).current!.canSwap).toBe(true);
    expect((await today(game, before.others[0]!)).current!.canSwap).toBe(false);
    expect(errorOf(await before.others[0]!.post(`/api/rounds/${before.current.roundId}/swap`))).toEqual([403, "FORBIDDEN"]);

    const swapped = ok(await before.spotlight.post(`/api/rounds/${before.current.roundId}/swap`));
    expect(swapped.question.id).not.toBe(before.current.question.id);
    expect(errorOf(await before.spotlight.post(`/api/rounds/${before.current.roundId}/swap`))).toEqual([409, "SWAP_UNAVAILABLE"]);

    // A guess made against the old question is refused.
    const stale = await before.others[0]!.post(`/api/rounds/${before.current.roundId}/guess`, { questionId: before.current.question.id, choice: 0 });
    expect(errorOf(stale)).toEqual([409, "QUESTION_CHANGED"]);
    expect(errorOf(await before.spotlight.post(`/api/rounds/${before.current.roundId}/answer`, { questionId: before.current.question.id, choice: 0, text: "x" }))).toEqual([409, "QUESTION_CHANGED"]);

    const other = await groupOf(3);
    const second = await round(other);
    ok(await guess(other, second.others[0]!, 0));
    expect((await today(other, second.spotlight)).current!.canSwap).toBe(false);
    expect(errorOf(await second.spotlight.post(`/api/rounds/${second.current.roundId}/swap`))).toEqual([409, "SWAP_UNAVAILABLE"]);
  });

  it("takes one final guess each and one final answer (R8, R10)", async () => {
    await setNow(ist("2031-05-20T10:00:00"));
    const game = await groupOf(4);
    const { current, spotlight, others } = await round(game);
    const path = `/api/rounds/${current.roundId}`;
    const about = { questionId: current.question.id };

    expect(errorOf(await spotlight.post(`${path}/guess`, { ...about, choice: 0 }))).toEqual([403, "FORBIDDEN"]);
    expect(errorOf(await others[0]!.post(`${path}/answer`, { ...about, choice: 0, text: "x" }))).toEqual([403, "FORBIDDEN"]);
    ok(await others[0]!.post(`${path}/guess`, { ...about, choice: 0 }));
    expect(errorOf(await others[0]!.post(`${path}/guess`, { ...about, choice: 1 }))).toEqual([409, "ALREADY_GUESSED"]);

    for (const bad of [{ choice: 0 }, { choice: 0, text: "   " }, { choice: 0, text: "x".repeat(201) }, { choice: 4, text: "x" }, { choice: 0, text: "x", mediaId: current.roundId }]) {
      expect(errorOf(await spotlight.post(`${path}/answer`, { ...about, ...bad }))).toEqual([400, "VALIDATION"]);
    }
    ok(await spotlight.post(`${path}/answer`, { ...about, choice: 0, text: "x".repeat(200) }));
    expect(errorOf(await spotlight.post(`${path}/answer`, { ...about, choice: 1, text: "changed my mind" }))).toEqual([409, "ALREADY_ANSWERED"]);
  });

  it("lets someone who joins mid-round guess, without waiting for them next time", async () => {
    await setNow(ist("2031-06-01T10:00:00"));
    const game = await groupOf(3);
    await advance(HOUR);
    const late = await join(game);
    const view = await today(game, late);
    // Not waited for: they were not in the group when guessing opened.
    expect(view.current!.waitingOnIds).not.toContain(late.playerId);
    ok(await guess(game, late, 0));
  });
});
