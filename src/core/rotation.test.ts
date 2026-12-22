import { describe, expect, it } from "vitest";
import { nextSpotlight } from "./rotation";

const m = (playerId: string, joined: number, lastTurn: number | null) => ({
  playerId,
  joinedAt: new Date(2026, 0, joined),
  lastTurnAt: lastTurn === null ? null : new Date(2026, 1, lastTurn),
});

describe("nextSpotlight", () => {
  it.each([
    ["the first daily spotlight is the second member", [m("host", 1, 1), m("b", 2, null), m("c", 3, null)], "b"],
    ["never had a turn goes before the oldest turn", [m("a", 1, 1), m("b", 2, 2), m("late", 9, null)], "late"],
    ["never had a turn: joining order", [m("z", 3, null), m("y", 2, null), m("a", 1, 1)], "y"],
    ["otherwise the oldest last turn", [m("a", 1, 7), m("b", 2, 3), m("c", 3, 5)], "b"],
    ["same last turn: joining order", [m("b", 2, 3), m("a", 1, 3)], "a"],
    ["same everything: stable by id", [m("b", 1, null), m("a", 1, null)], "a"],
  ])("%s", (_name, members, expected) => {
    expect(nextSpotlight(members)).toBe(expected);
  });

  it("has nobody to pick from an empty group", () => {
    expect(nextSpotlight([])).toBeNull();
  });
});
