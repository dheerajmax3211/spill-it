// Recording in the browser (A1, A2, A3, A5, A6, A7), against a running dev server:
//   node proof/screens/audio.mjs      (needs `supabase start` and `next dev` on port 3200)
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect, webkit } from "@playwright/test";

const BASE = "http://localhost:3200";
const out = fileURLToPath(new URL("./flows/", import.meta.url));
mkdirSync(out, { recursive: true });
const soon = expect.configure({ timeout: 30_000 });
const results = [];
const log = [];

await fetch(`${BASE}/api/test/clock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"reset":true,"resetLimits":true}' });

const fake = ["--use-fake-device-for-media-stream"];
const chrome = await chromium.launch({ args: [...fake, "--use-fake-ui-for-media-stream"] });
const refusing = await chromium.launch({ args: [...fake, "--deny-permission-prompts"] });
const safari = await webkit.launch();

async function phone(browser = chrome, { userAgent } = {}) {
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    ...(userAgent ? { userAgent } : {}),
    permissions: browser === refusing ? [] : ["microphone"],
  });
  // Count every microphone request and keep the tracks, to see that they are let go.
  await context.addInitScript(() => {
    window.__asked = 0;
    window.__tracks = [];
    // On the prototype: WebKit does not keep a replaced method on the object itself.
    const real = MediaDevices.prototype.getUserMedia;
    MediaDevices.prototype.getUserMedia = async function (constraints) {
      window.__asked++;
      const stream = await real.call(this, constraints);
      window.__tracks.push(...stream.getTracks());
      return stream;
    };
  });
  return context.newPage();
}

async function step(name, work) {
  try {
    await work();
    results.push(["PASS", name]);
    console.log("PASS", name);
  } catch (error) {
    results.push(["FAIL", name]);
    console.log("FAIL", name, "\n     ", String(error.message).split("\n").slice(0, 6).join("\n      "));
  }
}
const note = (line) => {
  log.push(line);
  console.log("     ", line);
};
const press = (page, name) => page.getByRole("button", { name }).click();
const heading = (page, name) => soon(page.getByRole("heading", { name }).first()).toBeVisible();
const pick = (page, index) => page.getByRole("group", { name: "Pick one" }).getByRole("button").nth(index).click();

/** A new host, up to the first-answer screen with one option picked. */
async function host(page, name) {
  await page.goto("/new");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Group name").fill(`${name}'s audio`);
  await page.getByRole("checkbox").check();
  await press(page, "Continue");
  await page.waitForURL(/setup=answer/);
  await pick(page, 0);
}
async function record(page, ms) {
  await press(page, "Record your answer");
  await soon(page.getByRole("button", { name: "Stop recording" })).toBeVisible();
  await page.waitForTimeout(ms);
  await press(page, "Stop recording");
}
const length = (page) => page.evaluate(async () => {
  const audio = document.querySelector("audio");
  if (!Number.isFinite(audio.duration)) await new Promise((r) => audio.addEventListener("durationchange", r, { once: true }));
  return audio.duration;
});
async function plays(page, name) {
  await press(page, `Play ${name}`);
  await soon.poll(() => page.evaluate(() => [...document.querySelectorAll("audio")].some((a) => a.currentTime > 0.3 && !a.error))).toBe(true);
}
const linkOf = async (page) => {
  const groupId = new URL(page.url()).pathname.split("/")[2];
  const view = await page.evaluate((id) => fetch(`/api/groups/${id}/today`).then((r) => r.json()), groupId);
  return `/g/${view.group.token}`;
};

/** Records on one engine, then has a visitor on the other hear it. */
async function across(from, to, label) {
  const sender = await phone(from);
  const types = [];
  sender.on("request", (r) => r.url().includes("/storage/") && r.method() === "PUT" && types.push(r.headers()["content-type"]));
  await host(sender, `Host ${label}`);
  expect(await sender.evaluate(() => window.__asked)).toBe(0);
  await record(sender, 2500);
  await heading(sender, "Happy with that?");
  expect(await sender.evaluate(() => window.__asked)).toBe(1);
  expect(await sender.evaluate(() => window.__tracks.every((t) => t.readyState === "ended"))).toBe(true);
  expect(await sender.evaluate(() => [...document.querySelectorAll("audio")].every((a) => a.paused))).toBe(true);
  await press(sender, "Use this one");
  await heading(sender, "Now make them sweat");
  const link = await linkOf(sender);

  const listener = await phone(to);
  await listener.goto(link);
  await listener.getByRole("group", { name: "Your guess" }).getByRole("button").first().click();
  await soon(listener.getByRole("button", { name: `Play Host ${label}` })).toBeVisible();
  expect(await listener.evaluate(() => [...document.querySelectorAll("audio")].every((a) => a.paused))).toBe(true);
  expect(await listener.evaluate(() => window.__asked)).toBe(0);
  await plays(listener, `Host ${label}`);
  note(`${label}: uploaded as ${types[0]}; the other browser played it`);
}

await step("A1 A2 A7: recorded in Chromium, heard in WebKit; mic only on tap and released; no autoplay", () => across(chrome, safari, "Chromium"));
await step("A1 A2 A7: recorded in WebKit, heard in Chromium", () => across(safari, chrome, "WebKit"));

await step("A3: a tap too short is refused; recording stops by itself before 20 s", async () => {
  const page = await phone();
  await host(page, "Long");
  await record(page, 200);
  await soon(page.getByText("That was too quick")).toBeVisible();
  await press(page, "Record your answer");
  await soon(page.getByRole("heading", { name: "Happy with that?" })).toBeVisible();
  const seconds = await length(page).catch(() => null);
  const shown = await page.locator("body").innerText();
  note(`stopped on its own; player shows ${/0:(19|20)/.exec(shown)?.[0]} (element duration ${seconds?.toFixed?.(2)})`);
  expect(shown).toMatch(/0:(19|20)/);
  await press(page, "Use this one");
  await heading(page, "Now make them sweat");
});

await step("A5: a failed upload keeps the recording, survives a reload and then succeeds", async () => {
  const page = await phone();
  await host(page, "Retry");
  await record(page, 1800);
  await page.route("**/storage/v1/object/upload/**", (route) => route.abort("internetdisconnected"));
  await press(page, "Use this one");
  await soon(page.getByText("The upload didn't get through. Your recording is safe here.")).toBeVisible();
  await page.screenshot({ path: `${out}05-upload-failed.png` });
  await page.reload();
  await heading(page, "Happy with that?");
  await page.unroute("**/storage/v1/object/upload/**");
  await press(page, "Use this one");
  await heading(page, "Now make them sweat");
});

await step("A6: a refused microphone shows screen 11, keeps the pick, and typing works", async () => {
  const page = await phone(refusing);
  await host(page, "Denied");
  await press(page, "Record your answer");
  await heading(page, "This app is covering my ears");
  await expect(page.getByText("Your draft is saved.")).toBeVisible();
  await page.screenshot({ path: `${out}11-denied.png` });
  await press(page, "Type my answer instead");
  await page.getByLabel("Say why").fill("No mic, no problem.");
  await press(page, "Save");
  await heading(page, "Now make them sweat");
});

await step("A6 O11: inside a chat app's browser, offer the link for a real browser", async () => {
  const userAgent = "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140 Mobile Safari/537.36 Instagram 400";
  const page = await phone(refusing, { userAgent });
  await host(page, "Inapp");
  await press(page, "Record your answer");
  await heading(page, "This app is covering my ears");
  await expect(page.getByRole("button", { name: "Copy link, open in browser" })).toBeVisible();
  await page.screenshot({ path: `${out}11-in-app.png` });
  const link = await linkOf(page);
  const visitor = await phone(chrome, { userAgent });
  await visitor.goto(link);
  await soon(visitor.getByText("Open in Safari or Chrome so we remember you.")).toBeVisible();
});

await chrome.close();
await refusing.close();
await safari.close();
const failed = results.filter(([state]) => state === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} steps passed`);
writeFileSync(`${out}audio.txt`, [...results.map((r) => r.join(" ")), ...log].join("\n") + "\n");
process.exit(failed ? 1 : 0);
