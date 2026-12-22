import type { Locator } from "@playwright/test";
import { expect, type Person } from "./world";

/** Everything here is done by tapping and typing in the real pages. */

export interface Group {
  name: string;
  id: string;
  token: string;
  /** The one group link, without the day. */
  link: string;
}

export const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Straight and curly apostrophes read the same, so tests accept either. */
const spoken = (name: string | RegExp): RegExp => (typeof name === "string" ? new RegExp(literal(name).replace(/['’]/g, "['’]")) : name);
export const heading = (who: Person, name: string | RegExp): Locator => who.page.getByRole("heading", { name: spoken(name) });
export const button = (who: Person, name: string | RegExp): Locator => who.page.getByRole("button", { name: typeof name === "string" ? new RegExp(`^${spoken(name).source}$`) : name });
/** Typographic apostrophes as plain ones, for comparing whole messages. */
export const straight = (words: string): string => words.replaceAll("’", "'");
export const says = (words: string): RegExp => spoken(words);
export const text = (who: Person, words: string | RegExp): Locator => who.page.getByText(spoken(words));
export const streak = (who: Person): Locator => who.page.getByRole("paragraph").filter({ hasText: /^\d+\s*day streak$/ }).locator("span").first();
export const options = (who: Person): Locator => who.page.getByRole("group", { name: /^(Pick one|Your guess|What did .* pick\?)$/ }).getByRole("button");
export const dialog = (who: Person): Locator => who.page.getByRole("dialog");
export const groupIdIn = (url: string): string => /\/groups\/([0-9a-f-]{36})/.exec(url)?.[1] ?? "";
export const linkIn = (text: string): URL => new URL(/https?:\/\/\S+$/.exec(text)![0]);

export type Answer = { choice: number; say: "voice"; ms?: number } | { choice: number; say: "text"; text: string };

export async function recordTake(who: Person, ms = 1600): Promise<void> {
  await button(who, "Record your answer").click();
  await expect(heading(who, "Spill it.")).toBeVisible();
  await who.page.waitForTimeout(ms);
  await button(who, "Stop recording").click();
  await expect(heading(who, "Happy with that?")).toBeVisible();
}

/** On 03 or 12: picks an option, says why, saves. */
export async function answer(who: Person, how: Answer): Promise<void> {
  await options(who).nth(how.choice).click();
  if (how.say === "voice") {
    await recordTake(who, how.ms);
    await button(who, "Use this one").click();
  } else {
    await button(who, "Type it instead").click();
    await who.page.getByLabel("Say why").fill(how.text);
    await button(who, "Save").click();
  }
}

export async function fillCreate(who: Person, group: string): Promise<void> {
  await who.page.getByLabel("Your name").fill(who.name);
  await who.page.getByLabel("Group name").fill(group);
  await who.page.getByRole("checkbox").check();
}

/** 01 → 02 → 03 (→ 04 → 05) → 06, ending on the invite screen with the link in hand. */
export async function startGroup(who: Person, group: string, first: Answer = { choice: 1, say: "text", text: "Because I can" }): Promise<Group> {
  await who.page.goto("/");
  await who.page.getByRole("link", { name: "Start a group" }).click();
  await expect(heading(who, "Who’s your crew?")).toBeVisible();
  await fillCreate(who, group);
  await button(who, "Continue").click();
  await who.page.waitForURL(/\/groups\/.*setup=answer/);
  await answer(who, first);
  await expect(heading(who, "Now make them sweat")).toBeVisible({ timeout: 30_000 });
  await button(who, "Share to WhatsApp").click();
  await expect.poll(() => who.shares.length).toBeGreaterThan(0);
  const url = linkIn(who.lastShare().text);
  await expect(heading(who, "2 more and the show starts")).toBeVisible();
  return { name: group, id: groupIdIn(who.page.url()), token: url.pathname.split("/").pop()!, link: url.origin + url.pathname };
}

/** 08: taps a guess. Resolves to whether it was right. */
export async function guessTeaser(who: Person, choice: number): Promise<boolean> {
  await options(who).nth(choice).click();
  const result = heading(who, /^(Nailed it!|Not quite)$/);
  await expect(result).toBeVisible();
  return (await result.textContent()) === "Nailed it!";
}

/** 09: name, 18+, join. Ends on the birthday question. */
export async function join(who: Person, group: Group): Promise<void> {
  await who.page.getByLabel("Add your name to join in").fill(who.name);
  await who.page.getByRole("checkbox").check();
  await button(who, `Join ${group.name}`).click();
  await expect(heading(who, "When’s your birthday?")).toBeVisible();
}

/** Opens the link as a stranger and ends up with a seat, on today or in the waiting room. */
export async function openAndJoin(who: Person, group: Group, choice = 0): Promise<void> {
  await who.page.goto(group.link);
  await guessTeaser(who, choice);
  await join(who, group);
  await button(who, "Skip").click();
  await who.page.waitForURL(`**/groups/${group.id}`);
}

/** A member taps the link in WhatsApp again. */
export async function open(who: Person, group: Group): Promise<void> {
  await who.page.goto(group.link);
  await who.page.waitForURL(`**/groups/${group.id}`);
  await expect(heading(who, "Warming up the lights…")).toHaveCount(0);
}

/** From a finished round on to the current one, if this phone has not watched that reveal yet (D32). */
export async function carryOn(who: Person): Promise<void> {
  const go = button(who, /^(See today.s|You.re up\. Go|Carry on)$/);
  await expect(go.or(options(who).first()).first()).toBeVisible();
  if (await go.isVisible()) await go.click();
}

export async function lockIn(who: Person, choice: number): Promise<void> {
  await options(who).nth(choice).click();
  await button(who, "Lock it in").click();
}

/** Closes the one-time "add your email" sheet the host sees once three people are in. */
export async function notNow(host: Person): Promise<void> {
  await dialog(host).getByRole("button", { name: "Not now" }).click();
  await expect(dialog(host)).toHaveCount(0);
}

/** Steps the birthday wheels from 1 January by tapping the arrows. */
export async function pickBirthday(who: Person, day: number, month: number): Promise<void> {
  const wheel = async (label: "day" | "month", target: number, count: number) => {
    const spin = who.page.getByRole("spinbutton", { name: label });
    const now = Number(await spin.getAttribute("aria-valuenow"));
    const up = (target - now + count) % count;
    const forward = up <= count / 2;
    const arrow = button(who, `${forward ? "Next" : "Previous"} ${label}`);
    for (let i = 0; i < (forward ? up : count - up); i++) await arrow.click();
    await expect(spin).toHaveAttribute("aria-valuenow", String(target));
  };
  await wheel("day", day, 31);
  await wheel("month", month, 12);
}

/** Starts a group and seats everyone, in order. The first person is the host. */
export async function groupOf(people: Person[], name: string, first?: Answer): Promise<Group> {
  const [host, ...rest] = people as [Person, ...Person[]];
  const group = await startGroup(host, name, first);
  for (const who of rest) await openAndJoin(who, group);
  if (people.length >= 3) {
    await open(host, group);
    await notNow(host);
  }
  return group;
}

export const settingsOf = async (who: Person, group: Group): Promise<void> => {
  await who.page.getByRole("link", { name: "Settings" }).click();
  await who.page.waitForURL(`**/me?group=${group.id}`);
  await expect(button(who, "Delete my account")).toBeVisible();
};
export const row = (who: Person, title: string | RegExp): Locator => who.page.getByRole("listitem").filter({ hasText: title }).locator("a, button").first();

/** Host only: settings → group settings. */
export async function groupSettings(host: Person, group: Group): Promise<void> {
  await settingsOf(host, group);
  await row(host, "Group settings").click();
  await host.page.waitForURL(`**/groups/${group.id}/settings`);
  await expect(host.page.getByLabel("Group name")).toHaveValue(group.name);
}

/** The host makes a seat link for one member and sends it. Resolves to the address in the message. */
export async function seatLink(host: Person, name: string): Promise<string> {
  await button(host, `Seat link for ${name}`).click();
  const before = host.shares.length;
  await dialog(host).getByRole("button", { name: `Send to ${name}` }).click();
  await expect.poll(() => host.shares.length).toBe(before + 1);
  await dialog(host).getByRole("button", { name: "Done" }).click();
  return linkIn(host.lastShare().text).href;
}

export const tab = (who: Person, name: "Today" | "Story" | "Birthdays"): Locator => who.page.getByRole("navigation", { name: "Group" }).getByRole("link", { name });

export async function openStory(who: Person, group: Group): Promise<void> {
  await open(who, group);
  await tab(who, "Story").click();
  await expect(heading(who, "The group's story")).toBeVisible();
}
/** Story entries, newest first. */
export const entries = (who: Person): Locator => who.page.getByRole("listitem").filter({ has: who.page.getByRole("heading", { level: 2 }) });
