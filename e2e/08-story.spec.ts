import { answer, button, dialog, entries, groupOf, heading, lockIn, open, openStory, text, type Group } from "./support/play";
import { expect, test, type Person } from "./support/world";

type Four = [Person, Person, Person, Person];

/** Four friends and one finished day on which Arjun answered. */
async function oneDay(world: Parameters<Parameters<typeof test>[2]>[0]["world"], say: "voice" | "text"): Promise<{ group: Group; people: Four }> {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya", "Sam"]) people.push(await world.person(name));
  const [priya, arjun, riya, sam] = people as Four;
  const group = await groupOf(people, "Storytellers", { choice: 0, say: "voice" });
  await open(arjun, group);
  await answer(arjun, say === "voice" ? { choice: 1, say } : { choice: 1, say, text: "Rude words" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible({ timeout: 30_000 });
  for (const who of [sam, priya, riya]) {
    await open(who, group);
    await lockIn(who, 1);
  }
  await expect(heading(riya, "Too easy, Arjun!")).toBeVisible();
  return { group, people: people as Four };
}
const menu = (who: Person, name: string) => button(who, new RegExp(`^Options for ${name}.s answer`));
const actions = (who: Person) => dialog(who).getByRole("listitem").getByRole("button");

test("X11 18 19: a reported clip is hidden for the reporter, marked for the host, and the host can remove it for everyone", async ({ world }) => {
  const { group, people } = await oneDay(world, "voice");
  const [priya, arjun, riya, sam] = people;

  await openStory(sam, group);
  await expect(text(sam, /^2 voice notes since \w+/)).toBeVisible();
  await menu(sam, "Arjun").click();
  await expect(actions(sam)).toHaveCount(1);
  await actions(sam).filter({ hasText: "Report this clip" }).click();
  await expect(text(sam, "You reported this clip, so it's hidden from you.")).toBeVisible();
  await expect(button(sam, "Play Arjun's answer")).toHaveCount(0);
  await sam.page.reload();
  await expect(text(sam, "You reported this clip, so it's hidden from you.")).toBeVisible();
  // On today's reveal as well.
  await open(sam, group);
  await expect(text(sam, "You reported this clip, so it's hidden from you.")).toBeVisible();

  // Others still hear it and are not told, nor is its owner.
  for (const who of [riya, arjun]) {
    await openStory(who, group);
    await expect(button(who, "Play Arjun's answer")).toBeVisible();
    await expect(who.page.getByText("Reported")).toHaveCount(0);
  }
  await openStory(priya, group);
  await expect(entries(priya).filter({ hasText: "Arjun, " })).toContainText("Reported");
  await menu(priya, "Arjun").click();
  await expect(actions(priya)).toHaveText([/Report this clip/, /Remove for everyone/]);
  await actions(priya).filter({ hasText: "Remove for everyone" }).click();
  await expect(dialog(priya)).toContainText("Remove for everyone?");
  await dialog(priya).getByRole("button", { name: "Remove it" }).click();
  await expect(entries(priya).filter({ hasText: "Arjun, " })).toContainText("Removed");
  await expect(priya.page.getByText("Reported")).toHaveCount(0);
  await riya.page.reload();
  await expect(entries(riya).filter({ hasText: "Arjun, " })).toContainText("Removed");
  await expect(button(riya, "Play Arjun's answer")).toHaveCount(0);
  await expect(text(riya, /^1 voice note since/)).toBeVisible();
});

test("X9 18 19: deleting your own recording leaves Removed for everyone; cancelling changes nothing", async ({ world }) => {
  const { group, people } = await oneDay(world, "voice");
  const [, arjun, riya] = people;
  // Riya has the clip open; its address must die with it.
  await openStory(riya, group);
  const src = await riya.page.locator("audio").first().getAttribute("src");
  expect((await riya.page.request.get(src!)).status()).toBe(200);

  await openStory(arjun, group);
  await menu(arjun, "Arjun").click();
  await expect(actions(arjun)).toHaveText([/Delete my recording/]);
  await button(arjun, "Cancel").click();
  await expect(dialog(arjun)).toHaveCount(0);
  await expect(button(arjun, "Play Arjun's answer")).toBeVisible();
  await menu(arjun, "Arjun").click();
  await actions(arjun).first().click();
  await dialog(arjun).getByRole("button", { name: "Keep it" }).click();
  await expect(button(arjun, "Play Arjun's answer")).toBeVisible();
  await menu(arjun, "Arjun").click();
  await actions(arjun).first().click();
  await dialog(arjun).getByRole("button", { name: "Delete it" }).click();
  await expect(entries(arjun).filter({ hasText: "Arjun, " })).toContainText("Removed");

  expect((await riya.page.request.get(src!)).status()).not.toBe(200);
  await riya.page.reload();
  await expect(entries(riya).filter({ hasText: "Arjun, " })).toContainText("Removed");
  await open(riya, group);
  await expect(text(riya, "Removed. That recording is gone for good.")).toBeVisible();
});

test("18: a typed answer can be reported and removed too", async ({ world }) => {
  const { group, people } = await oneDay(world, "text");
  const [priya, , riya] = people;
  await openStory(riya, group);
  await expect(text(riya, "Rude words")).toBeVisible();
  await menu(riya, "Arjun").click();
  await actions(riya).first().click();
  await expect(text(riya, "You reported this clip, so it's hidden from you.")).toBeVisible();
  await openStory(priya, group);
  await menu(priya, "Arjun").click();
  await actions(priya).filter({ hasText: "Remove for everyone" }).click();
  await dialog(priya).getByRole("button", { name: "Remove it" }).click();
  await expect(entries(priya).filter({ hasText: "Arjun, " })).toContainText("Removed");
  await expect(text(priya, "Rude words")).toHaveCount(0);
});

test("18 R7: older days come a page at a time, and no question comes up twice", async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const priya = people[0]!;
  const group = await groupOf(people, "Old timers");
  await openStory(priya, group);
  await expect(entries(priya)).toHaveCount(1);
  // One skipped day each time somebody looks in.
  for (let day = 1; day <= 22; day++) {
    await world.at(day, "09:00");
    await open(priya, group);
  }
  await openStory(priya, group);
  await expect(entries(priya)).toHaveCount(20);
  await button(priya, "Show older days").click();
  await expect(entries(priya)).toHaveCount(23);
  await expect(button(priya, "Show older days")).toHaveCount(0);
  const questions = (await priya.page.getByRole("heading", { level: 2 }).allTextContents()).map((q) => q.replace(/Priya|Arjun|Riya/g, "_"));
  expect(new Set(questions).size).toBe(23);
});
