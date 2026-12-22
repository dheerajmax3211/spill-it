import postgres from "postgres";
import { localEnv } from "./support/env";
import { codeFor, newAddress } from "./support/mail";
import { answer, button, dialog, entries, groupOf, groupSettings, guessTeaser, heading, join, lockIn, open, openAndJoin, openStory, pickBirthday, row, says, seatLink, settingsOf, startGroup, text } from "./support/play";
import { expect, test, type Person } from "./support/world";

type Four = [Person, Person, Person, Person];

test("O14: a seat link moves the seat once, points and all, and the duplicate goes", async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya", "Sam"]) people.push(await world.person(name));
  const [priya, arjun, riya, sam] = people as Four;
  const group = await groupOf(people, "Seat movers");
  // Riya earns a point first.
  await open(arjun, group);
  await answer(arjun, { choice: 1, say: "text", text: "Yes" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible();
  for (const who of [priya, sam, riya]) {
    await open(who, group);
    await lockIn(who, 1);
  }
  await expect(text(riya, "You +1 (1 total)")).toBeVisible();

  // Her new phone knows nothing, so she joined again by mistake.
  const newPhone = await world.person("Riya again");
  await openAndJoin(newPhone, group);

  await open(priya, group);
  await groupSettings(priya, group);
  await expect(button(priya, "Remove Riya again")).toBeVisible();
  const link = await seatLink(priya, "Riya");
  expect(priya.lastShare().text).toMatch(says("Riya, here's your seat in Seat movers. It works once, for 24 hours."));

  // Opened by the wrong person, it takes nobody's seat and is not used up.
  await arjun.page.goto(link);
  await expect(heading(arjun, "This is Riya's seat")).toBeVisible();
  await expect(arjun.page.getByRole("button")).toHaveCount(0);
  await open(arjun, group);
  await expect(heading(arjun, /Arjun/).first().or(text(arjun, "Tomorrow: Riya is on the spot")).first()).toBeVisible();

  // Opening the page alone does not use the link: link previewers do that.
  await newPhone.page.goto(link);
  await expect(heading(newPhone, "Are you Riya?")).toBeVisible();
  await expect(text(newPhone, "This browser is also in Seat movers as Riya again. That second seat is removed.")).toBeVisible();
  await newPhone.page.reload();
  await button(newPhone, "Yes, I'm Riya").click();
  await newPhone.page.waitForURL(`**/groups/${group.id}`);
  await expect(text(newPhone, "You +1 (1 total)")).toBeVisible();
  await expect(text(newPhone, "Tomorrow: you're on the spot")).toBeVisible();

  await priya.page.reload();
  await expect(button(priya, /^Remove Riya$/)).toBeVisible();
  await expect(button(priya, "Remove Riya again")).toHaveCount(0);
  await expect(button(priya, /^Remove /)).toHaveCount(3);

  // The old phone has lost the seat.
  riya.expectProblem(/status of 40[134]/);
  await riya.page.goto(`/groups/${group.id}`);
  await expect(heading(riya, /We don.t know you here|Not your stage/)).toBeVisible();

  // And the link is spent.
  const thief = await world.person("Thief");
  thief.expectProblem(/status of 410/);
  await thief.page.goto(link);
  await expect(heading(thief, "That seat link is spent")).toBeVisible();
});

test("O14: a seat link works for 24 hours, on a browser with no seat at all", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const arjun = await world.person("Arjun");
  const group = await startGroup(priya, "Slow movers");
  await openAndJoin(arjun, group);
  await open(priya, group);
  await groupSettings(priya, group);
  const early = await seatLink(priya, "Arjun");

  await world.at(1, "09:55");
  const phone = await world.person("Arjun's phone");
  await phone.page.goto(early);
  await button(phone, "Yes, I'm Arjun").click();
  await expect(heading(phone, "1 more and the show starts")).toBeVisible();

  // The next one lies unopened for just over a day.
  await priya.page.reload();
  const late = await seatLink(priya, "Arjun");
  await world.at(2, "10:00");
  const laptop = await world.person("Arjun's laptop");
  laptop.expectProblem(/status of 410/);
  await laptop.page.goto(late);
  await expect(heading(laptop, "That seat link is spent")).toBeVisible();
});

test("O15: an email and a 6-digit code bring the same seat back on another browser", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Keepers");
  await open(priya, group);
  await settingsOf(priya, group);
  await expect(row(priya, "Save my account")).toContainText("Add an email so you keep your seat");
  await row(priya, "Save my account").click();
  const address = newAddress("priya");
  const email = priya.page.getByLabel("Email");
  await email.fill("not an email");
  await button(priya, "Send me a code").click();
  await expect(text(priya, "That doesn't look like an email address.")).toBeVisible();
  await email.fill(address);
  await button(priya, "Send me a code").click();
  await expect(heading(priya, "Check your email")).toBeVisible();
  const first = await codeFor(address);
  const box = priya.page.getByLabel("6-digit code");
  await expect(button(priya, "Confirm code")).toBeDisabled();

  priya.expectProblem(/status of 403.*\/auth\/v1\/verify/);
  await box.fill(first === "123456" ? "654321" : "123456");
  await button(priya, "Confirm code").click();
  await expect(text(priya, "That code is wrong or has expired. Send yourself a new one.")).toBeVisible();
  await box.fill(first);
  await button(priya, "Confirm code").click();
  await expect(heading(priya, "Seat saved")).toBeVisible();
  await priya.page.getByRole("link", { name: "Back to the show" }).click();
  await settingsOf(priya, group);
  await expect(row(priya, "Save my account")).toContainText(address);

  // A laptop that has never seen Spotlight. An unknown address is told so.
  const laptop = await world.person("Priya's laptop");
  await laptop.page.goto(group.link);
  await laptop.page.getByRole("link", { name: "Or sign in with your email" }).click();
  laptop.expectProblem(/status of 4\d\d.*\/auth\/v1\/(otp|verify)/);
  await laptop.page.getByLabel("Email").fill(newAddress("nobody"));
  await button(laptop, "Send me a code").click();
  await expect(text(laptop, "No seat is saved under that email.")).toBeVisible();
  await laptop.page.getByLabel("Email").fill(address.toUpperCase());
  await button(laptop, "Send me a code").click();
  await expect(heading(laptop, "Check your email")).toBeVisible();
  const second = await codeFor(address, [first]);

  // An hour passes for the mail server, which keeps its own time: make this code that old.
  const sql = postgres(localEnv().DATABASE_URL!, { max: 1 });
  try {
    await sql`update auth.users set recovery_sent_at = now() - interval '2 hours' where email = ${address}`;
  } finally {
    await sql.end();
  }
  await laptop.page.getByLabel("6-digit code").fill(second);
  await button(laptop, "Confirm code").click();
  await expect(text(laptop, "That code is wrong or has expired. Send yourself a new one.")).toBeVisible();
  await button(laptop, "Send a new code").click();
  const third = await codeFor(address, [first, second]);
  await laptop.page.getByLabel("6-digit code").fill(third);
  await button(laptop, "Confirm code").click();
  await expect(heading(laptop, "Seat saved")).toBeVisible();
  await laptop.page.getByRole("link", { name: "Back to the show" }).click();
  await laptop.page.waitForURL(`**/groups/${group.id}`);
  await settingsOf(laptop, group);
  await expect(row(laptop, "Group settings")).toBeVisible(); // still the host
  // Both browsers hold the seat.
  await open(priya, group);
  await expect(heading(priya, "2 more and the show starts")).toBeVisible();
});

test("X10 R20: deleting an account needs DELETE typed, and removes name, birthday and recordings", async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya", "Sam"]) people.push(await world.person(name));
  const [priya, arjun, riya, sam] = people as Four;
  const group = await groupOf(people, "Goodbyes");
  await settingsOf(arjun, group);
  await row(arjun, "Birthday").click();
  const soon = world.dayMonth(10);
  await pickBirthday(arjun, soon.day, soon.month);
  await button(arjun, "Save").click();
  await expect(row(arjun, "Birthday")).not.toContainText("Not added");
  await open(sam, group);
  await expect(text(sam, "Arjun's birthday is in 10 days")).toBeVisible();

  await open(arjun, group);
  await answer(arjun, { choice: 1, say: "voice" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible({ timeout: 30_000 });
  for (const who of [sam, priya, riya]) {
    await open(who, group);
    await lockIn(who, 1);
  }
  await expect(button(riya, "Play Arjun")).toBeVisible();

  await open(arjun, group);
  await settingsOf(arjun, group);
  await button(arjun, "Delete my account").click();
  const sheet = dialog(arjun);
  const confirm = sheet.getByRole("button", { name: "Delete", exact: true });
  await expect(confirm).toBeDisabled();
  await sheet.getByLabel("Type DELETE to confirm").fill("delete");
  await expect(confirm).toBeDisabled();
  await sheet.getByRole("button", { name: "Keep my account" }).click();
  await expect(sheet).toHaveCount(0);
  await button(arjun, "Delete my account").click();
  await sheet.getByLabel("Type DELETE to confirm").fill("DELETE");
  await confirm.click();
  await expect(arjun.page.getByRole("link", { name: "Start a group" })).toBeVisible();
  arjun.expectProblem(/status of 40[134]/);
  await arjun.page.goto(`/groups/${group.id}`);
  await expect(heading(arjun, "We don't know you here")).toBeVisible();

  await openStory(sam, group);
  await expect(entries(sam).nth(0)).toContainText("Deleted player");
  await expect(entries(sam).nth(0)).toContainText("Removed");
  await expect(sam.page.getByText("Arjun")).toHaveCount(0);
  await sam.page.goto(`/groups/${group.id}/birthdays`);
  await expect(text(sam, "No friend has added a birthday yet.")).toBeVisible();

  // The host deletes theirs: Riya, the earliest left, takes over, and the points stay with "Deleted player".
  await open(priya, group);
  await settingsOf(priya, group);
  await button(priya, "Delete my account").click();
  await dialog(priya).getByLabel("Type DELETE to confirm").fill("DELETE");
  await dialog(priya).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(priya.page.getByRole("link", { name: "Start a group" })).toBeVisible();
  await open(riya, group);
  await settingsOf(riya, group);
  await expect(row(riya, "Group settings")).toBeVisible();
});

test("O3 B1 22 23 27: settings change the character, the birthday and the recordings", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Tinkerers", { choice: 0, say: "voice" });
  await open(priya, group);
  await settingsOf(priya, group);

  await row(priya, "My character").click();
  await priya.page.getByRole("radio", { name: "Lime" }).check();
  await priya.page.getByRole("radio", { name: "beanie" }).check();
  await button(priya, "Save").click();
  await priya.page.waitForURL(`**/me?group=${group.id}`);
  await row(priya, "My character").click();
  await expect(priya.page.getByRole("img", { name: "Your character: Lime with beanie" })).toBeVisible();
  await button(priya, "Back").click();

  await row(priya, "Birthday").click();
  await pickBirthday(priya, 31, 2);
  await expect(text(priya, "February doesn't have a 31st.")).toBeVisible();
  await expect(button(priya, "Save")).toBeDisabled();
  await pickBirthday(priya, 29, 2);
  await button(priya, "Save").click();
  await expect(row(priya, "Birthday")).toContainText("29 February");
  await row(priya, "Birthday").click();
  await button(priya, "Remove my birthday").click();
  await expect(row(priya, "Birthday")).toContainText("Not added");

  await row(priya, "My recordings").click();
  await expect(heading(priya, "Your voice notes")).toBeVisible();
  await button(priya, /^Play your answer to/).click();
  await expect(button(priya, /^Pause your answer to/)).toBeVisible();
  await button(priya, /^Delete recording/).click();
  await dialog(priya).getByRole("button", { name: "Keep it" }).click();
  await button(priya, /^Delete recording/).click();
  await dialog(priya).getByRole("button", { name: "Delete it" }).click();
  await expect(text(priya, "Nothing on tape yet. Your turn will come.")).toBeVisible();
  await priya.page.getByRole("link", { name: "Back" }).click();
  await expect(row(priya, "My recordings")).toContainText("0 voice notes");
});

test("O13: a visitor can save a birthday straight after joining", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Cake people");
  const arjun = await world.person("Arjun");
  await arjun.page.goto(group.link);
  await guessTeaser(arjun, 0);
  await join(arjun, group);
  await pickBirthday(arjun, 12, 1);
  await button(arjun, "Save").click();
  await expect(heading(arjun, "1 more and the show starts")).toBeVisible();
  await settingsOf(arjun, group);
  await expect(row(arjun, "Birthday")).toContainText("12 January");
});

