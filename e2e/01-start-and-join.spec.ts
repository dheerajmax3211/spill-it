import type { Request } from "@playwright/test";
import { BASE } from "./support/env";
import { answer, button, dialog, fillCreate, guessTeaser, heading, join, linkIn, open, options, recordTake, startGroup } from "./support/play";
import { expect, test } from "./support/world";

const signUps = (requests: Request[]) => requests.filter((r) => /\/auth\/v1\/signup/.test(r.url()) && r.method() === "POST");

test("O1 O2 O3 O4 O5 O6 O17: a host starts a group, records, reviews, records again and invites", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const { page } = priya;
  const requests: Request[] = [];
  page.on("request", (r) => requests.push(r));

  await page.goto("/");
  await expect(heading(priya, /Think you know\s*your friends\?/)).toBeVisible();
  await page.getByRole("link", { name: "Start a group" }).click();

  // Nothing filled in: every problem is said in words, and nothing is sent.
  await button(priya, "Continue").click();
  await expect(page.getByText("Tell your friends who you are.")).toBeVisible();
  await expect(page.getByText("Your group needs a name.")).toBeVisible();
  await expect(page.getByText("You need to be 18 or older to play.")).toBeVisible();

  // 24 and 32 characters are the limits, and typing stops there.
  const name = page.getByLabel("Your name");
  const group = page.getByLabel("Group name");
  await name.pressSequentially("n".repeat(30));
  await expect(name).toHaveValue("n".repeat(24));
  await group.pressSequentially("g".repeat(40));
  await expect(group).toHaveValue("g".repeat(32));
  await name.fill("   ");
  await button(priya, "Continue").click();
  await expect(page.getByText("Tell your friends who you are.")).toBeVisible();

  // 18+ alone still blocks it.
  await name.fill("Priya");
  await group.fill("College idiots");
  await button(priya, "Continue").click();
  await expect(page.getByText("You need to be 18 or older to play.")).toBeVisible();

  await page.getByRole("radio", { name: "Pink" }).check();
  await page.getByRole("radio", { name: "headphones" }).check();
  await expect(page.getByRole("img", { name: "Your character: Pink with headphones" })).toBeVisible();
  await page.getByRole("checkbox").check();

  // No account until this tap, and then it comes from the browser.
  expect(signUps(requests)).toHaveLength(0);
  await button(priya, "Continue").click();
  await page.waitForURL(/setup=answer/);
  expect(signUps(requests)).toHaveLength(1);

  await expect(page.getByText("Anyone with your group link can guess and hear this one.")).toBeVisible();
  await expect(options(priya)).toHaveCount(4);
  await options(priya).nth(2).click();
  await expect(options(priya).nth(2)).toHaveAttribute("aria-pressed", "true");

  await recordTake(priya, 1500);
  await expect(page.getByText("0:02")).toBeVisible();
  await button(priya, "Play your answer").click();
  await expect(button(priya, "Pause your answer")).toBeVisible();
  await expect(button(priya, "Play your answer")).toBeVisible();

  await button(priya, "Record again").click();
  await expect(heading(priya, "Spill it.")).toBeVisible();
  await page.waitForTimeout(3100);
  await button(priya, "Stop recording").click();
  await expect(page.getByText("0:03")).toBeVisible();
  await button(priya, "Use this one").click();

  await expect(heading(priya, "Now make them sweat")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Pin the link in your group. Everyone plays from it.")).toBeVisible();
  await expect(page.getByText("College idiots on Spotlight")).toBeVisible();
  await button(priya, "Share to WhatsApp").click();
  await expect.poll(() => priya.shares.length).toBe(1);
  const shared = linkIn(priya.lastShare().text);
  expect(shared.searchParams.get("d")).toBe(world.date(0));
  await button(priya, "Copy link").click();
  await expect(button(priya, "Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shared.href);
  // 128 bits or more, written in base64url.
  expect(shared.pathname.split("/").pop()!.length * 6).toBeGreaterThanOrEqual(128);

  // O12: the waiting room with one member. O1: she never sees the landing page again.
  await button(priya, "2 more friends and the game starts").click();
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
  await expect(page.getByText("Host, answered")).toBeVisible();
  await expect(page.getByText("Empty seat")).toHaveCount(2);
  await page.goto("/");
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
  await expect(page).toHaveURL(/\/groups\//);
});

test("O6: without a share sheet the invite opens WhatsApp with the same words", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya", { share: "none" });
  const { page } = priya;
  await page.goto("/new");
  await fillCreate(priya, "College idiots");
  await button(priya, "Continue").click();
  await answer(priya, { choice: 0, say: "text", text: "Obviously" });
  await expect(heading(priya, "Now make them sweat")).toBeVisible();
  await button(priya, "Share to WhatsApp").click();
  await expect.poll(() => priya.whatsapp.length).toBe(1);
  const url = priya.whatsapp[0]!;
  expect(url.origin + url.pathname).toBe("https://wa.me/");
  expect(url.searchParams.get("text")).toMatch(new RegExp(`Guess the pick, then hear why: ${BASE}/g/[\\w-]{22,}\\?d=${world.date(0)}$`));
});

test("O3 O7 O8 O9 O12 O13 O16 R2: visitors guess, hear, join, and the third one starts the show", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "College idiots", { choice: 2, say: "voice", ms: 1800 });

  // ---- Arjun guesses right ----
  const arjun = await world.person("Arjun");
  const requests: Request[] = [];
  arjun.page.on("request", (r) => requests.push(r));
  await arjun.page.goto(`${group.link}?d=${world.date(0)}`);
  await expect(arjun.page.getByText("Tap your guess. No signup, no app.")).toBeVisible();
  await expect(arjun.page.getByText("Already playing? Ask your host for your seat link.")).toBeVisible();
  await expect(options(arjun)).toHaveCount(4);
  const rightText = await options(arjun).nth(2).textContent();
  expect(await guessTeaser(arjun, 2)).toBe(true);
  await expect(arjun.page.getByText(`Priya picked: ${rightText}`)).toBeVisible();
  // He hears it, still without an account.
  await button(arjun, "Play Priya").click();
  await expect(button(arjun, "Pause Priya")).toBeVisible();
  await expect.poll(() => arjun.page.evaluate(() => document.querySelector("audio")!.currentTime)).toBeGreaterThan(0.3);
  expect(signUps(requests)).toHaveLength(0);

  // A reload keeps the guess he already made.
  await arjun.page.reload();
  await expect(heading(arjun, "Nailed it!")).toBeVisible();

  await expect(arjun.page.getByRole("link", { name: "Start my own group" })).toHaveAttribute("href", "/new");
  await button(arjun, "Join College idiots").click();
  await expect(arjun.page.getByText("Tell them who you are.")).toBeVisible();
  await expect(arjun.page.getByText("You need to be 18 or older to play.")).toBeVisible();

  // Changing the character comes back here.
  await button(arjun, "This is you. Tap to change.").click();
  await expect(heading(arjun, "Pick your look")).toBeVisible();
  const looks = arjun.page.getByRole("img", { name: /^Your character: / });
  const offered = await looks.getAttribute("aria-label");
  expect(offered).not.toBe("Your character: Yellow with tuft"); // Priya's
  await arjun.page.getByRole("radio", { name: "Sky" }).check();
  await button(arjun, "Save").click();
  await expect(heading(arjun, "Nailed it!")).toBeVisible();

  await join(arjun, group);
  expect(signUps(requests)).toHaveLength(1);
  await button(arjun, "Skip").click();
  await expect(heading(arjun, "1 more and the show starts")).toBeVisible();
  await expect(arjun.page.getByText("Empty seat")).toHaveCount(1);
  await expect(arjun.page.getByText("Priya", { exact: true })).toBeVisible();
  await expect(arjun.page.getByText("Arjun", { exact: true })).toBeVisible();

  // The nudge counts who is missing.
  await button(arjun, "Nudge on WhatsApp").click();
  await expect.poll(() => arjun.shares.length).toBe(1);
  expect(arjun.lastShare().text).toContain("College idiots needs 1 more friend before the show starts.");

  // The host's waiting room catches up by itself.
  await button(priya, /more friends? and the game starts/).click();
  await expect(heading(priya, "1 more and the show starts")).toBeVisible({ timeout: 25_000 });

  // ---- Riya guesses wrong, and is the third ----
  const riya = await world.person("Riya");
  await riya.page.goto(group.link);
  const wrongText = await options(riya).nth(0).textContent();
  expect(await guessTeaser(riya, 0)).toBe(false);
  await expect(riya.page.getByText(`You said: ${wrongText}`)).toBeVisible();
  await join(riya, group);
  await button(riya, "Skip").click();
  await expect(heading(riya, "Arjun’s on the spot")).toBeVisible();
  await expect(button(riya, "Lock it in")).toBeDisabled();

  await open(arjun, group);
  await expect(heading(arjun, "You’re up!")).toBeVisible();

  // Same link, now a member: today, not the teaser. And the host is asked for an email, once.
  await open(priya, group);
  await expect(heading(priya, "Arjun’s on the spot")).toBeVisible();
  await expect(dialog(priya).getByText("Keep your seat").last()).toBeVisible();
  await expect(dialog(priya).getByRole("link", { name: "Add my email" })).toHaveAttribute("href", `/me/account?group=${group.id}`);
  await button(priya, "Not now").click();
  await priya.page.reload();
  await expect(heading(priya, "Arjun’s on the spot")).toBeVisible();
  await expect(dialog(priya)).toHaveCount(0);
});

test("O9: a forged receipt is refused, and the app recovers with a real one", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Forgers");
  const mallory = await world.person("Mallory");
  mallory.expectProblem(/status of 4\d\d.*\/join/);
  const replies: number[] = [];
  let forged = 0;
  await mallory.context.route("**/api/g/*/join", async (route) => {
    const body = route.request().postDataJSON() as { receipt?: string };
    if (forged++ === 0) {
      // Same shape, last characters changed: the signature no longer fits.
      body.receipt = body.receipt!.replace(/.{4}$/, (end) => (end === "AAAA" ? "BBBB" : "AAAA"));
    }
    const response = await route.fetch({ postData: JSON.stringify(body) });
    replies.push(response.status());
    await route.fulfill({ response });
  });
  await mallory.page.goto(group.link);
  await guessTeaser(mallory, 3);
  await join(mallory, group);
  expect(replies[0]).toBeGreaterThanOrEqual(400);
  expect(replies[0]).toBeLessThan(500);
  expect(replies.at(-1)).toBe(200);
});
