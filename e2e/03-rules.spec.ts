import { answer, button, carryOn, dialog, entries, groupOf, groupSettings, heading, linkIn, lockIn, notNow, open, openAndJoin, openStory, options, row, says, settingsOf, startGroup, streak, tab, text } from "./support/play";
import { expect, test, type Person, type World } from "./support/world";

const cast = (world: World, ...names: string[]): Promise<Person[]> => names.reduce<Promise<Person[]>>(async (all, name) => [...(await all), await world.person(name)], Promise.resolve([]));
const leave = async (who: Person, group: Awaited<ReturnType<typeof groupOf>>) => {
  await settingsOf(who, group);
  await row(who, `Leave ${group.name}`).click();
  await dialog(who).getByRole("button", { name: "Leave" }).click();
  await expect(who.page.getByRole("link", { name: "Start a group" })).toBeVisible();
};

test("R9: one swap, and a guess at the swapped question is turned away", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya] = (await cast(world, "Priya", "Arjun", "Riya")) as [Person, Person, Person];
  const group = await groupOf([priya, arjun, riya], "Swappers");
  await open(arjun, group);
  const before = await arjun.page.getByRole("heading", { level: 2 }).textContent();
  await options(riya).nth(0).click();

  await button(arjun, "Swap this question (1 left)").click();
  await expect(arjun.page.getByRole("heading", { level: 2 })).not.toHaveText(before!);
  await expect(button(arjun, /Swap this question/)).toHaveCount(0);

  // Riya's phone still shows the old question.
  riya.expectProblem(/status of 409.*\/guess/);
  const old = await riya.page.getByRole("heading", { level: 2 }).textContent();
  const refused = riya.page.waitForResponse(/\/guess$/);
  await button(riya, "Lock it in").click();
  expect((await (await refused).json()).error.code).toBe("QUESTION_CHANGED");
  await expect(riya.page.getByRole("heading", { level: 2 })).not.toHaveText(old!);
  // She has to be told why the question changed under her finger.
  await expect(riya.page.getByRole("alert").filter({ hasText: "The question was swapped" })).toBeVisible();
  await lockIn(riya, 1);
  await expect(heading(riya, "Waiting on Arjun")).toBeVisible();
});

test("R9: no swap once somebody has guessed", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya] = (await cast(world, "Priya", "Arjun", "Riya")) as [Person, Person, Person];
  const group = await groupOf([priya, arjun, riya], "Too late");
  await open(arjun, group);
  await expect(button(arjun, /Swap this question/)).toBeVisible();
  await lockIn(riya, 1);
  await expect(heading(riya, "Waiting on Arjun")).toBeVisible();
  // Arjun's phone has not heard yet, so the button is still there.
  arjun.expectProblem(/status of 409.*\/swap/);
  const question = await arjun.page.getByRole("heading", { level: 2 }).textContent();
  await button(arjun, /Swap this question/).click();
  await expect(text(arjun, "The question can't be swapped now.")).toBeVisible();
  await expect(button(arjun, /Swap this question/)).toHaveCount(0);
  await expect(arjun.page.getByRole("heading", { level: 2 })).toHaveText(question!);
});

test("R2 R3 R5: a late start opens at once for tomorrow, and revealing tonight leaves no day empty", async ({ world }) => {
  await world.at(0, "19:30");
  const [priya, arjun, riya] = (await cast(world, "Priya", "Arjun", "Riya")) as [Person, Person, Person];
  const group = await groupOf([priya, arjun, riya], "Night owls");
  // Less than two hours to 9 pm: due tomorrow, but open now.
  await expect(options(riya).nth(0)).toBeEnabled();
  await open(arjun, group);
  await answer(arjun, { choice: 0, say: "text", text: "Always" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible();
  await button(arjun, "Copy message").click();
  expect(await arjun.page.evaluate(() => navigator.clipboard.readText())).toContain(`?d=${world.date(1)}`);

  // 9 pm tonight is not its reveal time.
  await world.at(0, "21:30");
  await open(priya, group);
  await lockIn(priya, 0);
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  await lockIn(riya, 1);
  await expect(heading(riya, "Arjun's pick is in!")).toBeVisible();
  await expect(streak(riya)).toHaveText("1");
  await expect(text(riya, "Tomorrow: you're on the spot")).toBeVisible();

  // Tomorrow is a normal day, and the streak goes on.
  await world.at(1, "09:00");
  // Riya watched the reveal last night, so the morning starts with today (D32).
  await open(riya, group);
  await expect(heading(riya, "You're up!")).toBeVisible();
  await answer(riya, { choice: 0, say: "text", text: "Still me" });
  await expect(heading(riya, "Saved. Now make them guess.")).toBeVisible();
  for (const who of [priya, arjun]) {
    await open(who, group);
    await carryOn(who);
    await lockIn(who, 0);
  }
  await expect(heading(arjun, "Too easy, Riya!")).toBeVisible();
  await expect(streak(arjun)).toHaveText("2");
});

test("R4: the next round's guessing is closed until 8 am, and its spotlight may answer the night before", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya] = (await cast(world, "Priya", "Arjun", "Riya")) as [Person, Person, Person];
  const group = await groupOf([priya, arjun, riya], "Early birds");
  await open(arjun, group);
  await answer(arjun, { choice: 0, say: "text", text: "Yes" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible();
  await lockIn(priya, 0);
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  await lockIn(riya, 0);
  await expect(heading(riya, "Too easy, Arjun!")).toBeVisible();

  // Riya answers tonight, for tomorrow.
  await button(riya, "You're up. Go").click();
  await answer(riya, { choice: 1, say: "text", text: "Tonight" });
  await expect(heading(riya, "Saved. Now make them guess.")).toBeVisible();

  // A new visitor joins at night. Nobody else can guess yet, and the button says when.
  const sam = await world.person("Sam");
  await openAndJoin(sam, group);
  // The last reveal is what there is to see until morning.
  await expect(heading(sam, "Too easy, Arjun!")).toBeVisible();
  await expect(button(sam, "See today's")).toHaveCount(0);
  await world.at(1, "08:00");
  await open(sam, group);
  await carryOn(sam);
  await lockIn(sam, 1);
  await expect(heading(sam, "Waiting on 2 of them")).toBeVisible();
});

test("R14 R17: a spotlight who leaves ends the round at once, and under three the show pauses until it is three again", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya, sam] = (await cast(world, "Priya", "Arjun", "Riya", "Sam")) as [Person, Person, Person, Person];
  const group = await groupOf([priya, arjun, riya, sam], "Quitters");
  await open(arjun, group);
  await leave(arjun, group);

  await open(priya, group);
  await expect(heading(priya, "Arjun left the group")).toBeVisible();
  await expect(button(priya, /^Tease/)).toHaveCount(0);
  await expect(text(priya, "Tomorrow: Riya is on the spot")).toBeVisible();

  // Riya goes too, before her round has opened: it passes on, or stops, as only two are left.
  await open(riya, group);
  await leave(riya, group);
  await open(priya, group);
  await expect(text(priya, "The show pauses until there are 3 of you.")).toBeVisible();
  await button(priya, "Carry on").click();
  await expect(heading(priya, "1 more and the show starts")).toBeVisible();

  const dev = await world.person("Dev");
  await openAndJoin(dev, group);
  await open(sam, group);
  await expect(text(sam, /Sam is on the spot|you.re on the spot|You.re up/i).first()).toBeVisible();
});

test("R14: removing the spotlight ends the round at once too", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya, sam] = (await cast(world, "Priya", "Arjun", "Riya", "Sam")) as [Person, Person, Person, Person];
  const group = await groupOf([priya, arjun, riya, sam], "Bouncers");
  await open(priya, group);
  await groupSettings(priya, group);
  arjun.expectProblem(/status of 40[34].*\/groups\//);
  await button(priya, "Remove Arjun").click();
  await dialog(priya).getByRole("button", { name: "Remove", exact: true }).click();
  await expect(dialog(priya)).toContainText("The old link stopped working.");
  await riya.page.goto(`/groups/${group.id}`);
  await expect(heading(riya, "Arjun left the group")).toBeVisible();
  await expect(text(riya, "Tomorrow: you're on the spot")).toBeVisible();
});

test("R16 R18: after five idle days one round has finished, one is waiting, and the streak is gone", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya] = (await cast(world, "Priya", "Arjun", "Riya")) as [Person, Person, Person];
  const group = await groupOf([priya, arjun, riya], "Holidaymakers");
  await open(arjun, group);
  await answer(arjun, { choice: 0, say: "text", text: "Yes" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible();
  await lockIn(priya, 0);
  await expect(heading(priya, "Waiting on Riya")).toBeVisible();
  await lockIn(riya, 0);
  await expect(streak(riya)).toHaveText("1");

  await world.at(6, "12:00");
  // Two phones open the link at the same moment.
  await Promise.all([open(priya, group), open(arjun, group)]);
  await expect(heading(priya, "Riya never showed up")).toBeVisible();
  await expect(heading(arjun, "Riya never showed up")).toBeVisible();
  await expect(streak(priya)).toHaveText("0");
  await expect(text(priya, "No points for that one, and the streak starts over. Fresh stage next round.")).toBeVisible();
  await expect(text(priya, "Today: you're on the spot")).toBeVisible();
  await tab(priya, "Story").click();
  // Riya's skipped day, Arjun's day, and the host's first answer. The empty days are not filled in.
  await expect(entries(priya)).toHaveCount(3);
});

test("R18: two last guesses at the same moment reveal the round once", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya] = (await cast(world, "Priya", "Arjun", "Riya")) as [Person, Person, Person];
  const group = await groupOf([priya, arjun, riya], "Photo finish");
  await open(arjun, group);
  await answer(arjun, { choice: 2, say: "text", text: "Yes" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible();
  await options(priya).nth(2).click();
  await options(riya).nth(2).click();
  await Promise.all([button(priya, "Lock it in").click(), button(riya, "Lock it in").click()]);
  await open(priya, group);
  await open(riya, group);
  await expect(heading(priya, "Too easy, Arjun!")).toBeVisible();
  await expect(text(riya, "You +1 (1 total)")).toBeVisible();
  await expect(streak(riya)).toHaveText("1");
  await tab(priya, "Story").click();
  await expect(entries(priya)).toHaveCount(2);
});

test("R19 R20: the host renames, moves the reveal to 6 pm from the next round, removes someone; leaving hands over", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya, sam, neha] = (await cast(world, "Priya", "Arjun", "Riya", "Sam", "Neha")) as [Person, Person, Person, Person, Person];
  const group = await groupOf([priya, arjun, riya, sam, neha], "Old name");

  await groupSettings(priya, group);
  await expect(priya.page.getByRole("radio", { name: "9 pm" })).toBeChecked();
  await expect(priya.page.getByRole("radio")).toHaveCount(6);
  await priya.page.getByLabel("Group name").fill("New name");
  await priya.page.getByRole("radio", { name: "6 pm" }).check();
  await button(priya, "Save").click();
  await expect(button(priya, "Delete my account")).toBeVisible();
  await expect(row(priya, "Leave New name")).toBeVisible();
  group.name = "New name";

  // This round still reveals at 9.
  await open(riya, group);
  await expect(button(riya, /^New name/)).toBeVisible();
  await expect(text(riya, /or at 9 pm\./)).toBeVisible();

  // Only the host sees the controls.
  await settingsOf(riya, group);
  await expect(row(riya, "Leave New name")).toBeVisible();
  await expect(riya.page.getByText("Group settings")).toHaveCount(0);
  await riya.page.goto(`/groups/${group.id}/settings`);
  await expect(heading(riya, "Host only")).toBeVisible();

  // Remove Neha: they can read nothing any more.
  await expect(heading(neha, "Arjun's on the spot")).toBeVisible();
  neha.expectProblem(/status of 40[34].*\/groups\//); // their open page keeps asking
  await row(priya, "Group settings").click();
  await button(priya, "Remove Neha").click();
  await expect(dialog(priya)).toContainText("Remove Neha?");
  await dialog(priya).getByRole("button", { name: "Keep them" }).click();
  await expect(button(priya, "Remove Neha")).toBeVisible();
  await button(priya, "Remove Neha").click();
  await dialog(priya).getByRole("button", { name: "Remove", exact: true }).click();
  // Removing somebody changes the link too, or they could walk straight back in (D28).
  await expect(dialog(priya)).toContainText("The old link stopped working.");
  await button(priya, "Share the new link").click();
  await expect.poll(() => priya.shares.length).toBe(2);
  const old = group.link;
  const fresh = linkIn(priya.lastShare().text);
  group.link = fresh.origin + fresh.pathname;
  expect(group.link).not.toBe(old);
  if (await dialog(priya).isVisible()) await button(priya, "Done").click();
  await expect(button(priya, "Remove Neha")).toHaveCount(0);
  neha.expectProblem(/status of 404.*\/api\/g\//);
  await neha.page.goto(old);
  await expect(heading(neha, "This link stopped working")).toBeVisible();
  neha.expectProblem(/status of 40[34].*\/groups\//);
  for (const path of ["", "/story", "/birthdays"]) {
    await neha.page.goto(`/groups/${group.id}${path}`);
    await expect(heading(neha, "Not your stage")).toBeVisible();
    await expect(neha.page.getByText("Arjun")).toHaveCount(0);
  }

  await world.at(0, "21:00");
  await open(riya, group);
  await expect(heading(riya, "Arjun never showed up")).toBeVisible();
  await world.at(1, "09:00");
  await open(sam, group);
  await carryOn(sam);
  await expect(text(sam, /or at 6 pm\./)).toBeVisible();
  await world.at(1, "18:00");
  await open(sam, group);
  await expect(heading(sam, "Riya never showed up")).toBeVisible();

  // The host leaves: the earliest-joined member is host now.
  await open(priya, group);
  await leave(priya, group);
  await open(arjun, group);
  await notNow(arjun);
  await settingsOf(arjun, group);
  await expect(row(arjun, "Group settings")).toBeVisible();
  await settingsOf(await (async () => (await open(riya, group), riya))(), group);
  await expect(riya.page.getByText("Group settings")).toHaveCount(0);
});

test("R21: someone who left can read nothing, and their past answers stay", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya, sam] = (await cast(world, "Priya", "Arjun", "Riya", "Sam")) as [Person, Person, Person, Person];
  const group = await groupOf([priya, arjun, riya, sam], "Leavers");
  await open(arjun, group);
  await answer(arjun, { choice: 0, say: "voice" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible({ timeout: 30_000 });
  // Sam joined after guessing opened, so nobody waits for him: he goes first.
  for (const who of [sam, priya, riya]) {
    await open(who, group);
    await lockIn(who, 0);
  }
  await expect(streak(riya)).toHaveText("1");
  await open(arjun, group);
  await leave(arjun, group);
  arjun.expectProblem(/status of 40[34].*\/groups\//);
  await arjun.page.goto(`/groups/${group.id}/story`);
  await expect(heading(arjun, "Not your stage")).toBeVisible();
  await openStory(riya, group);
  await expect(button(riya, "Play Arjun's answer")).toBeVisible();
});

test("R22: one person, two groups, and the switcher between them", async ({ world }) => {
  await world.at(0, "10:00");
  const [priya, arjun, riya, sam] = (await cast(world, "Priya", "Arjun", "Riya", "Sam")) as [Person, Person, Person, Person];
  const friends = await groupOf([priya, arjun, riya], "College idiots");
  // Same phone, second group: Priya joins Sam's, and is on the spot there.
  const cousins = await startGroup(sam, "Cousins");
  await priya.page.goto(cousins.link);
  await options(priya).nth(0).click();
  await expect(priya.page.getByLabel("Add your name to join in")).toHaveValue("Priya");
  await priya.page.getByRole("checkbox").check();
  await button(priya, "Join Cousins").click();
  await expect(heading(priya, "When's your birthday?")).toBeVisible();
  await button(priya, "Skip").click();
  await openAndJoin(await world.person("Neha"), cousins);

  await open(priya, friends);
  await expect(heading(priya, "Arjun's on the spot")).toBeVisible();
  await button(priya, /switch group/).click();
  const sheet = dialog(priya);
  await expect(sheet.getByRole("button", { name: /College idiots/ })).toHaveAttribute("aria-current", "true");
  await expect(sheet.getByRole("button", { name: /College idiots/ })).toContainText(says("0-day streak. Arjun's on the spot."));
  await expect(sheet.getByRole("button", { name: /Cousins/ })).toContainText(says("0-day streak. You're up."));
  await sheet.getByRole("button", { name: /Cousins/ }).click();
  await priya.page.waitForURL(`**/groups/${cousins.id}`);
  await expect(heading(priya, "You're up!")).toBeVisible();
  // The front door goes back to the group used last.
  await priya.page.goto("/");
  await priya.page.waitForURL(`**/groups/${cousins.id}`);
});

test("O2: the group keeps the host's timezone, wherever a member is", async ({ world }) => {
  // 20:30 in New York is 06:00 the next day in India (UTC-4 in July). For the group, 9 pm is half an hour away, so it is due tomorrow.
  world.from("2019-07-10");
  await world.at(0, "20:30", "-04:00");
  const priya = await world.person("Priya", { context: { timezoneId: "America/New_York" } });
  const arjun = await world.person("Arjun");
  const riya = await world.person("Riya");
  const group = await groupOf([priya, arjun, riya], "New Yorkers");
  await open(arjun, group);
  await answer(arjun, { choice: 0, say: "text", text: "Hello" });
  await expect(text(arjun, "Reveals when everyone has guessed, or at 9 pm.")).toBeVisible();
  await world.at(1, "20:59", "-04:00");
  await open(riya, group);
  await expect(heading(riya, "Arjun's on the spot")).toBeVisible();
  await world.at(1, "21:00", "-04:00");
  await open(riya, group);
  await expect(heading(riya, "Nobody guessed!")).toBeVisible();
});
