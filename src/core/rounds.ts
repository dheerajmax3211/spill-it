import { addDays, localDate, zonedTime, type Day } from "./time";

export const GUESSING_OPENS_HOUR = 8;
const NOTICE_MS = 2 * 3_600_000;

/**
 * The day a new daily round is due to reveal: the day after the previous round
 * (or today for the first one), moved forward until at least 2 hours remain.
 */
export function roundDay(input: { now: Date; timezone: string; revealHour: number; previousDay: Day | null }): Day {
  const { now, timezone, revealHour, previousDay } = input;
  const today = localDate(now, timezone);
  let day = previousDay === null ? today : addDays(previousDay, 1);
  if (day < today) day = today;
  while (zonedTime(day, revealHour, timezone).getTime() - now.getTime() < NOTICE_MS) day = addDays(day, 1);
  return day;
}

/** The first round opens at once; later ones at 08:00 on their day, or at once if that has passed. */
export function roundTimes(input: {
  day: Day;
  first: boolean;
  now: Date;
  timezone: string;
  revealHour: number;
}): { opensAt: Date; revealsAt: Date } {
  const { day, first, now, timezone, revealHour } = input;
  const morning = zonedTime(day, GUESSING_OPENS_HOUR, timezone);
  return {
    opensAt: first || morning < now ? now : morning,
    revealsAt: zonedTime(day, revealHour, timezone),
  };
}
