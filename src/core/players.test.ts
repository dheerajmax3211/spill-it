import { describe, expect, it } from "vitest";
import { expectedPlayers, type FinishedRound } from "./players";

const at = (day: number, hour = 0) => new Date(Date.UTC(2026, 2, day, hour));
const member = (playerId: string, joinedDay: number) => ({ playerId, joinedAt: at(joinedDay) });
/** A finished round created on `day`, which `played` took part in. */
const round = (day: number, ...played: string[]): FinishedRound => ({ createdAt: at(day, 1), playedIds: played });

const base = [member("spot", 1), member("a", 1), member("b", 1)];

describe("expectedPlayers", () => {
  it.each([
    ["everyone is active in a new group", base, [], ["a", "b", "spot"]],
    ["everyone is active with fewer than 3 finished rounds", base, [round(2), round(3)], ["a", "b", "spot"]],
    ["someone who played none of the last 3 is not expected", base, [round(2, "b"), round(3, "a"), round(4, "a"), round(5, "a")], ["a", "spot"]],
    ["playing 1 of the last 3 is enough", base, [round(3, "b"), round(4, "a"), round(5, "a")], ["a", "b", "spot"]],
    ["someone who joined within the last 3 rounds is expected", [...base, member("new", 4)], [round(3, "a", "b"), round(4, "a"), round(5, "a")], ["a", "b", "new", "spot"]],
    ["someone who joined before them and never played is not", [...base, member("quiet", 2)], [round(3, "a", "b"), round(4, "a"), round(5, "a")], ["a", "b", "spot"]],
    ["the spotlight is expected even if inactive", base, [round(3, "a", "b"), round(4, "a", "b"), round(5, "a", "b")], ["a", "b", "spot"]],
  ])("%s", (_name, members, finished, expected) => {
    expect(expectedPlayers({ members, spotlightId: "spot", opensAt: at(10, 8), finished }).sort()).toEqual(expected);
  });

  it("leaves out someone who joined after guessing opened, but not at the same moment", () => {
    const members = [...base, { playerId: "same", joinedAt: at(10, 8) }, { playerId: "after", joinedAt: at(10, 9) }];
    expect(expectedPlayers({ members, spotlightId: "spot", opensAt: at(10, 8), finished: [] }).sort()).toEqual([
      "a",
      "b",
      "same",
      "spot",
    ]);
  });

  it("takes the three most recent rounds whatever order they are given in", () => {
    const finished = [round(5, "a"), round(2, "b"), round(4, "a"), round(3, "a")];
    expect(expectedPlayers({ members: base, spotlightId: "spot", opensAt: at(10), finished }).sort()).toEqual(["a", "spot"]);
  });
});
