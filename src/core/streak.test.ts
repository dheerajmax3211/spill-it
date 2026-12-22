import { describe, expect, it } from "vitest";
import { playersNeeded, streakAfter, streakOnNewRound } from "./streak";

describe("playersNeeded: the larger of 2 and 60% of expected, rounded up", () => {
  it.each([
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 2],
    [4, 3],
    [5, 3],
    [6, 4],
    [10, 6],
    [15, 9],
    [20, 12],
  ])("%i expected need %i", (expected, needed) => {
    expect(playersNeeded(expected)).toBe(needed);
  });
});

describe("streakAfter", () => {
  it.each([
    ["grows on consecutive days", 4, "2026-03-09", "2026-03-10", 3, 4, 5],
    ["starts at 1 with no previous round", 0, null, "2026-03-10", 3, 3, 1],
    ["starts again at 1 after a gap", 4, "2026-03-07", "2026-03-10", 3, 3, 1],
    ["drops to 0 when too few played", 4, "2026-03-09", "2026-03-10", 2, 4, 0],
    ["2 of 3 is enough", 1, "2026-03-09", "2026-03-10", 2, 3, 2],
    ["1 is never enough", 1, "2026-03-09", "2026-03-10", 1, 1, 0],
  ])("%s", (_name, previousStreak, previousDay, day, played, expected, result) => {
    expect(streakAfter({ previousStreak, previousDay, day, played, expected })).toBe(result);
  });
});

describe("streakOnNewRound: missed days zero the streak", () => {
  it.each([
    ["the next day keeps it", "2026-03-09", "2026-03-10", 5],
    ["a skipped day drops it", "2026-03-09", "2026-03-11", 0],
    ["a long gap drops it", "2026-03-01", "2026-03-11", 0],
    ["the first round keeps it", null, "2026-03-11", 5],
  ])("%s", (_name, previousDay, day, result) => {
    expect(streakOnNewRound(5, previousDay, day)).toBe(result);
  });
});
