// Google sign-in on the account screen (DESIGN §6). Google itself cannot be driven from a test, so
// the Auth replies the browser sees are stood in for; tests/server/oauth.test.ts runs the real trip.
import { BASE } from "./support/env";
import { button, heading, open, row, settingsOf, startGroup, text } from "./support/play";
import { expect, test, type Person } from "./support/world";

const google = (who: Person) => who.page.getByRole("button", { name: "Continue with Google" });

/** The server says Google is switched on, and Google sends the browser where the test chooses. */
async function switchGoogleOn(who: Person, comesBackTo?: string) {
  const asked: URL[] = [];
  const cors = { "Access-Control-Allow-Origin": "*" };
  await who.context.route(/\/auth\/v1\/settings/, (route) => route.fulfill({ headers: cors, json: { external: { google: true } } }));
  await who.context.route(/\/auth\/v1\/authorize\?/, (route) => {
    asked.push(new URL(route.request().url()));
    const onwards = comesBackTo ? `<meta http-equiv="refresh" content="0;url=${BASE}${comesBackTo}">` : "";
    return route.fulfill({ contentType: "text/html", body: `${onwards}<title>Google</title><h1>Google</h1>` });
  });
  return asked;
}

test("Google is not offered until the server has it switched on", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await priya.page.goto("/me/account");
  await expect(priya.page.getByLabel("Email")).toBeVisible();
  await expect(google(priya)).toHaveCount(0);
});

test("Saving with Google keeps this seat, and a taken account is asked about before switching", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  const asked = await switchGoogleOn(priya, "/me/account?google=taken");
  const group = await startGroup(priya, "Googlers");
  await open(priya, group);
  await settingsOf(priya, group);
  await row(priya, "Save my account").click();

  await google(priya).click();
  await priya.page.waitForURL("**/me/account?google=taken");
  await expect(text(priya, "That Google account already has a seat. Continue with Google again to switch to it. The seat here has no email, so you could lose it.")).toBeVisible();
  expect(asked.map((u) => [u.searchParams.get("provider"), u.searchParams.get("redirect_to")])).toEqual([["google", `${BASE}/auth/callback`]]);
  // Saving says nothing: only a switch, once asked for, is announced to the callback.
  const switching = async () => (await priya.context.cookies(`${BASE}/auth/callback`)).some((c) => c.name === "google_switch");
  expect(await switching()).toBe(false);
  // The way back still leads to the group they came from.
  await expect(priya.page.getByRole("link", { name: "Back" })).toHaveAttribute("href", `/me?group=${group.id}`);

  // Asked and answered: this time it is a sign-in.
  await google(priya).click();
  await priya.page.waitForURL("**/me/account?google=taken");
  expect(asked).toHaveLength(2);
  expect(await switching()).toBe(true);
});

test("A browser with no seat signs in, and is told when there is none", async ({ world }) => {
  await world.at(0, "10:00");
  const laptop = await world.person("Laptop");
  const asked = await switchGoogleOn(laptop);
  await laptop.page.goto("/me/account");
  await google(laptop).click();
  await expect(laptop.page.getByRole("heading", { name: "Google" })).toBeVisible();
  expect(asked).toHaveLength(1);

  await laptop.page.goto("/me/account?google=none");
  await expect(text(laptop, "No seat is saved under that Google account.")).toBeVisible();
  await laptop.page.goto("/me/account?google=failed");
  await expect(text(laptop, "Couldn’t sign in with Google. Try again, or use your email.")).toBeVisible();
  await laptop.page.goto("/me/account?google=cancelled");
  await expect(heading(laptop, "Keep your seat")).toBeVisible();
  // Inside the form: Next keeps an empty alert of its own outside it.
  await expect(laptop.page.locator("form").getByRole("alert")).toHaveCount(0);
  await expect(button(laptop, "Send me a code")).toBeVisible();
});

test("Google is not offered inside WhatsApp's browser, where it would be refused", async ({ world }) => {
  await world.at(0, "10:00");
  const riya = await world.person("Riya", {
    context: { userAgent: "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36 WhatsApp/2.24" },
  });
  await switchGoogleOn(riya);
  await riya.page.goto("/me/account");
  await expect(riya.page.getByLabel("Email")).toBeVisible();
  await expect(google(riya)).toHaveCount(0);
});
