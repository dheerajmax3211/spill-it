import { addDays, daysBetween, toDay, type Day } from "./time";

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const BIRTHDAY_WINDOW_DAYS = 14;
const REMINDER_DAYS_BEFORE = 7;

export function isValidBirthday(day: number, month: number): boolean {
  return Number.isInteger(day) && Number.isInteger(month) && day >= 1 && day <= (DAYS_IN_MONTH[month - 1] ?? 0);
}

function inYear(year: number, day: number, month: number): Day {
  const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  return toDay(Date.UTC(year, month - 1, month === 2 && day === 29 && !leap ? 28 : day));
}

/** The next date the birthday is kept, today included. */
export function nextBirthday(today: Day, day: number, month: number): Day {
  const year = Number(today.slice(0, 4));
  const thisYear = inYear(year, day, month);
  return thisYear >= today ? thisYear : inYear(year + 1, day, month);
}

export function daysUntilBirthday(today: Day, day: number, month: number): number {
  return daysBetween(today, nextBirthday(today, day, month));
}

/** The banner shows during the 14 days before a birthday, and on the day itself. */
export function inBirthdayWindow(daysAway: number): boolean {
  return daysAway >= 0 && daysAway <= BIRTHDAY_WINDOW_DAYS;
}

/** A gift can be asked for only before the day. */
export function inGiftWindow(daysAway: number): boolean {
  return daysAway >= 1 && daysAway <= BIRTHDAY_WINDOW_DAYS;
}

export function reminderDate(today: Day, day: number, month: number): Day {
  const early = addDays(nextBirthday(today, day, month), -REMINDER_DAYS_BEFORE);
  return early < today ? today : early;
}
