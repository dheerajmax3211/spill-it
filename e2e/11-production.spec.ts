import { answer, button, groupOf, heading, lockIn, open, startGroup, tab, text } from "./support/play";
import { startServer } from "./support/server";
import { expect, test, type Person } from "./support/world";

// The build that ships: strict content policy, no developer tools. Its clock is the real one.
test.describe("the production build", () => {
  let prod: Awaited<ReturnType<typeof startServer>>;
  test.beforeAll(async () => {
    test.setTimeout(420_000);
    prod = await startServer(3, {}, "prod");
  });
  test.afterAll(() => prod?.stop());

  test("V3: a full round with no console error and no policy violation, and no test clock", async ({ world, request }) => {
    const people = [];
    for (const name of ["Priya", "Arjun", "Riya"]) people.push(await world.person(name, { context: { baseURL: prod.url } }));
    const [priya, arjun, riya] = people as [Person, Person, Person];
    const group = await groupOf(people, "For real");
    expect(group.link).toContain(prod.url);
    await open(arjun, group);
    await answer(arjun, { choice: 1, say: "voice" });
    await expect(heading(arjun, "Saved. Now make them guess.")).toBeVisible({ timeout: 30_000 });
    await lockIn(priya, 0);
    await expect(heading(priya, "Waiting on Riya")).toBeVisible();
    await lockIn(riya, 1);
    await expect(text(riya, "You +1 (1 total)")).toBeVisible();
    await button(riya, "Play Arjun").click();
    await expect(button(riya, "Pause Arjun")).toBeVisible();
    await tab(riya, "Story").click();
    await expect(heading(riya, "The group's story")).toBeVisible();

    const csp = (await request.get(prod.url)).headers()["content-security-policy"]!;
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect((await request.get(`${prod.url}/api/test/clock`)).status()).toBe(404);
    expect((await request.post(`${prod.url}/api/test/clock`, { data: { now: "2030-01-01T00:00:00Z" } })).status()).toBe(404);
    expect((await request.get(`${prod.url}/dev/screens`)).status()).toBe(404);
  });
});

test.describe("O17: Turnstile", () => {
  // Cloudflare's published test key, which always passes and is made for this.
  const TEST_KEY = "1x00000000000000000000AA";
  let on: Awaited<ReturnType<typeof startServer>>;
  test.beforeAll(async () => {
    test.setTimeout(300_000);
    on = await startServer(4, { NEXT_PUBLIC_TURNSTILE_SITE_KEY: TEST_KEY });
  });
  test.afterAll(() => on?.stop());

  test("with a site key, making an account sends Turnstile's token; without one nothing is loaded", async ({ world }) => {
    const loaded = (who: Person) => {
      const seen = { script: 0, tokens: [] as (string | undefined)[] };
      who.page.on("request", (r) => {
        if (r.url().startsWith("https://challenges.cloudflare.com/turnstile/v0/api.js")) seen.script++;
        if (/\/auth\/v1\/signup/.test(r.url()) && r.method() === "POST") seen.tokens.push((r.postDataJSON() as { gotrue_meta_security?: { captcha_token?: string } }).gotrue_meta_security?.captcha_token);
      });
      return seen;
    };
    const priya = await world.person("Priya", { context: { baseURL: on.url } });
    const guarded = loaded(priya);
    await startGroup(priya, "Humans only");
    expect(guarded.script).toBe(1);
    expect(guarded.tokens).toEqual([expect.stringMatching(/.+/)]);

    const sam = await world.person("Sam");
    const open = loaded(sam);
    await startGroup(sam, "Anyone");
    expect(open.script).toBe(0);
    expect(open.tokens).toEqual([undefined]);
  });
});
