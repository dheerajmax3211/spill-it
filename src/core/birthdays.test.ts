import { describe, expect, it } from "vitest";
import { daysUntilBirthday, inBirthdayWindow, inGiftWindow, isValidBirthday, nextBirthday, reminderDate } from "./birthdays";

describe("isValidBirthday", () => {
  it.each([
    [1, 1, true],
    [29, 2, true],
    [30, 2, false],
    [31, 4, false],
    [31, 12, true],
    [0, 5, false],
    [5, 0, false],
    [5, 13, false],
    [1.5, 3, false],
  ])("day %s month %s is %s", (day, month, valid) => {
    expect(isValidBirthday(day, month)).toBe(valid);
  });
});

describe("nextBirthday and daysUntilBirthday", () => {
  it.each([
    ["2026-03-10", 10, 3, "2026-03-10", 0],
    ["2026-03-10", 11, 3, "2026-03-11", 1],
    ["2026-03-10", 9, 3, "2027-03-09", 364],
    ["2026-12-30", 2, 1, "2027-01-02", 3],
    // 29 February is kept on 28 February in other years.
    ["2026-02-20", 29, 2, "2026-02-28", 8],
    ["2028-02-20", 29, 2, "2028-02-29", 9],
    ["2026-03-01", 29, 2, "2027-02-28", 364],
    ["2027-03-01", 29, 2, "2028-02-29", 365],
  ])("from %s, %i/%i is %s", (today, day, month, date, days) => {
    expect(nextBirthday(today, day, month)).toBe(date);
    expect(daysUntilBirthday(today, day, month)).toBe(days);
  });
});

describe("inBirthdayWindow: the 14 days before, and the day itself", () => {
  it.each([
    [0, true],
    [1, true],
    [14, true],
    [15, false],
    [364, false],
  ])("%i days away is %s", (days, inside) => {
    expect(inBirthdayWindow(days)).toBe(inside);
  });
});

describe("inGiftWindow: the 14 days before only", () => {
  it.each([
    [0, false],
    [1, true],
    [14, true],
    [15, false],
  ])("%i days away is %s", (days, inside) => {
    expect(inGiftWindow(days)).toBe(inside);
  });
});

describe("reminderDate: 7 days before, or today if that has passed", () => {
  it.each([
    ["2026-03-01", 20, 3, "2026-03-13"],
    ["2026-03-13", 20, 3, "2026-03-13"],
    ["2026-03-15", 20, 3, "2026-03-15"],
    ["2026-03-20", 20, 3, "2026-03-20"],
    ["2026-12-20", 3, 1, "2026-12-27"],
    ["2026-01-01", 29, 2, "2026-02-21"],
  ])("from %s for %i/%i is %s", (today, day, month, date) => {
    expect(reminderDate(today, day, month)).toBe(date);
  });
});
