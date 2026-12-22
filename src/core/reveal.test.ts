import { describe, expect, it } from "vitest";
import { shouldRevealEarly } from "./reveal";

describe("shouldRevealEarly", () => {
  it.each([
    ["answered and everyone expected has guessed", true, ["a", "b"], ["a", "b"], true],
    ["a late joiner's guess is extra", true, ["a", "b"], ["a", "b", "late"], true],
    ["the spotlight has not answered", false, ["a", "b"], ["a", "b"], false],
    ["someone expected is missing", true, ["a", "b", "c"], ["a", "b"], false],
    ["someone expected is missing even with enough guesses", true, ["a", "b", "c"], ["a", "b", "late"], false],
    ["only one guess", true, ["a"], ["a"], false],
    ["nobody expected and one late guess", true, [], ["late"], false],
    ["nobody expected and two late guesses", true, [], ["late", "later"], true],
    ["no guesses", true, [], [], false],
  ])("%s", (_name, answered, expectedGuesserIds, guesserIds, result) => {
    expect(shouldRevealEarly({ answered, expectedGuesserIds, guesserIds })).toBe(result);
  });
});
