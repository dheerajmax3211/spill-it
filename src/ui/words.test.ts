import { describe, expect, it } from "vitest";
import { isInAppBrowser } from "@/client/in-app";
import { safePath } from "@/client/paths";
import { listNames, nudge, questionPost, revealPost, skippedPost, teaserPost } from "./copy";
import { clockIn, dayIn, nextDay, opensPhrase, pastDay, validBirthday } from "./format";

const link = "https://x.test/g/abc?d=2026-01-02";

describe("messages that leave the app", () => {
  it("names who got it and who is next", () => {
    const base = { spotlight: "Priya", picked: "Call home", guesses: 3, next: { name: "Arjun", when: "Tomorrow" }, link };
    expect(revealPost({ ...base, right: ["Arjun", "Riya"] })).toBe(`Priya picked Call home. Arjun and Riya got it. Tomorrow: Arjun is on the spot. ${link}`);
    expect(revealPost({ ...base, right: [] })).toContain("Nobody got it.");
    expect(revealPost({ ...base, right: ["a", "b", "c"] })).toContain("a, b and c got it.");
    expect(revealPost({ ...base, guesses: 4, right: ["a", "b", "c", "d"] })).toContain("Everybody got it.");
    expect(revealPost({ ...base, picked: "Why?", right: [], next: null })).toBe(`Priya picked Why? Nobody got it. ${link}`);
  });

  it("words the daily question post as DESIGN §5 does", () => {
    expect(questionPost("How fast is Priya?", link)).toBe(`I’ve answered. Guess what I picked: How fast is Priya? ${link}`);
    expect(teaserPost("How fast is Priya?", link)).not.toMatch(/\b(I|me)\b/);
  });

  it("never mentions birthdays or gifts", () => {
    const all = [skippedPost("Priya", null, link), nudge("Cousins", 1, link), nudge("Cousins", 2, link), listNames(["a", "b", "c"])];
    expect(all.join(" ")).not.toMatch(/birthday|gift/i);
    expect(all[1]).toContain("1 more friend ");
  });
});

describe("dates in the group's timezone", () => {
  const now = new Date("2026-03-10T20:00:00Z"); // 01:30 on the 11th in Kolkata
  it("reads the clock and the day there", () => {
    expect(dayIn("Asia/Kolkata", now)).toBe("2026-03-11");
    expect(clockIn("Asia/Kolkata", "2026-03-11T15:30:00Z")).toBe("9 pm");
    expect(clockIn("Asia/Kolkata", "2026-03-11T03:00:00Z")).toBe("8:30 am");
  });
  it("says when guessing opens", () => {
    expect(opensPhrase("Asia/Kolkata", "2026-03-11T02:30:00Z", now)).toBe("at 8 am");
    expect(opensPhrase("Asia/Kolkata", "2026-03-12T02:30:00Z", now)).toBe("tomorrow at 8 am");
    expect(opensPhrase("Asia/Kolkata", "2026-03-13T02:30:00Z", now)).toBe("on Friday at 8 am");
  });
  it("dates past and coming rounds", () => {
    expect(pastDay("2026-03-10", "2026-03-11")).toBe("Yesterday");
    expect(pastDay("2026-01-05", "2026-03-11")).toBe("5 January");
    expect(nextDay("2026-03-12", "2026-03-11")).toBe("Tomorrow");
    expect(validBirthday(29, 2)).toBe(true);
    expect(validBirthday(31, 4)).toBe(false);
  });
});

describe("browser and address-bar checks", () => {
  it("spots chat apps' own browsers", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
    expect(isInAppBrowser(`${iphone} Version/18.0 Mobile/15E148 Safari/604.1`)).toBe(false);
    expect(isInAppBrowser(`${iphone} Mobile/15E148`)).toBe(true);
    expect(isInAppBrowser(`${iphone} Mobile/15E148 Instagram 300.0`)).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36")).toBe(true);
  });
  it("only follows paths inside the app", () => {
    expect(safePath("/groups/1", "/me")).toBe("/groups/1");
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "", undefined]) {
      expect(safePath(bad, "/me")).toBe("/me");
    }
  });
});
