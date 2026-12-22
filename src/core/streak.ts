import { addDays, type Day } from "./time";

/** The larger of 2 and 60% of expected players, rounded up. */
export function playersNeeded(expected: number): number {
  // Whole numbers throughout, so that 60% of 5 is exactly 3.
  return Math.max(2, Math.ceil((expected * 3) / 5));
}

/** The streak once a round finishes. */
export function streakAfter(input: {
  previousStreak: number;
  previousDay: Day | null;
  day: Day;
  played: number;
  expected: number;
}): number {
  const { previousStreak, previousDay, day, played, expected } = input;
  if (played < playersNeeded(expected)) return 0;
  return previousDay !== null && addDays(previousDay, 1) === day ? previousStreak + 1 : 1;
}

/** Missed days are never filled in: a new round that is not the next day drops the streak. */
export function streakOnNewRound(streak: number, previousDay: Day | null, day: Day): number {
  return previousDay === null || addDays(previousDay, 1) === day ? streak : 0;
}
