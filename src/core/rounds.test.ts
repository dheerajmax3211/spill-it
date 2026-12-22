import { describe, expect, it } from "vitest";
import { roundDay, roundTimes } from "./rounds";

const IST = "Asia/Kolkata";
/** A wall-clock time in India, as an instant. */
const ist = (s: string) => new Date(`${s}+05:30`);

describe("roundDay: the first daily round", () => {
  it.each([
    ["early morning", "2026-03-10T00:05:00", 21, "2026-03-10"],
    ["exactly 2 hours before the reveal", "2026-03-10T19:00:00", 21, "2026-03-10"],
    ["one second less than 2 hours", "2026-03-10T19:00:01", 21, "2026-03-11"],
    ["after the reveal time", "2026-03-10T22:30:00", 21, "2026-03-11"],
    ["2 hours before an 18:00 reveal", "2026-03-10T16:00:00", 18, "2026-03-10"],
    ["just inside an 18:00 reveal", "2026-03-10T16:01:00", 18, "2026-03-11"],
    ["a 23:00 reveal at 21:00", "2026-03-10T21:00:00", 23, "2026-03-10"],
  ])("%s", (_name, now, revealHour, day) => {
    expect(roundDay({ now: ist(now), timezone: IST, revealHour, previousDay: null })).toBe(day);
  });
});

describe("roundDay: later rounds", () => {
  it.each([
    ["the day after, when the last one just finished", "2026-03-10", "2026-03-10T21:00:00", "2026-03-11"],
    ["the day after, when it finished early that day", "2026-03-10", "2026-03-10T09:00:00", "2026-03-11"],
    ["today, when the day after has passed to today with time left", "2026-03-05", "2026-03-10T10:00:00", "2026-03-10"],
    ["tomorrow, when today has less than 2 hours left", "2026-03-05", "2026-03-10T19:30:00", "2026-03-11"],
    ["tomorrow, when today's reveal has passed", "2026-03-05", "2026-03-10T23:00:00", "2026-03-11"],
    ["the day after, even with hours to spare the day before", "2026-03-10", "2026-03-10T10:00:00", "2026-03-11"],
  ])("%s", (_name, previousDay, now, day) => {
    expect(roundDay({ now: ist(now), timezone: IST, revealHour: 21, previousDay })).toBe(day);
  });
});

describe("roundTimes", () => {
  it("the first round opens at once and reveals at the reveal hour on its day", () => {
    const now = ist("2026-03-10T03:00:00");
    expect(roundTimes({ day: "2026-03-10", first: true, now, timezone: IST, revealHour: 21 })).toEqual({
      opensAt: now,
      revealsAt: ist("2026-03-10T21:00:00"),
    });
  });

  it("the first round opens at once even when its day is tomorrow", () => {
    const now = ist("2026-03-10T22:00:00");
    expect(roundTimes({ day: "2026-03-11", first: true, now, timezone: IST, revealHour: 21 }).opensAt).toEqual(now);
  });

  it("a later round opens at 08:00 on its day", () => {
    const now = ist("2026-03-10T21:00:00");
    expect(roundTimes({ day: "2026-03-11", first: false, now, timezone: IST, revealHour: 20 })).toEqual({
      opensAt: ist("2026-03-11T08:00:00"),
      revealsAt: ist("2026-03-11T20:00:00"),
    });
  });

  it("a later round opens at once if 08:00 has passed", () => {
    const now = ist("2026-03-11T11:00:00");
    expect(roundTimes({ day: "2026-03-11", first: false, now, timezone: IST, revealHour: 21 }).opensAt).toEqual(now);
  });
});
