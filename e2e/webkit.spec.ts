import { chromium, type Browser } from "@playwright/test";
import type { QaWindow } from "./support/device";
import { answer, button, groupOf, guessTeaser, heading, lockIn, open, startGroup, text } from "./support/play";
import { expect, test, type Person } from "./support/world";

// Safari's engine. It has no fake microphone here, so a tone made in the page is recorded instead:
// MediaRecorder, its file, the upload, the conversion and playback are all the real ones. The
// permission prompt and a real microphone still need a real iPhone.

let chrome: Browser;
test.beforeAll(async () => {
  chrome = await chromium.launch({ channel: "chromium", args: ["--use-fake-device-for-media-stream"] });
});
test.afterAll(() => chrome.close());

/** Plays a clip through and checks that sound really came out of the file. */
async function hear(who: Person, name: string): Promise<void> {
  await button(who, `Play ${name}`).click();
  await expect(button(who, `Pause ${name}`)).toBeVisible();
  await expect.poll(() => who.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll("audio")].map((a) => a.currentTime)))).toBeGreaterThan(0.3);
  expect(await who.page.evaluate(() => [...document.querySelectorAll("audio")].map((a) => a.error?.message ?? null).filter(Boolean))).toEqual([]);
  await expect(button(who, `Play ${name}`)).toBeVisible();
}

test("A1 A2: recorded in Safari's engine, heard in Chrome's", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "From an iPhone", { choice: 1, say: "voice" });
  const arjun = await world.person("Arjun", { browser: chrome });
  await arjun.page.goto(group.link);
  await guessTeaser(arjun, 1);
  await hear(arjun, "Priya");
});

test("A1 A2: recorded in Chrome's engine, heard in Safari's", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya", { browser: chrome });
  const group = await startGroup(priya, "From an Android", { choice: 1, say: "voice" });
  const arjun = await world.person("Arjun");
  await arjun.page.goto(group.link);
  await guessTeaser(arjun, 1);
  await hear(arjun, "Priya");
});

test("V2 W1 W3 in Safari's engine: a full round, and the card in the share sheet", async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const [priya, arjun, riya] = people as [Person, Person, Person];
  const group = await groupOf(people, "All iPhones");
  await open(arjun, group);
  await answer(arjun, { choice: 1, say: "voice" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible({ timeout: 30_000 });
  await lockIn(priya, 0);
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  await lockIn(riya, 1);
  await expect(text(riya, "You +1 (1 total)")).toBeVisible();
  await hear(riya, "Arjun");
  await button(riya, /^Post the reveal/).click();
  await expect.poll(() => riya.shares.length).toBe(1);
  expect(riya.lastShare().files.map((f) => f.type)).toEqual(["image/png"]);
});

test("A6 in Safari's engine: a blocked microphone shows screen 11 and typing works", async ({ world }) => {
  // Here the refusal is WebKit's own: no microphone, no permission.
  const priya = await world.person("Priya", { mic: false });
  await startGroup(priya, "Quiet iPhones");
  await priya.page.goto("/new");
  await priya.page.getByLabel("Group name").fill("Second");
  await priya.page.getByRole("checkbox").check();
  await button(priya, "Continue").click();
  await priya.page.getByRole("group", { name: "Pick one" }).getByRole("button").first().click();
  await button(priya, "Record your answer").click();
  await expect(heading(priya, "This app is covering my ears")).toBeVisible();
  expect(await priya.page.evaluate(() => (window as unknown as QaWindow).qaMic.asked)).toBe(1);
  await button(priya, "Type my answer instead").click();
  await priya.page.getByLabel("Say why").fill("Typed on an iPhone");
  await button(priya, "Save").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible();
});
