import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import postgres from "postgres";
import { BASE, localEnv } from "./support/env";
import { answer, button, groupOf, heading, open, pickBirthday, row, says, settingsOf, tab, text, type Group } from "./support/play";
import { startServer } from "./support/server";
import { expect, test, type Person } from "./support/world";

type Four = [Person, Person, Person, Person];

async function setBirthday(who: Person, group: Group, date: { day: number; month: number }): Promise<void> {
  await open(who, group);
  await settingsOf(who, group);
  await row(who, "Birthday").click();
  await pickBirthday(who, date.day, date.month);
  await button(who, "Save").click();
  await expect(row(who, "Birthday")).not.toContainText("Not added");
}
const cards = (who: Person) => who.page.getByRole("listitem").filter({ has: who.page.getByRole("link", { name: /^Remind me/ }) });
async function reminder(page: Page, name: string): Promise<string> {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: says(`Remind me about ${name}'s birthday`) }).click()]);
  return (await readFile(await file.path())).toString();
}

test("B2 B3 B4 B5 B6: soonest first, reminders, the banner, and nothing at all for the birthday person", async ({ world }) => {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya", "Sam"]) people.push(await world.person(name));
  const [priya, arjun, riya, sam] = people as Four;
  const group = await groupOf(people, "Cake people");

  // Empty at first, with a way to add your own that comes back here.
  await open(sam, group);
  await tab(sam, "Birthdays").click();
  await expect(text(sam, "No friend has added a birthday yet.")).toBeVisible();
  await sam.page.getByRole("link", { name: /You haven.t added yours/ }).click();
  const far = world.dayMonth(200);
  await pickBirthday(sam, far.day, far.month);
  await button(sam, "Save").click();
  await expect(heading(sam, "Birthdays")).toBeVisible();
  await expect(sam.page.getByRole("link", { name: /^Yours: / })).toBeVisible();

  // Everything the birthday person's phone receives from here on.
  const received: { url: string; body: string }[] = [];
  arjun.page.on("response", async (response) => {
    if (!response.url().startsWith(`${BASE}/api/`)) return;
    received.push({ url: response.url(), body: await response.text().catch(() => "") });
  });
  await setBirthday(arjun, group, world.dayMonth(14));
  await setBirthday(riya, group, world.dayMonth(5));

  await open(priya, group);
  await expect(text(priya, "Riya's birthday is in 5 days")).toBeVisible();
  await expect(text(priya, "Riya can't see this")).toBeVisible();
  await priya.page.getByRole("link", { name: /Riya.s birthday/ }).click();
  await expect(cards(priya)).toHaveCount(3);
  for (const [i, words] of [["Riya", "5 days"], ["Arjun", "14 days"], ["Sam", "200 days"]].entries()) {
    await expect(cards(priya).nth(i)).toContainText(words[0]!);
    await expect(cards(priya).nth(i)).toContainText(words[1]!);
  }
  await expect(text(priya, "Nothing planned for you is ever shown to you.")).toBeVisible();
  // B6: as shipped there is no gift button.
  await expect(button(priya, "Make a gift")).toHaveCount(0);

  // B3: seven days before; for a birthday nearer than that, today.
  const compact = (n: number) => world.date(n).replaceAll("-", "");
  const forArjun = await reminder(priya.page, "Arjun");
  expect(forArjun).toContain(`DTSTART;VALUE=DATE:${compact(7)}`);
  expect(forArjun).toMatch(/SUMMARY:Arjun's birthday is on \d+ \w+/);
  expect(await reminder(priya.page, "Riya")).toContain(`DTSTART;VALUE=DATE:${compact(0)}`);

  // Riya sees Arjun's, not her own.
  await open(riya, group);
  await expect(text(riya, "Arjun's birthday is in 14 days")).toBeVisible();
  await tab(riya, "Birthdays").click();
  await expect(cards(riya)).toHaveCount(2);
  await expect(cards(riya).filter({ hasText: "Riya" })).toHaveCount(0);

  // Arjun walks through every screen.
  await open(arjun, group);
  await expect(arjun.page.getByText(/Arjun.s birthday/)).toHaveCount(0);
  await answer(arjun, { choice: 0, say: "text", text: "Hello" });
  await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible();
  await button(arjun, "Post to your group").click();
  await expect.poll(() => arjun.shares.length).toBe(1);
  await expect(text(arjun, "Riya's birthday is in 5 days")).toBeVisible();
  await tab(arjun, "Birthdays").click();
  await expect(cards(arjun)).toHaveCount(2);
  await expect(cards(arjun).filter({ hasText: "Arjun" })).toHaveCount(0);
  await expect(arjun.page.getByRole("link", { name: /^Yours: / })).toBeVisible();
  await tab(arjun, "Story").click();
  await settingsOf(arjun, group);

  // Riya's birthday passes; now Arjun's is next, and still nobody tells him.
  await world.at(6, "12:00");
  await open(sam, group);
  await expect(text(sam, "Arjun's birthday is in 8 days")).toBeVisible();
  await open(arjun, group);
  await expect(arjun.page.getByText(/birthday is/)).toHaveCount(0);

  await expect.poll(() => received.length).toBeGreaterThan(8);
  for (const { url, body } of received) {
    if (!body.startsWith("{")) continue;
    const json = JSON.parse(body) as { items?: { player?: { name: string }; daysAway?: number }[]; birthdayBanner?: { player: { name: string } } | null };
    expect(json.birthdayBanner?.player.name, url).not.toBe("Arjun");
    if (/\/birthdays$/.test(url)) expect(json.items!.map((i) => i.player!.name), url).not.toContain("Arjun");
    // Some quiz questions are about gifts; those are the same for everybody and not what this looks for.
    const rest = JSON.stringify(json, (key, value: unknown) => (key === "question" ? undefined : value));
    expect(rest, url).not.toMatch(/gift(?!":false|":true)/i);
  }
  // W7: no message anyone sent mentions a birthday or a gift.
  const sql = postgres(localEnv().DATABASE_URL!, { max: 1 });
  const quiz = await sql<{ words: string }[]>`
    select replace(q.text_third, '{name}', p.display_name) as words from rounds r
    join questions q on q.id = r.question_id join players p on p.id = r.spotlight_id where r.group_id = ${group.id}`;
  await sql.end();
  for (const who of people) {
    for (const share of who.shares) {
      const rest = quiz.reduce((words, q) => words.replace(q.words, ""), share.text);
      expect(rest).not.toMatch(/birthday|gift/i);
    }
  }
});

test("B2: a 29 February birthday is kept on the 28th in other years, and on the 29th in leap years", async ({ world }) => {
  for (const [start, away] of [["2023-02-18", "10 days"], ["2024-02-18", "11 days"]] as const) {
    world.from(start);
    await world.at(0, "10:00");
    const people = [];
    for (const name of ["Priya", "Leap"]) people.push(await world.person(name));
    const group = await groupOf(people, "Leapers");
    await setBirthday(people[1]!, group, { day: 29, month: 2 });
    await open(people[0]!, group);
    await people[0]!.page.goto(`/groups/${group.id}/birthdays`);
    await expect(cards(people[0]!)).toContainText("29 February");
    await expect(cards(people[0]!)).toContainText(away);
  }
});

test.describe("B6 B7: gift requests", () => {
  let on: Awaited<ReturnType<typeof startServer>>;
  let noNumber: Awaited<ReturnType<typeof startServer>>;
  test.beforeAll(async () => {
    test.setTimeout(300_000);
    on = await startServer(1, { GIFT_REQUEST_ENABLED: "true", OWNER_WHATSAPP: "+91 90000 00000" });
    noNumber = await startServer(2, { GIFT_REQUEST_ENABLED: "true", OWNER_WHATSAPP: "" });
  });
  test.afterAll(async () => {
    await on?.stop();
    await noNumber?.stop();
  });

  test("the button shows only with the flag and a number, only for a friend within 14 days, and opens WhatsApp", async ({ world }) => {
    await world.at(0, "10:00");
    await world.alsoRun(on.url);
    await world.alsoRun(noNumber.url);
    const people = [];
    for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
    const [priya, arjun, riya] = people as [Person, Person, Person];
    const group = await groupOf(people, "Gifters");
    await setBirthday(arjun, group, world.dayMonth(14));
    await setBirthday(riya, group, world.dayMonth(15));

    const path = `/groups/${group.id}/birthdays`;
    for (const server of [BASE, noNumber.url]) {
      await priya.page.goto(server + path);
      await expect(cards(priya)).toHaveCount(2);
      await expect(button(priya, "Make a gift")).toHaveCount(0);
    }
    await priya.page.goto(on.url + path);
    await expect(cards(priya)).toHaveCount(2);
    await expect(button(priya, "Make a gift")).toHaveCount(1);
    await expect(cards(priya).filter({ hasText: "Arjun" }).getByRole("button", { name: "Make a gift" })).toBeVisible();

    await button(priya, "Make a gift").click();
    await expect(heading(priya, "Make Arjun something")).toBeVisible();
    await expect(text(priya, "₹299")).toBeVisible();
    await expect(text(priya, "Paid by UPI. Nothing is charged in this app.")).toBeVisible();
    await expect(text(priya, "Arjun never sees this.")).toBeVisible();
    await expect(priya.page.getByRole("textbox")).toHaveCount(0); // nowhere to pay
    await button(priya, "Back").click();
    await button(priya, "Make a gift").click();
    await button(priya, "Message us on WhatsApp").click();
    await expect.poll(() => priya.whatsapp.length).toBe(1);
    expect(priya.whatsapp[0]!.pathname).toBe("/919000000000");
    expect(priya.whatsapp[0]!.searchParams.get("text")).toContain("a Spotlight voice gift for Arjun");
    // B7: it is written down for the owner.
    const sql = postgres(localEnv().DATABASE_URL!, { max: 1 });
    const requests = await sql`
      select r.display_name as asker, f.display_name as friend from gift_requests g
      join players r on r.id = g.requester_id join players f on f.id = g.for_player_id where g.group_id = ${group.id}`;
    await sql.end();
    expect([...requests]).toEqual([{ asker: "Priya", friend: "Arjun" }]);

    // Neither the birthday person nor another member sees a trace of it.
    for (const who of [arjun, riya]) {
      for (const page of ["", "/story", "/birthdays"]) {
        const replies: string[] = [];
        who.page.on("response", async (r) => void (r.url().includes("/api/") && replies.push(await r.text().catch(() => ""))));
        await who.page.goto(`${on.url}/groups/${group.id}${page}`);
        await expect(tab(who, "Story")).toBeVisible();
        await who.page.waitForLoadState("networkidle");
        await expect(who.page.getByText(/299|requested|never sees/i)).toHaveCount(0);
        for (const body of replies) expect(body).not.toMatch(/gift_?request/i);
      }
    }
    await arjun.page.goto(on.url + path);
    await expect(cards(arjun)).toHaveCount(1); // Riya only, 15 days away: no gift button yet
    await expect(button(arjun, "Make a gift")).toHaveCount(0);
  });
});
