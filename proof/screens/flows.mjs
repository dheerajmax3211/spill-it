// The real flows, end to end, in separate browsers against a running dev server:
//   node proof/screens/flows.mjs [base]      (needs `supabase start` and `next dev`)
// It drives the screens as a player would and moves the server's test clock between days.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect, webkit } from "@playwright/test";

const BASE = process.argv[2] ?? "http://localhost:3200";
const MAIL = "http://127.0.0.1:54324";
const out = fileURLToPath(new URL("./flows/", import.meta.url));
mkdirSync(out, { recursive: true });

const soon = expect.configure({ timeout: 20_000 });
const results = [];
const problems = [];

const clock = async (body) => {
  const response = await fetch(`${BASE}/api/test/clock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`test clock: ${response.status}`);
  return (await response.json()).now;
};
/** hh:mm in India, `days` after today. */
const at = (days, time) => {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now() + days * 86_400_000);
  return `${day}T${time}:00+05:30`;
};

async function step(name, page, work) {
  try {
    await work();
    results.push(["PASS", name]);
    console.log("PASS", name);
  } catch (error) {
    results.push(["FAIL", name]);
    console.log("FAIL", name, "\n     ", String(error.message).split("\n").slice(0, 8).join("\n      "));
    await page.screenshot({ path: `${out}FAIL-${results.length}.png`, fullPage: true }).catch(() => {});
  }
}
const shot = (page, name) => page.screenshot({ path: `${out}${name}.png` });

const chrome = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const safari = await webkit.launch();

/** A separate phone. `share` stands in for the share sheet and records what was sent. */
async function phone(who, { browser = chrome, share = true, video = false } = {}) {
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 390, height: 844 },
    timezoneId: "Asia/Kolkata",
    reducedMotion: "reduce",
    ...(video ? { recordVideo: { dir: `${out}video-raw`, size: { width: 390, height: 844 } } } : {}),
    permissions: browser === chrome ? ["microphone", "clipboard-read", "clipboard-write"] : [],
  });
  await context.addInitScript((canShare) => {
    window.__shared = [];
    if (canShare) {
      navigator.share = async (data) => void window.__shared.push({ text: data.text, files: (data.files ?? []).map((f) => [f.name, f.type, f.size]) });
      navigator.canShare = () => true;
    } else {
      Object.defineProperty(navigator, "share", { value: undefined });
      window.open = (url) => void window.__shared.push({ url });
    }
  }, share);
  await context.route("https://wa.me/**", (route) => route.fulfill({ contentType: "text/html", body: `<p>WhatsApp</p>` }));
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(`${who}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`${who}: ${message.text().slice(0, 300)} [${page.url().replace(BASE, "")}]`);
  });
  page.on("response", (response) => {
    if (response.status() >= 500) problems.push(`${who}: ${response.status()} ${response.url().replace(BASE, "")}`);
  });
  return page;
}

const shared = (page) => page.evaluate(() => window.__shared.at(-1));
const heading = (page, name) => soon(page.getByRole("heading", { name }).first()).toBeVisible();
const press = (page, name) => page.getByRole("button", { name }).click();
const pick = (page, group, index) => page.getByRole("group", { name: group }).getByRole("button").nth(index).click();

async function record(page) {
  await press(page, "Record your answer");
  await soon(page.getByRole("button", { name: "Stop recording" })).toBeVisible();
  await page.waitForTimeout(2200);
  await press(page, "Stop recording");
  await heading(page, "Happy with that?");
}

async function plays(page, name) {
  await soon(page.getByRole("button", { name: `Play ${name}` })).toBeVisible();
  await press(page, `Play ${name}`);
  await soon.poll(() => page.evaluate(() => [...document.querySelectorAll("audio")].some((a) => a.currentTime > 0.2 && !a.error))).toBe(true);
}

async function join(page, token, name) {
  await page.goto(`/g/${token}`);
  await page.getByRole("group", { name: "Your guess" }).waitFor();
  await pick(page, "Your guess", 0);
  await heading(page, /Nailed it!|Not quite/);
  await page.getByLabel("Add your name to join in").fill(name);
  await page.getByRole("checkbox").check();
  await press(page, /^Join /);
  await heading(page, /birthday/);
}

// Limits live in the shared database, so clearing them is opt-in: RESET_LIMITS=1.
await clock({ reset: true, ...(process.env.RESET_LIMITS ? { resetLimits: true } : {}) });

const A = await phone("A");
const B = await phone("B", { share: false });
const C = await phone("C", { video: true });
let groupId = "";
let token = "";
let group = "";

await step("landing → create a group", A, async () => {
  await A.goto("/");
  await A.getByRole("link", { name: "Start a group" }).click();
  await A.getByLabel("Your name").fill("Asha");
  await A.getByLabel("Group name").fill("Flow test");
  await press(A, "Continue");
  await soon(A.getByText("You need to be 18 or older")).toBeVisible();
  await A.getByRole("checkbox").check();
  await press(A, "Continue");
  await A.waitForURL(/setup=answer/);
  groupId = new URL(A.url()).pathname.split("/")[2];
  group = `/groups/${groupId}`;
});

await step("host records the first answer; the draft survives a reload", A, async () => {
  await pick(A, "Pick one", 1);
  await record(A);
  await A.reload();
  await heading(A, "Happy with that?");
  await plays(A, "your answer");
  await shot(A, "05-review");
  await press(A, "Use this one");
  await heading(A, "Now make them sweat");
});

await step("invite: share sheet gets the question and the group link; share and copy both go on", A, async () => {
  await shot(A, "06-invite");
  await press(A, "Share to WhatsApp");
  await heading(A, "2 more and the show starts");
  const { text } = await shared(A);
  token = /\/g\/([\w-]+)/.exec(text)[1];
  await A.goto(`${group}?setup=invite`);
  await press(A, "Copy link");
  await heading(A, "2 more and the show starts");
  expect(await A.evaluate(() => navigator.clipboard.readText())).toContain(`/g/${token}`);
  await shot(A, "07-waiting-room");
});

await step("link preview names the group and question, with a card image", A, async () => {
  const html = await (await fetch(`${BASE}/g/${token}`)).text();
  expect(html).toMatch(/property="og:title" content="Flow test on Spotlight"/);
  expect(html).toMatch(/property="og:description" content="Asha is on the spot: [^"]+"/);
  const image = /property="og:image" content="([^"]+)"/.exec(html)[1].replaceAll("&amp;", "&");
  const response = await fetch(image);
  expect(response.headers.get("content-type")).toContain("image/png");
  writeFileSync(`${out}og.png`, Buffer.from(await response.arrayBuffer()));
});

await step("visitor guesses, joins and saves a birthday", B, async () => {
  await B.goto(`/g/${token}`);
  await B.getByRole("group", { name: "Your guess" }).waitFor();
  await shot(B, "08-link-guess");
  await pick(B, "Your guess", 1);
  await heading(B, "Nailed it!");
  await B.reload();
  await heading(B, "Nailed it!");
  await shot(B, "09-link-join");
  await press(B, /This is you/);
  await B.getByRole("radio").nth(3).check({ force: true });
  await press(B, "Save");
  await B.getByLabel("Add your name to join in").fill("Bela");
  await B.getByRole("checkbox").check();
  await press(B, "Join Flow test");
  await heading(B, /birthday/);
  await shot(B, "10-birthday");
  await press(B, "Save");
  await heading(B, "1 more and the show starts");
});

await step("nudge falls back to WhatsApp where there is no share sheet", B, async () => {
  await press(B, /WhatsApp|Nudge|Share|Invite/);
  const sent = await shared(B);
  expect(decodeURIComponent(sent.url)).toContain("https://wa.me/?text=Flow test needs 1 more friend");
});

await step("third member joins and skips the birthday; the first day starts", C, async () => {
  await join(C, token, "Chirag");
  await press(C, "Skip");
  await heading(C, "Bela’s on the spot");
});

await step("a member opening the group link lands on today", C, async () => {
  await C.goto(`/g/${token}`);
  await C.waitForURL(`**${group}`);
  await C.goto("/");
  await C.waitForURL(`**${group}`);
});

await step("host is asked once for an email when the third member joins", A, async () => {
  await A.goto(group);
  await soon(A.getByRole("dialog", { name: "Keep your seat" })).toBeVisible();
  await shot(A, "host-email-prompt");
  await press(A, "Not now");
  await A.reload();
  await heading(A, "Bela’s on the spot");
  await A.waitForTimeout(1000);
  await expect(A.getByRole("dialog")).toHaveCount(0);
});

await step("spotlight records and posts the question", B, async () => {
  await B.goto(group);
  await heading(B, "You’re up!");
  await shot(B, "12-today-spotlight");
  await pick(B, "Pick one", 2);
  await record(B);
  await press(B, "Use this one");
  await heading(B, "Saved. Now make them guess.");
  await press(B, "Post to your group");
  expect(decodeURIComponent((await shared(B)).url)).toContain("I’ve answered. Guess what I picked: ");
  await heading(B, /Waiting on/);
  // The question can be posted again until guessing closes, and Copy goes on too.
  await press(B, "Post the question again");
  await shot(B, "13-post-question");
  await press(B, "Copy message");
  await heading(B, /Waiting on/);
});

await step("first guess: waiting on the last friend, and a poke", A, async () => {
  await A.reload();
  await pick(A, /What did Bela pick/, 2);
  await press(A, "Lock it in");
  await heading(A, "Waiting on Chirag");
  await shot(A, "15-today-waiting");
  await press(A, "Poke Chirag on WhatsApp");
  expect((await shared(A)).text).toContain("Chirag, we’re waiting on you. Guess what Bela picked:");
});

await step("last guess reveals at once; the card is shared and the post recorded", C, async () => {
  await C.reload();
  await pick(C, /What did Bela pick/, 0);
  // A second tab, so the video holds just the reveal: the drumroll, then Bela talking.
  const R = await C.context().newPage();
  await R.emulateMedia({ reducedMotion: "no-preference" });
  await R.goto(group);
  await pick(R, /What did Bela pick/, 0);
  await R.waitForTimeout(800);
  await press(R, "Lock it in");
  await soon(R.getByRole("button", { name: "Post the reveal to your group" })).toBeVisible();
  await R.waitForTimeout(2500);
  await plays(R, "Bela");
  await soon(R.locator(".char-talk").first()).toBeAttached();
  await R.screenshot({ path: `${out}16-reveal-talking.png` });
  await R.waitForTimeout(2500);
  await R.close();
  await R.video().saveAs(`${out}reveal.webm`);

  // The same reveal for someone who asked for less motion: everything is simply there.
  const Q = await C.context().newPage();
  await Q.goto(group);
  await Q.evaluate((id) => localStorage.removeItem(`spotlight.animated.${id}`), groupId);
  await Q.reload();
  await soon(Q.getByRole("button", { name: "Post the reveal to your group" })).toBeVisible();
  expect(await Q.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === "running").length)).toBe(0);
  await plays(Q, "Bela");
  expect(await Q.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === "running").length)).toBe(0);
  await Q.waitForTimeout(1500);
  await Q.close();
  await Q.video().saveAs(`${out}reveal-reduced-motion.webm`);

  await C.reload();
  await soon(C.getByRole("button", { name: "Post the reveal to your group" })).toBeVisible();
  await plays(C, "Bela");
  await press(C, "Post the reveal to your group");
  const sent = await shared(C);
  expect(sent.text).toContain("Bela picked ");
  expect(sent.text).toContain("Asha got it.");
  expect(sent.text).toContain("Chirag is on the spot.");
  expect(sent.files[0]?.[1]).toBe("image/png");
  // The question is on the reveal screen; the words that go with the card start as DESIGN §5 has them.
  expect(await C.locator("h1 + p").textContent()).toContain("Bela");
  expect(sent.text).toMatch(/^Bela picked /);
  await soon(C.getByText(/posted it/)).toBeVisible();
  await shot(C, "16-today-reveal");
  await C.waitForURL(/\/story$/);
});

await step("that evening the spotlight watches the reveal, with nothing to go on to yet", B, async () => {
  await B.goto(group);
  await soon(B.getByRole("button", { name: "Post the reveal to your group" })).toBeVisible();
  await soon(B.getByText("Opens at 8 am")).toBeVisible();
});

await step("next spotlight can go on from the reveal", C, async () => {
  await C.goto(group);
  await press(C, "You’re up. Go");
  await heading(C, "You’re up!");
});

const D = await phone("D (WebKit)", { browser: safari });

await clock({ now: at(1, "09:00") });

await step("day 2: the spotlight types an answer", C, async () => {
  await C.goto(group);
  await press(C, "Type it instead");
  await pick(C, "Pick one", 0);
  await C.getByLabel("Say why").fill("Because the bed was right there.");
  await press(C, "Save");
  await heading(C, "Saved. Now make them guess.");
});

await step("next morning, a reveal already watched does not stand in front of today", B, async () => {
  await B.reload();
  await heading(B, "Chirag’s on the spot");
  await expect(B.getByRole("button", { name: "Post the reveal to your group" })).toHaveCount(0);
});

await step("WebKit visitor hears the first answer and joins mid-round", D, async () => {
  await D.goto(`/g/${token}`);
  await D.getByRole("group", { name: "Your guess" }).waitFor();
  await pick(D, "Your guess", 3);
  await heading(D, "Not quite");
  await plays(D, "Asha");
  await D.getByLabel("Add your name to join in").fill("Devi");
  await D.getByRole("checkbox").check();
  await press(D, "Join Flow test");
  await heading(D, /birthday/);
  await press(D, "Skip");
  await soon(D.getByRole("heading", { name: /on the spot|calls|pick|guess|saw|Too easy/i }).first()).toBeVisible();
});

await step("day 2: one guess, then the clock reveals it", A, async () => {
  await A.goto(group);
  // Their tab refreshed the evening before, so usually the reveal is already seen and skipped.
  const onward = A.getByRole("button", { name: "See today’s" });
  if (await onward.waitFor({ timeout: 3_000 }).then(() => true, () => false)) await onward.click();
  await pick(A, /What did Chirag pick/, 0);
  await press(A, "Lock it in");
  await heading(A, /Waiting on/);
  await clock({ now: at(1, "21:05") });
  await A.reload();
  await soon(A.getByText("Because the bed was right there.")).toBeVisible();
  await shot(A, "16-reveal-typed-timed");
});

await step("day 3: nobody answers, the day is skipped", A, async () => {
  await clock({ now: at(2, "21:05") });
  await A.reload();
  await heading(A, "Devi never showed up");
  await shot(A, "17-day-skipped");
  await press(A, "Tease Devi");
  await heading(A, /story/);
  expect((await shared(A)).text).toContain("Devi never showed up.");
});

await step("story: list, play and report", B, async () => {
  await B.goto(`${group}/story`);
  await heading(B, /story/);
  await plays(B, "Asha");
  await shot(B, "18-story");
  await press(B, /Options for Chirag/);
  await press(B, /Report this clip/);
  await soon(B.getByText("Because the bed was right there.")).toHaveCount(0);
});

await step("story: host removes a reported clip for everyone", A, async () => {
  await A.goto(`${group}/story`);
  await press(A, /Options for Chirag/);
  await shot(A, "19-clip-menu");
  await press(A, /Remove for everyone/);
  await press(A, "Remove it");
  await soon(A.getByRole("dialog")).toHaveCount(0);
  await soon(A.getByText("Because the bed was right there.")).toHaveCount(0);
  await soon(A.getByText(/Removed/).first()).toBeVisible();
});

await step("story: delete my own recording", B, async () => {
  await B.reload();
  await press(B, /Options for Bela/);
  await press(B, /Delete my recording/);
  await press(B, "Delete it");
  await soon(B.getByRole("dialog")).toHaveCount(0);
  await soon(B.getByText(/Removed/).first()).toBeVisible();
});

await step("story: delete my own typed answer", A, async () => {
  await clock({ now: at(3, "09:00") });
  await A.goto(group);
  await heading(A, "You’re up!");
  await press(A, "Type it instead");
  await pick(A, "Pick one", 0);
  await A.getByLabel("Say why").fill("Typed, then taken back.");
  await press(A, "Save");
  await heading(A, "Saved. Now make them guess.");
  await clock({ now: at(3, "21:05") });
  await A.goto(`${group}/story`);
  await soon(A.getByText("Typed, then taken back.")).toBeVisible();
  await A.getByRole("listitem").filter({ hasText: "Typed, then taken back." }).getByRole("button", { name: /Options/ }).click();
  await press(A, /Delete my answer/);
  await press(A, "Delete it");
  await soon(A.getByRole("dialog")).toHaveCount(0);
  await soon(A.getByText("Typed, then taken back.")).toHaveCount(0);
});

await step("birthdays: reminder file and gift request", A, async () => {
  await A.goto(`${group}/birthdays`);
  await soon(A.getByRole("heading", { name: "Bela" })).toBeVisible();
  await shot(A, "20-birthdays");
  const href = await A.getByRole("link", { name: /Remind me about Bela/ }).getAttribute("href");
  const file = await A.request.get(href);
  expect(file.headers()["content-type"]).toContain("text/calendar");
  await press(A, "Make a gift");
  await heading(A, /Make Bela/);
  await shot(A, "21-gift");
  await press(A, "Message us on WhatsApp");
  await A.waitForURL("https://wa.me/910000000000**");
});

await step("settings: character and birthday save", A, async () => {
  await A.goto(`/me?group=${groupId}`);
  await heading(A, "Asha");
  await shot(A, "22-settings");
  await A.getByRole("link", { name: /My character/ }).click();
  await A.getByRole("radio").nth(5).check({ force: true });
  await press(A, "Save");
  await A.waitForURL(`**/me?group=${groupId}`);
  await A.getByRole("link", { name: /Birthday/ }).click();
  await A.getByRole("button", { name: "Next day" }).click();
  await press(A, "Save");
  await A.waitForURL(`**/me?group=${groupId}`);
  await soon(A.getByText("2 January")).toBeVisible();
});

await step("my recordings: list and delete", A, async () => {
  await A.getByRole("link", { name: /My recordings/ }).click();
  await soon(A.getByRole("button", { name: /Delete recording/ })).toHaveCount(1);
  await shot(A, "27-recordings");
  await A.getByRole("button", { name: /Delete recording/ }).click();
  await press(A, "Delete it");
  await soon(A.getByRole("button", { name: /Delete recording/ })).toHaveCount(0);
});

let seatUrl = "";
await step("group settings: rename, reveal time, and a seat link", A, async () => {
  await A.goto(`${group}/settings`);
  await A.getByLabel("Group name").fill("Flow test two");
  await A.getByRole("radio", { name: "10 pm" }).or(A.getByRole("button", { name: "10 pm" })).click();
  await press(A, "Save");
  await A.waitForURL(`**/me?group=${groupId}`);
  await A.getByRole("link", { name: /Group settings/ }).click();
  await soon(A.getByLabel("Group name")).toHaveValue("Flow test two");
  await A.getByRole("listitem").filter({ hasText: "Bela" }).getByRole("button", { name: /Seat link/ }).click();
  await press(A, "Copy seat link");
  seatUrl = await A.evaluate(() => navigator.clipboard.readText());
  expect(seatUrl).toContain("/seat/");
  await press(A, "Done");
});

await step("a seat link opened by someone with a seat of their own is refused", A, async () => {
  await A.goto(seatUrl);
  await heading(A, "This is Bela’s seat");
  await expect(A.getByRole("button", { name: /Yes/ })).toHaveCount(0);
});

const E = await phone("E");
await step("seat link names the person, then moves the seat to a new phone, once", E, async () => {
  await E.goto(seatUrl);
  await heading(E, "Are you Bela?");
  await shot(E, "seat");
  await press(E, "Yes, I’m Bela");
  await E.waitForURL(`**${group}`);
  const F = await phone("F");
  await F.goto(seatUrl);
  await heading(F, "That seat link is spent");
});

const email = `bela.${Date.now()}@example.test`;
async function codeFor(address, after) {
  for (let i = 0; i < 40; i++) {
    const found = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)).json();
    const message = found.messages?.find((m) => Date.parse(m.Created) >= after);
    if (message) {
      const full = await (await fetch(`${MAIL}/api/v1/message/${message.ID}`)).json();
      const code = /\b(\d{6})\b/.exec(full.Text || full.HTML);
      if (code) return code[1];
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("No code arrived");
}

await step("save account: add an email with a 6-digit code (wrong code first)", E, async () => {
  await E.goto(`/me/account?group=${groupId}`);
  await E.getByLabel("Email").fill(email);
  const sent = Date.now() - 1000;
  await press(E, "Send me a code");
  await E.getByLabel("6-digit code").waitFor();
  const code = await codeFor(email, sent);
  await E.getByLabel("6-digit code").fill(code === "000000" ? "111111" : "000000");
  await press(E, "Confirm code");
  await soon(E.getByText(/wrong or has expired/)).toBeVisible();
  await E.getByLabel("6-digit code").fill(code);
  await press(E, "Confirm code");
  await soon(E.getByRole("link", { name: "Back to the show" })).toBeVisible();
  await shot(E, "26-saved");
});

await step("sign in on another phone with the email", E, async () => {
  const G = await phone("G");
  await G.goto("/me/account");
  await G.getByLabel("Email").fill(email);
  await G.waitForTimeout(1500);
  const sent = Date.now() - 1000;
  await press(G, "Send me a code");
  await G.getByLabel("6-digit code").waitFor();
  await G.getByLabel("6-digit code").fill(await codeFor(email, sent));
  await press(G, "Confirm code");
  await G.getByRole("link", { name: "Back to the show" }).click();
  await G.waitForURL(`**${group}`);
});

await step("offline: a save says so and keeps the form", A, async () => {
  await A.goto(`${group}/settings`);
  await A.getByLabel("Group name").fill("Offline name");
  await A.context().setOffline(true);
  await press(A, "Save");
  await soon(A.getByText(/You’re offline/)).toBeVisible();
  await expect(A.getByLabel("Group name")).toHaveValue("Offline name");
  await A.context().setOffline(false);
});

await step("removing a member hands the host a new link; so does asking for one", A, async () => {
  await A.goto(`${group}/settings`);
  await A.getByRole("listitem").filter({ hasText: "Devi" }).getByRole("button", { name: /Remove/ }).click();
  await press(A, /^Remove$/);
  await soon(A.getByRole("dialog", { name: "Devi is out" })).toBeVisible();
  await soon(A.getByRole("listitem").filter({ hasText: "Devi" })).toHaveCount(0);
  await press(A, "Copy new link");
  const afterRemoval = await A.evaluate(() => navigator.clipboard.readText());
  expect(afterRemoval).toMatch(/\/g\/[\w-]+$/);
  expect(afterRemoval).not.toContain(token);
  await press(A, "Share the new link");
  expect((await shared(A)).text).toContain(`has a new link. Play from this one now: ${afterRemoval}`);
  await press(A, "Done");
  await press(A, "Make a new group link");
  await press(A, "Make a new link");
  await soon(A.getByRole("dialog", { name: "New link ready" })).toBeVisible();
  await press(A, "Done");
  await soon(A.getByRole("dialog")).toHaveCount(0);
  const H = await phone("H");
  await H.goto(`/g/${token}`);
  await heading(H, "This link stopped working");
  await D.goto(group);
  await heading(D, "Not your stage");
});

await step("removing whoever is next leaves a skipped turn that reads sensibly", A, async () => {
  await A.goto(group);
  const frame = await A.evaluate((id) => fetch(`/api/groups/${id}/today`).then((r) => r.json()), groupId);
  const next = frame.current?.spotlight;
  if (!next || next.id === frame.me.id || frame.current.isOpen) return console.log("      (skipped: no unopened turn of someone else's to remove)");
  await A.goto(`${group}/settings`);
  await A.getByRole("listitem").filter({ hasText: next.name }).getByRole("button", { name: /Remove/ }).click();
  await press(A, /^Remove$/);
  await press(A, "Done");
  await A.goto(group);
  await heading(A, `${next.name} left the group`);
  await expect(A.getByRole("button", { name: `Tease ${next.name}` })).toHaveCount(0);
  await shot(A, "17-left-the-group");
});

await step("leave a group", C, async () => {
  await C.goto(`/me?group=${groupId}`);
  await press(C, /Leave Flow test/);
  await C.getByRole("button", { name: "Leave", exact: true }).click();
  await soon(C.getByRole("link", { name: "Start a group" })).toBeVisible();
});

await step("delete account needs DELETE typed, then signs out", C, async () => {
  await C.goto("/me");
  await press(C, "Delete my account");
  await expect(C.getByRole("dialog").getByRole("button", { name: "Delete" })).toBeDisabled();
  await C.getByRole("dialog").getByRole("textbox").fill("DELETE");
  await C.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await soon(C.getByRole("link", { name: "Start a group" })).toBeVisible();
  await C.goto("/me");
  await heading(C, "We don’t know you here");
});

await clock({ reset: true });
await chrome.close();
rmSync(`${out}video-raw`, { recursive: true, force: true });
await safari.close();

const failed = results.filter(([state]) => state === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} steps passed`);
console.log(`console errors, page errors and 5xx: ${problems.length}`);
for (const problem of [...new Set(problems)]) console.log("  ", problem);
writeFileSync(`${out}report.json`, JSON.stringify({ results, problems }, null, 2));
// A crash can leave the steps passing (an error boundary, a later reload), so it fails the run too.
const crashes = problems.filter((p) => /TypeError|ReferenceError|is not a function|Minified React error|must not return anything/.test(p));
process.exit(failed || crashes.length ? 1 : 0);
