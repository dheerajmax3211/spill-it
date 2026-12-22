import { describe, expect, it } from "vitest";
import { addDays, localDate, zonedTime, isTimezone } from "./time";

describe("localDate", () => {
  it.each([
    ["2026-01-10T18:29:59Z", "Asia/Kolkata", "2026-01-10"],
    ["2026-01-10T18:30:00Z", "Asia/Kolkata", "2026-01-11"],
    ["2026-01-11T04:59:00Z", "America/New_York", "2026-01-10"],
    ["2026-01-10T11:00:00Z", "Pacific/Auckland", "2026-01-11"],
    ["2026-01-10T23:59:00Z", "UTC", "2026-01-10"],
  ])("%s in %s is %s", (instant, zone, day) => {
    expect(localDate(new Date(instant), zone)).toBe(day);
  });
});

describe("zonedTime", () => {
  it.each([
    ["2026-01-10", 21, "Asia/Kolkata", "2026-01-10T15:30:00.000Z"],
    ["2026-01-10", 8, "Europe/London", "2026-01-10T08:00:00.000Z"],
    ["2026-07-10", 8, "Europe/London", "2026-07-10T07:00:00.000Z"],
    // Clocks change in London on 29 March and 25 October 2026.
    ["2026-03-29", 21, "Europe/London", "2026-03-29T20:00:00.000Z"],
    ["2026-10-25", 21, "Europe/London", "2026-10-25T21:00:00.000Z"],
    ["2026-03-08", 8, "America/New_York", "2026-03-08T12:00:00.000Z"],
    ["2026-01-10", 21, "Pacific/Auckland", "2026-01-10T08:00:00.000Z"],
    ["2026-01-10", 18, "Pacific/Kiritimati", "2026-01-10T04:00:00.000Z"],
  ])("%s %i:00 in %s", (day, hour, zone, instant) => {
    expect(zonedTime(day, hour, zone).toISOString()).toBe(instant);
  });
});

describe("addDays", () => {
  it.each([
    ["2026-01-31", 1, "2026-02-01"],
    ["2026-02-28", 1, "2026-03-01"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2026-01-01", -1, "2025-12-31"],
  ])("%s %i days", (day, n, out) => {
    expect(addDays(day, n)).toBe(out);
  });
});

describe("isTimezone: a named zone only", () => {
  it.each([
    ["Asia/Kolkata", true],
    ["Europe/London", true],
    ["UTC", true],
    ["+05:30", false],
    ["-0800", false],
    ["Not/AZone", false],
    ["", false],
  ])("%j is %s", (value, ok) => {
    expect(isTimezone(value)).toBe(ok);
  });
});
