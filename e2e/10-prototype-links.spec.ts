import { devices } from "@playwright/test";
import type { GroupList, MeResult } from "../src/contract/api";
import { answer, button, dialog, entries, fillCreate, groupIdIn, groupOf, heading, linkIn, lockIn, open, openAndJoin, options, recordTake, row, startGroup, tab, text, type Group } from "./support/play";
import { expect, test, type Person } from "./support/world";

// U9: every tap link on the page "Version 1" of design/spotlight.figcraft, by journey.
//
// Five links are not followed as drawn, each because drawing it would break a rule (DECISIONS.md D39);
// what the app does instead is what is checked:
//   05 Back → 04      Back drops the take and returns to the question (03): it never starts the microphone
//   06 Back → 05      the answer is saved and final, so Back is the waiting room (07)
//   07 Nudge → 14     sends the nudge and stays: there is no 14 until three people are in
//   13 Back → 12      the pick is final once saved, so Back is 15
//   15 Poke → 16      sends the poke and stays: there is no 16 until the round ends
// 25's rows → 14 and 12 are proved by the R22 test in 03-rules.spec.ts, 20 → 21 → 20 by 07-birthdays.spec.ts.

/** A browser inside a chat app, where screen 11 offers the link instead of another try. */
const IN_APP = `${devices["Pixel 7"].userAgent.replace("Pixel 7)", "Pixel 7; wv)")} WhatsApp/2.26`;
const COPIED = "Link copied. Paste it in your browser";

test("U9 row 1: start a group, and mic blocked", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya", { mic: false });
  const { page } = priya;
  await page.goto("/");
  await page.getByRole("link", { name: "Start a group" }).click(); // 01 → 02
  await expect(heading(priya, "Who's your crew?")).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click(); // 02 → 01
  await expect(heading(priya, /Think you know/)).toBeVisible();
  await page.getByRole("link", { name: "Start a group" }).click();
  await fillCreate(priya, "College idiots");
  await button(priya, "Continue").click(); // 02 → 03
  await expect(button(priya, "Record your answer")).toBeVisible();
  await options(priya).nth(0).click();

  await button(priya, "Record your answer").click(); // → 11, as the mic is blocked
  await expect(heading(priya, "This app is covering my ears")).toBeVisible();
  await button(priya, "Back").click(); // 11 → 03
  await expect(options(priya)).toHaveCount(4);
  await button(priya, "Record your answer").click();
  await button(priya, "Type my answer instead").click(); // 11 → (typing) → 06
  await expect(page.getByLabel("Say why")).toBeVisible();
  await button(priya, "Use the mic instead").click();

  await priya.context.grantPermissions(["microphone", "clipboard-read", "clipboard-write"]);
  await button(priya, "Record your answer").click(); // 03 → 04
  await expect(heading(priya, "Spill it.")).toBeVisible();
  await button(priya, "Back").click(); // 04 → 03
  await expect(options(priya)).toHaveCount(4);
  await recordTake(priya); // 03 → 04 → 05
  await button(priya, "Record again").click(); // 05 → 04
  await expect(heading(priya, "Spill it.")).toBeVisible();
  await page.waitForTimeout(1300);
  await button(priya, "Stop recording").click(); // 04 → 05
  await expect(heading(priya, "Happy with that?")).toBeVisible();
  await button(priya, "Back").click(); // 05 → 03
  await expect(options(priya)).toHaveCount(4);
  await recordTake(priya);
  await button(priya, "Use this one").click(); // 05 → 06
  await expect(heading(priya, "Now make them sweat")).toBeVisible({ timeout: 30_000 });
  await button(priya, "Back").click(); // 06 → 07
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
  await button(priya, /switch group/).click(); // 07 → 25
  await expect(dialog(priya)).toContainText("Your groups");
  await dialog(priya).getByRole("link", { name: "Start a new group" }).click(); // 25 → 02
  await expect(heading(priya, "Who's your crew?")).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "Settings" }).click(); // 07 → 22
  await expect(button(priya, "Delete my account")).toBeVisible();
});

test("U9 row 1: after sharing or copying the link, the waiting room is next", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await startGroup(priya, "College idiots");
  await expect(heading(priya, "2 more and the show starts"), "06 Share to WhatsApp → 07").toBeVisible();
  const shared = linkIn(priya.lastShare().text).href;

  await priya.page.goto("/new");
  await priya.page.getByLabel("Group name").fill("Cousins");
  await priya.page.getByRole("checkbox").check();
  await button(priya, "Continue").click();
  await answer(priya, { choice: 0, say: "text", text: "Yes" });
  await button(priya, "Copy link").click();
  await expect(button(priya, "Link copied")).toBeVisible();
  const copied = await priya.page.evaluate(() => navigator.clipboard.readText());
  await expect(heading(priya, "2 more and the show starts"), "06 Copy link → 07").toBeVisible();
  expect(new URL(copied).search).toBe(new URL(shared).search);
  expect(new URL(copied).pathname).not.toBe(new URL(shared).pathname);
});
test("U9 row 1: the seats on 06 lead to 07 too", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await priya.page.goto("/new");
  await fillCreate(priya, "College idiots");
  await button(priya, "Continue").click();
  await answer(priya, { choice: 0, say: "text", text: "Yes" });
  await button(priya, "2 more friends and the game starts").click();
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
});

test("U9 row 2: open a friend's link", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "College idiots");
  const arjun = await world.person("Arjun");
  const { page } = arjun;
  await page.goto(group.link);
  await options(arjun).nth(0).click(); // 08 → 09
  await expect(page.getByLabel("Add your name to join in")).toBeVisible();
  await button(arjun, "This is you. Tap to change.").click(); // 09 → 23
  await expect(heading(arjun, "Pick your look")).toBeVisible();
  await button(arjun, "Back").click();
  await expect(page.getByLabel("Add your name to join in")).toBeVisible();
  await page.getByRole("link", { name: "Start my own group" }).click(); // 09 → 02
  await expect(heading(arjun, "Who's your crew?")).toBeVisible();
  await page.goBack();
  await page.getByLabel("Add your name to join in").fill("Arjun");
  await page.getByRole("checkbox").check();
  await button(arjun, "Join College idiots").click(); // 09 → 10
  await expect(heading(arjun, "When's your birthday?")).toBeVisible();
  await button(arjun, "Save").click(); // 10 → 07
  await expect(heading(arjun, "1 more and the show starts")).toBeVisible();
});

/** The tab bar, the switcher and the settings button, which 12, 14–18 and 20 all have. */
async function frame(who: Person, group: Group, from: string): Promise<void> {
  const here = who.page.url();
  for (const [name, title, path] of [["Story", "The group's story", "/story"], ["Birthdays", "Birthdays", "/birthdays"], ["Today", null, ""]] as const) {
    await who.page.goto(here);
    await tab(who, name).click();
    await expect(who.page, `${from} ${name} tab`).toHaveURL(new RegExp(`/groups/${group.id}${path}$`));
    if (title) await expect(heading(who, title)).toBeVisible();
  }
  await who.page.goto(here);
  await button(who, /switch group/).click();
  await expect(dialog(who), `${from} group switcher`).toContainText("Your groups");
  await dialog(who).getByRole("button", { name: "Cancel" }).click();
  await expect(who.page).toHaveURL(here);
  await who.page.getByRole("link", { name: "Settings" }).click();
  await expect(button(who, "Delete my account"), `${from} settings`).toBeVisible();
  await who.page.getByRole("link", { name: "Back" }).click(); // 22 → today
  await expect(who.page).toHaveURL(new RegExp(`/groups/${group.id}$`));
  await who.page.goto(here);
}

test("U9 rows 3 and 4: a day, the story and birthdays", async ({ world }) => {
  test.setTimeout(300_000);
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const [priya, arjun, riya] = people as [Person, Person, Person];
  const group = await groupOf(people, "College idiots");
  await riya.page.goto(`/me/birthday?next=/groups/${group.id}`);
  for (const [label, steps] of [["day", world.dayMonth(6).day - 1], ["month", world.dayMonth(6).month - 1]] as const) for (let i = 0; i < steps; i++) await button(riya, `Next ${label}`).click();
  await button(riya, "Save").click();
  await riya.page.waitForURL(`**/groups/${group.id}`);

  await open(arjun, group);
  await expect(heading(arjun, "You're up!")).toBeVisible();
  await frame(arjun, group, "12");
  await open(priya, group);
  await frame(priya, group, "14");
  await answer(arjun, { choice: 1, say: "voice" }); // 12 → 04 → 05 → 13
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible({ timeout: 30_000 });
  await button(arjun, "Back").click(); // 13 → 15
  await expect(heading(arjun, "Waiting on 2 of them")).toBeVisible();
  await lockIn(priya, 1); // 14 → 15
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  await frame(priya, group, "15");
  await priya.page.getByRole("link", { name: /Riya.s birthday/ }).click(); // 15 → 20
  await expect(heading(priya, "Birthdays")).toBeVisible();
  await frame(priya, group, "20");
  await priya.page.getByRole("link", { name: /You haven.t added yours/ }).click(); // 20 → 10
  await expect(heading(priya, "When's your birthday?")).toBeVisible();
  await button(priya, "Back").click();
  await expect(heading(priya, "Birthdays")).toBeVisible();

  await lockIn(riya, 1); // last guess → 16
  await expect(heading(riya, "Too easy, Arjun!")).toBeVisible();
  await frame(riya, group, "16");
  await riya.page.waitForLoadState("networkidle"); // the card has to be here before the tap
  await button(riya, "Post the reveal to your group").click(); // 16 → 18, once it says who posted
  await expect(text(riya, "You posted it")).toBeInViewport();
  await riya.page.waitForURL("**/story");
  await expect(heading(riya, "The group's story")).toBeVisible();
  await frame(riya, group, "18");
  await entries(riya).nth(0).getByRole("button", { name: /^Options for/ }).click(); // 18 → 19
  await dialog(riya).getByRole("button", { name: "Cancel" }).click(); // 19 → 18
  await expect(dialog(riya)).toHaveCount(0);
  await entries(riya).nth(0).getByRole("button", { name: /^Options for/ }).click();
  await dialog(riya).getByRole("button", { name: /Report this clip/ }).click(); // 19 → 18
  await expect(dialog(riya)).toHaveCount(0);
  await expect(heading(riya, "The group's story")).toBeVisible();
  await open(priya, group);
  await tab(priya, "Story").click();
  await entries(priya).nth(0).getByRole("button", { name: /^Options for/ }).click();
  await dialog(priya).getByRole("button", { name: /Remove for everyone/ }).click(); // 19 → 28
  await expect(dialog(priya)).toContainText("Remove for everyone?");
  await dialog(priya).getByRole("button", { name: "Keep it" }).click();
  await open(arjun, group);
  await tab(arjun, "Story").click();
  await entries(arjun).nth(0).getByRole("button", { name: /^Options for/ }).click();
  await dialog(arjun).getByRole("button", { name: /Delete my recording/ }).click(); // 19 → 28
  await expect(dialog(arjun)).toContainText("Delete this recording?");

  await world.at(1, "21:00");
  await open(priya, group);
  await expect(heading(priya, "Riya never showed up")).toBeVisible();
  await frame(priya, group, "17");
  await priya.page.getByRole("link", { name: "Open your story" }).click(); // 17 → 18
  await expect(heading(priya, "The group's story")).toBeVisible();
});

for (const [label, tap] of [["Post to your group", "Post to your group"], ["Copy message", "Copy message"]] as const) {
  test(`U9 row 3: 13 "${label}" → 15`, async ({ world }) => {
    await world.at(0, "10:00");
    const people = [];
    for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
    const arjun = people[1]!;
    const group = await groupOf(people, "College idiots");
    await open(arjun, group);
    await answer(arjun, { choice: 1, say: "text", text: "Yes" });
    await button(arjun, tap).click();
    await expect(heading(arjun, "Waiting on 2 of them")).toBeVisible();
  });
}

test('U9 row 3: 17 "Tease" → 18', async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const group = await groupOf(people, "College idiots");
  await world.at(0, "21:00");
  await open(people[0]!, group);
  await button(people[0]!, "Tease Arjun").click();
  await expect(heading(people[0]!, "The group's story")).toBeVisible();
});

test("U9 row 5: account and group", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const sam = await world.person("Sam");
  const group = await startGroup(priya, "College idiots", { choice: 0, say: "voice" });
  await openAndJoin(sam, group);
  await open(priya, group);
  await priya.page.getByRole("link", { name: "Settings" }).click();
  const settings = button(priya, "Delete my account");
  const back = () => priya.page.getByRole("link", { name: "Back" }).or(button(priya, "Back")).click();
  for (const [title, there] of [
    ["My character", heading(priya, "Pick your look")],
    ["Birthday", heading(priya, "When's your birthday?")],
    ["Save my account", heading(priya, "Keep your seat")],
    ["My recordings", heading(priya, "Your voice notes")],
  ] as const) {
    await row(priya, title).click();
    await expect(there, `22 ${title}`).toBeVisible();
    await back();
    await expect(settings, `${title} back → 22`).toBeVisible();
  }
  await row(priya, "My character").click();
  await button(priya, "Save").click(); // 23 → 22
  await expect(settings).toBeVisible();
  await row(priya, "My recordings").click();
  await button(priya, /^Delete recording/).click(); // 27 → 28
  await expect(dialog(priya)).toContainText("Delete this recording?");
  await button(priya, "Keep it").click();
  await back();
  await row(priya, "Leave College idiots").click(); // 22 → 28
  await expect(dialog(priya)).toContainText("Leave College idiots?");
  await button(priya, "Stay").click();
  await row(priya, "Group settings").click(); // 22 → 24
  await button(priya, "Remove Sam").click(); // 24 → 28
  await expect(dialog(priya)).toContainText("Remove Sam?");
  await button(priya, "Keep them").click();
  await button(priya, "Make a new group link").click(); // 24 → 28
  await expect(dialog(priya)).toContainText("Make a new group link?");
  await button(priya, "Keep the old link").click();
  await priya.page.goto(`/me?group=${group.id}`);
  await settings.click(); // 22 → 28
  await button(priya, "Keep my account").click(); // 28 → 22
  await expect(dialog(priya)).toHaveCount(0);
  await settings.click();
  await dialog(priya).getByLabel("Type DELETE to confirm").fill("DELETE");
  await dialog(priya).getByRole("button", { name: "Delete", exact: true }).click(); // 28 → 01
  await expect(heading(priya, /Think you know/)).toBeVisible();
});

for (const how of ["Back", "Save"] as const) {
  test(`U9 row 5: 24 "${how}" → 22`, async ({ world }) => {
    await world.at(0, "10:00");
    const priya = await world.person("Priya");
    const group = await startGroup(priya, "College idiots");
    await priya.page.goto(`/me?group=${group.id}`);
    await row(priya, "Group settings").click();
    await expect(button(priya, "Make a new group link")).toBeVisible();
    await priya.page.getByRole(how === "Back" ? "link" : "button", { name: how, exact: true }).click();
    await expect(button(priya, "Delete my account")).toBeVisible();
  });
}

test("U9 row 1: 03 Back → 02, filled in; Continue saves the changes and returns to 03, with still one group", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const { page } = priya;
  const field = { name: page.getByLabel("Your name"), group: page.getByLabel("Group name") };
  const look = (name: string) => page.getByRole("radio", { name, exact: true });
  const groups = async () => ((await (await page.request.get("/api/groups")).json()) as GroupList).groups.map((g) => g.name);
  const record = button(priya, "Record your answer");

  await page.goto("/");
  await page.getByRole("link", { name: "Start a group" }).click();
  await fillCreate(priya, "College idiots");
  await button(priya, "Continue").click();
  await expect(record).toBeVisible();
  const groupId = groupIdIn(page.url());
  await page.goBack(); // the phone's own back button must not land on an empty form
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
  await button(priya, "Record your first answer").click();
  await options(priya).nth(2).click();

  await button(priya, "Back").click(); // 03 → 02
  await expect(heading(priya, "Who's your crew?")).toBeVisible();
  for (const again of [false, true]) {
    if (again) await page.reload();
    await expect(field.name).toHaveValue("Priya");
    await expect(field.group).toHaveValue("College idiots");
    await expect(look("Yellow")).toBeChecked();
    await expect(look("tuft")).toBeChecked();
    await expect(page.getByRole("checkbox")).toBeChecked();
  }
  await field.name.fill("Priyanka");
  await field.group.fill("College chaos");
  await look("Mint").check();
  await look("cap").check();
  await button(priya, "Continue").click(); // 02 → 03
  await expect(record).toBeVisible();
  await expect(options(priya).nth(2), "the pick made before going back").toHaveAttribute("aria-pressed", "true");
  expect(await groups()).toEqual(["College chaos"]);
  const me = (await (await page.request.get("/api/me")).json()) as MeResult;
  expect(me.player).toMatchObject({ name: "Priyanka", colour: "good", accessory: "cap" });

  await button(priya, "Back").click();
  await expect(field.group).toHaveValue("College chaos");
  await expect(look("Mint")).toBeChecked();
  await page.getByRole("link", { name: "Back" }).click(); // 02 → 01, which takes a member on to today
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
  await expect(text(priya, "Priyanka")).toBeVisible();

  // The same address later, by someone with nothing left to set up, is just today.
  await button(priya, "Record your first answer").click();
  await answer(priya, { choice: 0, say: "text", text: "Yes" });
  await expect(heading(priya, "Now make them sweat")).toBeVisible();
  await page.goto(`/groups/${groupId}?setup=group`);
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
  await expect(field.group).toHaveCount(0);
  const arjun = await world.person("Arjun");
  await openAndJoin(arjun, { name: "College chaos", id: groupId, token: "", link: ((await (await page.request.get("/api/groups")).json()) as GroupList).groups.map((g) => `/g/${g.token}`)[0]! });
  await arjun.page.goto(`/groups/${groupId}?setup=group`);
  await expect(heading(arjun, "1 more and the show starts")).toBeVisible();
  await expect(arjun.page.getByLabel("Group name")).toHaveCount(0);
});

test("U9 row 1: 11 Copy link → the question it came from, 03 or 12, saying the link is copied", async ({ world }) => {
  await world.at(0, "10:00");
  const inChat = { mic: false, context: { userAgent: IN_APP } };
  const priya = await world.person("Priya", inChat);
  const arjun = await world.person("Arjun", inChat);
  const riya = await world.person("Riya");
  const group = await groupOf([priya, arjun, riya], "College idiots");

  const blockedThenCopy = async (who: Person) => {
    await options(who).nth(1).click();
    await button(who, "Record your answer").click(); // → 11
    await expect(heading(who, "This app is covering my ears")).toBeVisible();
    await button(who, "Copy link, open in browser").click();
    await expect(heading(who, "This app is covering my ears")).toHaveCount(0);
    await expect(text(who, COPIED)).toBeInViewport();
    await expect(options(who).nth(1), "the pick is kept").toHaveAttribute("aria-pressed", "true");
    expect(await who.page.evaluate(() => navigator.clipboard.readText())).toContain("/g/");
  };

  await open(arjun, group);
  await blockedThenCopy(arjun); // 11 → 12
  await expect(heading(arjun, "You're up!")).toBeVisible();
  expect(await arjun.page.evaluate(() => navigator.clipboard.readText())).toContain(group.token);
  await button(arjun, "Type it instead").click();
  await expect(text(arjun, COPIED)).toHaveCount(0);

  await priya.page.goto("/new");
  await priya.page.getByLabel("Group name").fill("Cousins");
  await priya.page.getByRole("checkbox").check();
  await button(priya, "Continue").click();
  await blockedThenCopy(priya); // 11 → 03
  await expect(button(priya, "Record your answer")).toBeVisible();
});

test("U9 row 3: 16 stays put when the share is closed without sending", async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const [priya, arjun, riya] = people as [Person, Person, Person];
  const group = await groupOf(people, "College idiots");
  await open(arjun, group);
  await answer(arjun, { choice: 1, say: "text", text: "Yes" });
  await lockIn(priya, 1);
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  await lockIn(riya, 1);
  await expect(heading(riya, "Too easy, Arjun!")).toBeVisible();
  await riya.page.waitForLoadState("networkidle");
  await riya.page.evaluate(() => {
    const closed = async () => {
      throw new DOMException("The share sheet was closed", "AbortError");
    };
    Object.defineProperty(navigator, "share", { get: () => closed, configurable: true });
  });
  await button(riya, "Post the reveal to your group").click();
  await riya.page.waitForTimeout(1500); // longer than the moment a sent post takes to move on
  await expect(text(riya, "Not posted yet. Be the one.")).toBeVisible();
  await expect(button(riya, "Post the reveal to your group")).toBeEnabled();
  expect(new URL(riya.page.url()).pathname).toBe(`/groups/${group.id}`);
});

test("U9 row 3: 16 cannot be tapped a second time while a sent post is still being recorded", async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const [priya, arjun, riya] = people as [Person, Person, Person];
  const group = await groupOf(people, "College idiots");
  await open(arjun, group);
  await answer(arjun, { choice: 1, say: "text", text: "Yes" });
  await lockIn(priya, 1);
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  await lockIn(riya, 1);
  await expect(heading(riya, "Too easy, Arjun!")).toBeVisible();
  await riya.page.waitForLoadState("networkidle");
  // A slow connection: the server does not answer until the test says so.
  let answerNow = () => {};
  const held = new Promise<void>((resolve) => (answerNow = resolve));
  await riya.context.route("**/api/rounds/*/posted", async (route) => {
    await held;
    await route.continue();
  });
  await button(riya, "Post the reveal to your group").click();
  await expect.poll(() => riya.shares.length).toBe(1); // the sheet has closed; the server has not answered
  await expect(button(riya, "Posting…")).toBeDisabled();
  answerNow();
  await expect(text(riya, "You posted it")).toBeVisible();
  await riya.page.waitForURL("**/story");
  expect(riya.shares).toHaveLength(1);
});

test('U9 row 3: 17 "Tease" cannot be tapped a second time while it is being recorded, and a closed share re-enables it', async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const [priya] = people as [Person, Person, Person];
  const group = await groupOf(people, "College idiots");
  await world.at(0, "21:00");
  await open(priya, group);
  await priya.page.waitForLoadState("networkidle");
  // The first share sheet is closed without sending; the next one sends.
  await priya.page.evaluate(() => {
    const send = navigator.share.bind(navigator);
    let closed = false;
    const share = (data: ShareData) => {
      if (closed) return send(data);
      closed = true;
      return Promise.reject(new DOMException("The share sheet was closed", "AbortError"));
    };
    Object.defineProperty(navigator, "share", { get: () => share, configurable: true });
  });
  let answerNow = () => {};
  const held = new Promise<void>((resolve) => (answerNow = resolve));
  await priya.context.route("**/api/rounds/*/posted", async (route) => {
    await held;
    await route.continue();
  });
  const before = priya.shares.length;
  await button(priya, "Tease Arjun").click();
  await expect(button(priya, "Tease Arjun")).toBeEnabled();
  await button(priya, "Tease Arjun").click();
  await expect.poll(() => priya.shares.length).toBe(before + 1); // the sheet has closed; the server has not answered
  await expect(button(priya, "Posting…")).toBeDisabled();
  answerNow();
  await expect(heading(priya, "The group's story")).toBeVisible();
  expect(priya.shares).toHaveLength(before + 1);
});
