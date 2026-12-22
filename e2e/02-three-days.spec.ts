import { BASE } from "./support/env";
import { answer, button, carryOn, groupOf, guessTeaser, heading, join, literal, lockIn, notNow, open, openAndJoin, options, startGroup, straight, streak, text } from "./support/play";
import { expect, test, type Person, type World } from "./support/world";

// V2: four phones, three days, one early reveal, one timed reveal, one skipped day, then the story.
test("V2: four friends play three days", async ({ world }) => {
  test.setTimeout(420_000);
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const arjun = await world.person("Arjun");
  const riya = await world.person("Riya");
  const sam = await world.person("Sam");
  const group = await startGroup(priya, "College idiots", { choice: 1, say: "voice" });
  await openAndJoin(arjun, group);
  await openAndJoin(riya, group);
  await sam.page.goto(group.link);
  await guessTeaser(sam, 1);
  await join(sam, group);
  await button(sam, "Skip").click();

  await test.step("Day 0: R2 R6 R8 R10 R11 R15 W1 W2 W3 W4, everyone in, so it reveals early", async () => {
    // The first daily spotlight is the second member: the host's first answer was her turn.
    await expect(heading(sam, "Arjun’s on the spot")).toBeVisible();
    // He has not answered, so anyone can poke him: that is how he finds out.
    await button(sam, "Arjun hasn’t answered yet. Poke them").click();
    await expect.poll(() => sam.shares.length).toBe(1);
    expect(straight(sam.lastShare().text)).toBe(`Arjun, you're on the spot. Answer before 9 pm: ${group.link}?d=${world.date(0)}`);

    await open(arjun, group);
    await expect(heading(arjun, "You’re up!")).toBeVisible();
    const picked = (await options(arjun).nth(2).textContent())!;
    await answer(arjun, { choice: 2, say: "voice", ms: 2000 });
    await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible({ timeout: 30_000 });
    await expect(text(arjun, "Reveals when everyone has guessed, or at 9 pm.")).toBeVisible();

    await open(priya, group);
    await notNow(priya);
    const question = (await priya.page.getByRole("heading", { level: 2 }).textContent())!;
    expect(question).toContain("Arjun");

    await button(arjun, "Post to your group").click();
    await expect.poll(() => arjun.shares.length).toBe(1);
    // The exact words are checked by the W1 test below.
    expect(arjun.lastShare().files).toEqual([]);
    expect(straight(arjun.lastShare().text)).toMatch(new RegExp(`${literal(straight(question))} ${literal(group.link)}\\?d=${world.date(0)}$`));
    expect(straight(arjun.lastShare().text)).not.toContain(straight(picked));
    // Sam joined after guessing opened, so he may guess but nobody has to wait for him.
    await expect(heading(arjun, "Waiting on 2 of them")).toBeVisible();
    // The pick is final: no way back to the question.
    await expect(options(arjun)).toHaveCount(0);

    // Nobody sees a pick before the reveal, only who is in.
    await lockIn(sam, 2);
    await expect(heading(sam, "Waiting on 2 of them")).toBeVisible();
    await expect(text(sam, `You said: ${picked}`)).toBeVisible();
    await expect(options(sam)).toHaveCount(0);

    await priya.page.reload();
    await expect(text(priya, "Sam has guessed. Reveals when everyone’s in, or at 9 pm.")).toBeVisible();
    await lockIn(priya, 2);
    await expect(heading(priya, "Waiting on Riya")).toBeVisible();
    await expect(text(priya, "It reveals the second Riya guesses. Or at 9 pm.")).toBeVisible();
    await button(priya, "Poke Riya on WhatsApp").click();
    await expect.poll(() => priya.shares.length).toBe(2);
    expect(straight(priya.lastShare().text)).toBe(`Riya, we're waiting on you. Guess what Arjun picked: ${group.link}?d=${world.date(0)}`);

    // The last guess reveals it, long before 9 pm.
    await open(riya, group);
    await lockIn(riya, 0);
    await expect(heading(riya, "Arjun’s pick is in!")).toBeVisible();
    await expect(text(riya, `Right answer, Arjun picked: ${picked}`)).toBeVisible();
    await expect(riya.page.getByRole("img", { name: "Priya guessed this" })).toBeVisible();
    await expect(riya.page.getByRole("img", { name: "Sam guessed this" })).toBeVisible();
    await expect(riya.page.getByRole("img", { name: "You guessed this" })).toBeVisible();
    await expect(text(riya, "Priya +1 (1 total)")).toBeVisible();
    await expect(text(riya, "Sam +1 (1 total)")).toBeVisible();
    await expect(text(riya, "Tomorrow: you're on the spot")).toBeVisible();
    await expect(streak(riya)).toHaveText("1");

    // The card was fetched as the screen loaded, so the share comes straight from the tap.
    await expect(text(riya, "Not posted yet. Be the one.")).toBeVisible();
    await riya.page.waitForLoadState("networkidle");
    await button(riya, "Post the reveal to your group").click();
    await expect(text(riya, "You posted it")).toBeVisible();
    await expect(heading(riya, "The group's story")).toBeVisible();
    const post = riya.lastShare();
    // The next round is tomorrow's, so the link carries tomorrow's date or today's, never none.
    expect(post.text).toMatch(new RegExp(`Arjun picked ${literal(picked)}[.!?]? Sam and Priya got it\\. Tomorrow: Riya is on the spot\\. ${literal(group.link)}\\?d=(${world.date(0)}|${world.date(1)})$`));
    expect(post.files).toHaveLength(1);
    expect(post.files[0]).toMatchObject({ name: "spotlight.png", type: "image/png" });
    const png = Buffer.from(post.files[0]!.base64, "base64");
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.length).toBeGreaterThan(10_000);

    await open(priya, group);
    await expect(text(priya, "Riya posted it")).toBeVisible();
    await button(priya, "Play Arjun").click();
    await expect(button(priya, "Pause Arjun")).toBeVisible();
  });

  await test.step("Day 1: R4 R12 R13, one friend never guesses, so it reveals at 9 pm", async () => {
    // The spotlight can answer as soon as they are named, before guessing opens.
    await world.at(0, "22:00");
    await open(riya, group);
    await carryOn(riya);
    await expect(heading(riya, "You’re up!")).toBeVisible();
    await world.at(1, "07:59");
    await open(priya, group);
    await expect(button(priya, "See today's")).toHaveCount(0);
    await expect(text(priya, /^(Today|Tomorrow): Riya is on the spot/)).toBeVisible();
    await expect(text(priya, "Opens at 8 am")).toBeVisible();

    await world.at(1, "08:00");
    await open(priya, group);
    await carryOn(priya);
    await expect(heading(priya, "Riya’s on the spot")).toBeVisible();
    await lockIn(priya, 3);
    await expect(heading(priya, "Waiting on Riya")).toBeVisible();

    await answer(riya, { choice: 3, say: "text", text: "Because my mother is watching" });
    await expect(heading(riya, "Saved. Now make them guess.")).toBeVisible();
    await open(arjun, group);
    await carryOn(arjun);
    await lockIn(arjun, 3);
    await expect(heading(arjun, "Waiting on Sam")).toBeVisible();

    await open(sam, group);
    await carryOn(sam);
    await options(sam).nth(1).click();
    await world.at(1, "20:59");
    await open(arjun, group);
    await expect(heading(arjun, "Waiting on Sam")).toBeVisible();

    // One minute later nothing has run on the server, and Sam's late guess is still refused.
    await world.at(1, "21:00");
    sam.expectProblem(/status of 409.*\/guess/);
    const refused = sam.page.waitForResponse(/\/guess$/);
    await button(sam, "Lock it in").click();
    const reply = await refused;
    expect(reply.status()).toBe(409);
    expect((await reply.json()).error.code).toBe("ROUND_CLOSED");
    await expect(heading(sam, "Too easy, Riya!")).toBeVisible();
    await expect(text(sam, "“Because my mother is watching”")).toBeVisible();
    await expect(sam.page.getByRole("img", { name: "You guessed this" })).toHaveCount(0);
    await expect(text(sam, "Priya +1 (2 total)")).toBeVisible();
    await expect(text(sam, "Arjun +1 (1 total)")).toBeVisible();
    await expect(streak(sam)).toHaveText("2");
  });

  await test.step("Day 2: R12 R16 17, the spotlight never answers, and the streak survives", async () => {
    await world.at(2, "12:00");
    for (const who of [priya, arjun, riya]) {
      await open(who, group);
      await carryOn(who);
      await lockIn(who, 0);
      await expect(heading(who, "Waiting on Sam")).toBeVisible();
      await expect(text(who, "Sam hasn't answered yet. It reveals at 9 pm.")).toBeVisible();
    }
    await button(riya, "Poke Sam on WhatsApp").click();
    await expect.poll(() => straight(riya.lastShare().text)).toBe(`Sam, you're on the spot. Answer before 9 pm: ${group.link}?d=${world.date(2)}`);
    await world.at(2, "21:00");
    await open(priya, group);
    await expect(heading(priya, "Sam never showed up")).toBeVisible();
    await expect(text(priya, "No points for that one. Your streak survives because enough of you played.")).toBeVisible();
    await expect(streak(priya)).toHaveText("3");
    // Everyone has had a turn, so it is back to whoever waited longest: the host.
    await expect(text(priya, "Tomorrow: you're on the spot")).toBeVisible();
    await open(sam, group);
    await expect(heading(sam, "You never showed up")).toBeVisible();
    await expect(button(sam, /^Tease/)).toHaveCount(0);
    await open(arjun, group);
    await button(arjun, "Tease Sam").click();
    await expect.poll(() => straight(arjun.lastShare().text)).toContain("Sam never showed up. Tomorrow: Priya is on the spot.");
  });

  await test.step("The story has every day, newest first, with the clips", async () => {
    await arjun.page.getByRole("link", { name: "Open your story" }).click();
    await expect(heading(arjun, "The group’s story")).toBeVisible();
    const days = arjun.page.getByRole("list").filter({ has: arjun.page.getByRole("heading", { level: 2 }) }).getByRole("listitem");
    await expect(days.nth(0)).toContainText("Sam, Today");
    await expect(days.nth(0)).toContainText("Sam never showed up.");
    await expect(days.nth(1)).toContainText("Riya, Yesterday");
    await expect(days.nth(1)).toContainText("Because my mother is watching");
    await expect(days.nth(2)).toContainText("Arjun, ");
    await button(arjun, "Play Arjun's answer").click();
    await expect(button(arjun, "Pause Arjun's answer")).toBeVisible();
  });
  expect(new URL(arjun.page.url()).origin).toBe(BASE);
});

/** A round in which Arjun has just answered, up to the post on screen 13. */
async function answered(world: World, share?: "text" | "none") {
  await world.at(0, "10:00");
  const people = [];
  for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name));
  const [priya, arjun, riya] = people as [Person, Person, Person];
  const group = await groupOf(people, "Word for word");
  if (share) for (const who of people) await who.setShare(share);
  await open(arjun, group);
  const picked = (await options(arjun).nth(1).textContent())!;
  await answer(arjun, { choice: 1, say: "text", text: "Because" });
  const question = (await priya.page.getByRole("heading", { level: 2 }).textContent())!;
  const revealed = async () => {
    await lockIn(priya, 1);
    await expect(heading(priya, "Waiting on Riya")).toBeVisible();
    await lockIn(riya, 1);
    await expect(heading(riya, "Too easy, Arjun!")).toBeVisible();
    await riya.page.waitForLoadState("networkidle");
    await button(riya, /^Post the reveal/).click();
  };
  const words = `Arjun picked ${picked}${/[.!?]$/.test(picked) ? "" : "."} Priya and Riya got it. Tomorrow: Riya is on the spot.`;
  return { group, priya, arjun, riya, picked, question, revealed, words };
}

test("W1: the question post, word for word as DESIGN §5 has it", async ({ world }) => {
  const { group, arjun, question } = await answered(world);
  await button(arjun, "Post to your group").click();
  await expect.poll(() => arjun.shares.length).toBe(1);
  expect(straight(arjun.lastShare().text)).toBe(straight(`I've answered. Guess what I picked: ${question} ${group.link}?d=${world.date(0)}`));
});

test("DESIGN §5: the reveal post, word for word", async ({ world }) => {
  const { riya, revealed, words } = await answered(world);
  await revealed();
  await expect.poll(() => riya.shares.length).toBe(1);
  expect(straight(riya.lastShare().text).split(" http")[0]).toBe(straight(words));
});

for (const share of ["text", "none"] as const) {
  test(`W2: where files can't be shared (${share === "none" ? "no share sheet" : "a share sheet for words only"}), the reveal opens WhatsApp with the words`, async ({ world }) => {
    const { group, riya, revealed, words } = await answered(world, share);
    await revealed();
    await expect.poll(() => riya.whatsapp.length).toBe(1);
    const url = riya.whatsapp[0]!;
    expect(url.origin + url.pathname).toBe("https://wa.me/");
    expect(straight(url.searchParams.get("text")!)).toContain(straight(words));
    expect(url.searchParams.get("text")).toContain(`${group.link}?d=`);
    expect(riya.shares).toEqual([]);
    await expect(text(riya, "You posted it")).toBeVisible();
    await expect(heading(riya, "The group's story")).toBeVisible();
  });
}
