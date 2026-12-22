// Regression check, in Chromium, for routes that show several screens in turn: each change of
// screen must work (no crash) and start at the top. It caught an effect that returned
// scrollTo's Promise, which React then tried to call as a cleanup.
//   node proof/screens/screen-changes.mjs [base]      (needs `supabase start` and `next dev`)
// It also takes over a seat after its guess, which must show the waiting screen, not the form.
// Uses a short phone so there is something to scroll. No test clock, no limit resets.
import { chromium, expect } from "@playwright/test";

const BASE = process.argv[2] ?? "http://localhost:3200";
const soon = expect.configure({ timeout: 20_000 });
const errors = [];

const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });

async function phone(who) {
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 640 }, permissions: ["microphone", "clipboard-read", "clipboard-write"] });
  // Newer Chrome returns a Promise from scrollTo. Make any browser do the same, so this check
  // does not depend on which version is installed.
  await context.addInitScript(() => {
    const real = window.scrollTo.bind(window);
    window.scrollTo = (...args) => {
      real(...args);
      return Promise.resolve();
    };
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${who}: ${error.message}`));
  page.on("console", (message) => message.type() === "error" && errors.push(`${who}: ${message.text().slice(0, 200)}`));
  return page;
}

const heading = (page, name) => soon(page.getByRole("heading", { name }).first()).toBeVisible();
const down = (page) => page.evaluate(() => void window.scrollTo(0, document.body.scrollHeight));
const atTop = (page) => soon.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
const press = (page, name) => page.getByRole("button", { name }).click();
const tab = (page, name) => page.getByRole("navigation", { name: "Group" }).getByRole("link", { name }).click();

/** Today has loaded, and the host's one-off "keep your seat" sheet is out of the way. */
async function settled(page) {
  await soon(page.getByRole("navigation", { name: "Group" })).toBeVisible();
  await soon(page.getByRole("heading", { name: "Warming up the lights…" })).toHaveCount(0);
  const later = page.getByRole("button", { name: "Not now" });
  if (await later.waitFor({ timeout: 1_500 }).then(() => true, () => false)) await later.click();
}

let done = 0;
async function step(name, work) {
  await work();
  // A crash shows the error screen, and React reports it on the console.
  if (errors.length) throw new Error(`after "${name}":\n  ${[...new Set(errors)].join("\n  ")}`);
  done++;
  console.log("PASS", name);
}

try {
  const host = await phone("host");
  let link;
  await step("first answer: question, recording, playback, each from the top", async () => {
    await host.goto("/new");
    await host.getByLabel("Your name").fill("Asha");
    await host.getByLabel("Group name").fill("Screen changes");
    await host.getByRole("checkbox").check();
    await press(host, "Continue");
    await host.waitForURL(/setup=answer/);
    await host.getByRole("group", { name: "Pick one" }).getByRole("button").first().click();
    await down(host);
    await press(host, "Record your answer");
    await soon(host.getByRole("button", { name: "Stop recording" })).toBeVisible();
    await atTop(host);
    await host.waitForTimeout(1500);
    await press(host, "Stop recording");
    await heading(host, "Happy with that?");
    await press(host, "Use this one");
    await heading(host, "Now make them sweat");
    await atTop(host);
    const id = new URL(host.url()).pathname.split("/")[2];
    link = await host.evaluate((group) => fetch(`/api/groups/${group}/today`).then((r) => r.json()).then((v) => `/g/${v.group.token}`), id);
  });

  const friends = [];
  const names = new Map();
  for (const name of ["Bela", "Chirag"]) {
    await step(`group link: ${name} guesses, joins and reaches today`, async () => {
      const page = await phone(name);
      friends.push(page);
      names.set(page, name);
      await page.goto(link);
      const options = page.getByRole("group", { name: "Your guess" }).getByRole("button");
      await soon(options.first()).toBeVisible();
      await down(page);
      await options.last().click();
      await soon(page.getByLabel("Add your name to join in")).toBeVisible();
      await atTop(page);
      await page.getByLabel("Add your name to join in").fill(name);
      await page.getByRole("checkbox").check();
      await press(page, /^Join /);
      await press(page, "Skip");
      await page.waitForURL(/\/groups\//);
      await soon(page.getByRole("navigation", { name: "Group" })).toBeVisible();
      await atTop(page);
    });
  }

  await step("today: leaving the tab and coming back", async () => {
    for (const page of [host, ...friends]) {
      await page.goto(page.url().split("?")[0]);
      await settled(page);
      await tab(page, "Story");
      await heading(page, /story/i);
      await tab(page, "Today");
      await soon(page.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
      await settled(page);
    }
  });

  let up;
  await step("today: the person on the spot answers, and the next screen starts at the top", async () => {
    for (const page of [host, ...friends]) {
      await page.reload();
      await settled(page);
      if (await page.getByRole("heading", { name: "You’re up!" }).isVisible()) up = page;
    }
    if (!up) throw new Error("nobody is on the spot");
    await up.getByRole("group", { name: "Pick one" }).getByRole("button").first().click();
    await press(up, "Type it instead");
    await up.getByLabel("Say why").fill("Because it is true.");
    await down(up);
    await press(up, "Save");
    await heading(up, "Saved. Now make them guess.");
    await atTop(up);
    await press(up, "Back");
    await settled(up);
  });

  await step("a seat taken over after its guess waits, instead of asking for the guess again", async () => {
    const guesser = friends.find((page) => page !== up);
    const name = names.get(guesser);
    await guesser.reload();
    await settled(guesser);
    await guesser.getByRole("group", { name: /What did/ }).getByRole("button").first().click();
    await press(guesser, "Lock it in");
    await heading(guesser, /Waiting on/);

    await host.goto(`${host.url().split("?")[0].replace(/\/(story|settings)$/, "")}/settings`);
    await host.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: /Seat link/ }).click();
    await press(host, "Copy seat link");
    const seatUrl = await host.evaluate(() => navigator.clipboard.readText());
    // The old phone loses the seat; closed, so its background refresh cannot report that.
    await guesser.context().close();

    const other = await phone(`${name}'s new phone`);
    await other.goto(seatUrl);
    await press(other, `Yes, I’m ${name}`);
    await other.waitForURL(/\/groups\//);
    await settled(other);
    await heading(other, /Waiting on/);
    await expect(other.getByRole("button", { name: "Lock it in" })).toHaveCount(0);
    await expect(other.getByText(/You said:/)).toHaveCount(0);
  });

  console.log(`\n${done} steps passed, no page or console errors`);
} catch (error) {
  console.log("FAIL", String(error.message).split("\n").slice(0, 10).join("\n"));
  for (const seen of new Set(errors)) console.log("  ", seen);
  process.exitCode = 1;
} finally {
  await browser.close();
}
