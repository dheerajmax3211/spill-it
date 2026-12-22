import { button, guessTeaser, heading, options, startGroup, text } from "./support/play";
import { expect, test, type Person } from "./support/world";

// N5, U7: a call that failed says nothing about whether this browser has a seat.

const broken = { status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "SERVER", message: "Something went wrong. Try again." } }) };

/** Makes one API address fail, as a lost connection or as a server error, until told otherwise. */
async function failing(who: Person, path: string) {
  let how: "offline" | "error" | null = "offline";
  await who.context.route(`**${path}`, (route) => (how === "offline" ? route.abort("internetdisconnected") : how === "error" ? route.fulfill(broken) : route.continue()));
  who.expectProblem(/ERR_INTERNET_DISCONNECTED|status of 500|server: 500/);
  return (next: typeof how) => void (how = next);
}

test("N5 U7: the front page offers to try again, not a new group, when it cannot tell who is asking", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Patchy signal");
  const set = await failing(priya, "/api/groups");
  const start = priya.page.getByRole("link", { name: "Start a group" });

  await priya.page.goto("/");
  await expect(heading(priya, "You’re offline")).toBeVisible();
  await expect(start).toHaveCount(0);

  set("error");
  await button(priya, "Try again").click();
  await expect(heading(priya, "That fell flat")).toBeVisible();
  await expect(start).toHaveCount(0);

  set(null);
  await button(priya, "Try again").click();
  await priya.page.waitForURL(`**/groups/${group.id}`);
});

test("N5 U7: saving an account does not show an empty form when the seat could not be loaded", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await startGroup(priya, "Patchy signal");
  const set = await failing(priya, "/api/me");
  const form = priya.page.getByRole("textbox");

  await priya.page.goto("/me/account");
  await expect(heading(priya, "You’re offline")).toBeVisible();
  await expect(form).toHaveCount(0);

  set("error");
  await button(priya, "Try again").click();
  await expect(heading(priya, "That fell flat")).toBeVisible();
  await expect(text(priya, "Something went wrong. Try again.")).toBeVisible();
  await expect(form).toHaveCount(0);

  set(null);
  await button(priya, "Try again").click();
  await expect(heading(priya, "Keep your seat")).toBeVisible();
  await expect(form).toBeVisible();
});

test("N5 U7: the new-group form waits until it knows whether this browser has a seat", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await startGroup(priya, "Patchy signal");
  const set = await failing(priya, "/api/me");
  const name = priya.page.getByLabel("Your name");

  await priya.page.goto("/new");
  await expect(heading(priya, "You’re offline")).toBeVisible();
  await expect(name).toHaveCount(0);

  set("error");
  await button(priya, "Try again").click();
  await expect(heading(priya, "That fell flat")).toBeVisible();
  await expect(name).toHaveCount(0);

  set(null);
  await button(priya, "Try again").click();
  await expect(name).toHaveValue("Priya");
});

test("N5 U7: on a group link, someone with a seat elsewhere is not asked who they are from scratch", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const group = await startGroup(priya, "Patchy signal");
  const arjun = await world.person("Arjun");
  await startGroup(arjun, "Elsewhere");
  const set = await failing(arjun, "/api/me");

  await arjun.page.goto(group.link);
  await expect(heading(arjun, "You’re offline")).toBeVisible();
  await expect(options(arjun)).toHaveCount(0);

  set("error");
  await button(arjun, "Try again").click();
  await expect(heading(arjun, "That fell flat")).toBeVisible();

  set(null);
  await button(arjun, "Try again").click();
  await guessTeaser(arjun, 0);
  await expect(arjun.page.getByLabel("Add your name to join in")).toHaveValue("Arjun");

  // A member needs nothing from that call, so the link still takes them straight in.
  await failing(priya, "/api/me");
  await priya.page.goto(group.link);
  await priya.page.waitForURL(`**/groups/${group.id}`);
});
