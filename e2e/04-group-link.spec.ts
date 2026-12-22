import { devices } from "@playwright/test";
import { BASE } from "./support/env";
import { answer, button, dialog, fillCreate, groupOf, groupSettings, guessTeaser, heading, lockIn, open, openAndJoin, options, row, settingsOf, startGroup, text } from "./support/play";
import { expect, test } from "./support/world";

const IN_APP = `${devices["Pixel 7"].userAgent.replace(/ Chrome\//, " Version/4.0 Chrome/").replace("Pixel 7)", "Pixel 7; wv)")} WhatsApp/2.26`;

test("O11 R20: a replaced link stops working at once and the new one works", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Movers");
  await open(priya, group);
  await groupSettings(priya, group);
  await button(priya, "Make a new group link").click();
  await expect(dialog(priya)).toContainText("The old link stops working at once.");
  await dialog(priya).getByRole("button", { name: "Make a new link" }).click();
  await expect(dialog(priya)).toContainText("The old link stopped working.");
  await button(priya, "Done").click();
  await expect(dialog(priya)).toHaveCount(0);

  const arjun = await world.person("Arjun");
  arjun.expectProblem(/status of 404.*\/api\/g\//);
  await arjun.page.goto(group.link);
  await expect(heading(arjun, "This link stopped working")).toBeVisible();
  await expect(arjun.page.getByRole("link", { name: "Start my own group" })).toHaveAttribute("href", "/new");

  await priya.page.goto(`/groups/${group.id}`);
  await button(priya, "Nudge on WhatsApp").click();
  await expect.poll(() => priya.shares.length).toBe(2);
  const fresh = new URL(priya.lastShare().text.split(" ").pop()!);
  expect(fresh.pathname).not.toBe(new URL(group.link).pathname);
  await arjun.page.goto(fresh.href);
  await expect(text(arjun, "Tap your guess. No signup, no app.")).toBeVisible();
});

test("O11: twenty is a full house", async ({ world }) => {
  test.setTimeout(420_000);
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Big family");
  for (let i = 2; i <= 20; i++) {
    const guest = await world.person(`Guest ${i}`);
    await openAndJoin(guest, group);
    await guest.page.close();
  }
  const late = await world.person("Late");
  await late.page.goto(group.link);
  await expect(heading(late, "Full house")).toBeVisible();
  await expect(text(late, "Big family already has 20 people.")).toBeVisible();
  // Members still get in.
  await open(priya, group);
  await expect(heading(priya, "Guest 2's on the spot")).toBeVisible();
});

test("O11: inside WhatsApp's own browser, a notice before joining", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Insiders");
  const arjun = await world.person("Arjun", { context: { userAgent: IN_APP } });
  await arjun.page.goto(group.link);
  await expect(text(arjun, "Open in Safari or Chrome so we remember you.")).toBeVisible();
  await button(arjun, "Copy the link").click();
  await expect(button(arjun, "Link copied")).toBeVisible();
  expect(await arjun.page.evaluate(() => navigator.clipboard.readText())).toBe(group.link);
  await guessTeaser(arjun, 0);
  await expect(text(arjun, "Open in Safari or Chrome so we remember you.")).toBeVisible();
  // In an ordinary browser there is no such notice.
  const riya = await world.person("Riya");
  await riya.page.goto(group.link);
  await expect(options(riya)).toHaveCount(4);
  await expect(text(riya, "Open in Safari or Chrome so we remember you.")).toHaveCount(0);
});

test("O10 O12: with no first answer, visitors name themselves; the host is reminded to make one", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await priya.page.goto("/new");
  await fillCreate(priya, "Silent start");
  await button(priya, "Continue").click();
  await priya.page.waitForURL(/setup=answer/);
  // She wanders off without answering: back to 02, and back again (01 takes a member on to today).
  await button(priya, "Back").click();
  await expect(priya.page.getByLabel("Group name")).toHaveValue("Silent start");
  await priya.page.getByRole("link", { name: "Back" }).click();
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
  await expect(text(priya, "Host, not answered yet")).toBeVisible();
  await button(priya, "Nudge on WhatsApp").click();
  await expect.poll(() => priya.shares.length).toBe(1);
  const link = priya.lastShare().text.split(" ").pop()!;

  const arjun = await world.person("Arjun");
  await arjun.page.goto(link);
  await expect(heading(arjun, "Priya saved you a seat")).toBeVisible();
  await expect(text(arjun, "Already playing? Ask your host for your seat link.")).toBeVisible();
  await arjun.page.getByLabel("Add your name to join in").fill("Arjun");
  await arjun.page.getByRole("checkbox").check();
  await button(arjun, "Join Silent start").click();
  await button(arjun, "Skip").click();
  await expect(heading(arjun, "1 more and the show starts")).toBeVisible();

  // Now she answers after all, and the next visitor has something to guess.
  await button(priya, "Record your first answer").click();
  await answer(priya, { choice: 1, say: "voice" });
  await expect(heading(priya, "Now make them sweat")).toBeVisible({ timeout: 30_000 });
  const riya = await world.person("Riya");
  await riya.page.goto(link);
  await expect(options(riya)).toHaveCount(4);
});

test("O10: a deleted first answer leaves nothing to guess, and the visitor goes to today", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Second thoughts", { choice: 1, say: "voice" });
  // One visitor has the question open while it is deleted.
  const riya = await world.person("Riya");
  await riya.page.goto(group.link);
  await expect(options(riya)).toHaveCount(4);

  await open(priya, group);
  await settingsOf(priya, group);
  await expect(row(priya, "My recordings")).toContainText("1 voice note");
  await row(priya, "My recordings").click();
  await button(priya, /^Delete recording/).click();
  await dialog(priya).getByRole("button", { name: "Delete it" }).click();
  await expect(text(priya, "Nothing on tape yet. Your turn will come.")).toBeVisible();

  riya.expectProblem(/status of 404.*teaser-guess/);
  await options(riya).nth(1).click();
  await expect(heading(riya, "Priya saved you a seat")).toBeVisible();

  const arjun = await world.person("Arjun");
  await arjun.page.goto(group.link);
  await expect(heading(arjun, "Priya saved you a seat")).toBeVisible();
  await expect(options(arjun)).toHaveCount(0);
});

test("W5 W6 W7: the preview names group, spotlight and question, never the answer; the card needs a member", async ({ world, request }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const arjun = await world.person("Arjun");
  const riya = await world.person("Riya");
  const group = await groupOf([priya, arjun, riya], "College idiots", { choice: 1, say: "text", text: "Teaser secret words" });
  await open(arjun, group);
  const picked = (await options(arjun).nth(3).textContent())!;
  await answer(arjun, { choice: 3, say: "text", text: "Very secret words" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible();
  const question = (await priya.page.getByRole("heading", { level: 2 }).textContent())!;

  // As WhatsApp's link fetcher sees it: no cookies, no scripts.
  const crawler = { headers: { "User-Agent": "WhatsApp/2.23.20.0" } };
  const page = await request.get(`${group.link}?d=${world.date(0)}`, crawler);
  const html = await page.text();
  const meta = (property: string) => new RegExp(`<meta property="${property}" content="([^"]*)"`).exec(html)?.[1]?.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  expect(meta("og:title")).toBe("College idiots on Spotlight");
  expect(meta("og:description")).toBe(`Arjun is on the spot: ${question}`);
  for (const secret of [picked, "Very secret words", "Teaser secret words"]) expect(html).not.toContain(secret);
  const image = await request.get(meta("og:image")!, crawler);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");
  await test.info().attach("link preview", { body: await image.body(), contentType: "image/png" });
  // The picture before and after he answers is the same picture, so it cannot hold the answer.
  await lockIn(priya, 0);
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  const again = await request.get(meta("og:image")!, crawler);
  expect(Buffer.compare(await again.body(), await image.body())).toBe(0);

  const card = riya.page.waitForResponse(/card\.png$/);
  await lockIn(riya, 3);
  const mine = await card;
  expect(mine.status()).toBe(200);
  expect((await request.get(mine.url())).status()).toBe(401);
  const stranger = await world.person("Stranger");
  await startGroup(stranger, "Elsewhere");
  stranger.expectProblem(/status of 404/);
  expect((await stranger.page.goto(mine.url()))!.status()).toBe(404);
  expect(mine.url()).toContain(BASE);
});
