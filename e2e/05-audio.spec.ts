import { devices } from "@playwright/test";
import type { QaWindow } from "./support/device";
import { button, fillCreate, guessTeaser, heading, options, recordTake, text } from "./support/play";
import { expect, test, type Person } from "./support/world";

const IN_APP = `${devices["Pixel 7"].userAgent.replace("Pixel 7)", "Pixel 7; wv)")} WhatsApp/2.26`;

/** Up to 03, the first place anyone can record. */
async function toFirstAnswer(who: Person): Promise<void> {
  await who.page.goto("/new");
  await fillCreate(who, "Loud people");
  await button(who, "Continue").click();
  await expect(button(who, "Record your answer")).toBeVisible();
}
const mic = (who: Person) =>
  who.page.evaluate(() => {
    const { asked, stream } = (window as unknown as QaWindow).qaMic;
    return { asked, live: stream?.getTracks().filter((t) => t.readyState === "live").length ?? 0 };
  });

test("A7: the microphone is asked for on tap only, and let go afterwards; nothing plays by itself", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await toFirstAnswer(priya);
  expect(await mic(priya)).toEqual({ asked: 0, live: 0 });
  await options(priya).nth(0).click();
  expect((await mic(priya)).live).toBe(0);

  await button(priya, "Record your answer").click();
  await expect(heading(priya, "Spill it.")).toBeVisible();
  expect((await mic(priya)).live).toBe(1);
  // Backing out lets go as well, and keeps nothing.
  await button(priya, "Back").click();
  await expect(options(priya).nth(0)).toHaveAttribute("aria-pressed", "true");
  expect((await mic(priya)).live).toBe(0);

  await recordTake(priya);
  expect((await mic(priya)).live).toBe(0);
  const plays = () => priya.page.evaluate(() => (window as unknown as QaWindow).qaPlays);
  await priya.page.waitForTimeout(800);
  expect(await plays()).toEqual([]);
  expect(await priya.page.locator("audio[autoplay]").count()).toBe(0);
  await button(priya, "Use this one").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible({ timeout: 30_000 });

  await button(priya, "Copy link").click();
  const link = await priya.page.evaluate(() => navigator.clipboard.readText());
  const arjun = await world.person("Arjun");
  await arjun.page.goto(link);
  await guessTeaser(arjun, 0);
  await arjun.page.waitForTimeout(800);
  expect(await arjun.page.evaluate(() => (window as unknown as QaWindow).qaPlays)).toEqual([]);
  await button(arjun, "Play Priya").click();
  await expect(button(arjun, "Pause Priya")).toBeVisible();
  expect(await arjun.page.evaluate(() => (window as unknown as QaWindow).qaPlays)).toEqual([{ tapped: true }]);
});

test("A3 R8: recording stops by itself at 20 seconds and is accepted; under a second is not kept", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await toFirstAnswer(priya);
  await options(priya).nth(0).click();
  await button(priya, "Record your answer").click();
  await button(priya, "Stop recording").click();
  await expect(text(priya, "That was too quick. Hold on for a second or more.")).toBeVisible();

  await button(priya, "Record your answer").click();
  await expect(heading(priya, "Spill it.")).toBeVisible();
  await expect(heading(priya, "Happy with that?")).toBeVisible({ timeout: 22_000 });
  await expect(text(priya, "0:20")).toBeVisible();
  await button(priya, "Use this one").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible({ timeout: 30_000 });
});

test("R8: a typed answer stops at 200 characters, and an empty one is refused", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await toFirstAnswer(priya);
  await button(priya, "Type it instead").click();
  const box = priya.page.getByLabel("Say why");
  await box.fill("too early");
  await button(priya, "Save").click();
  await expect(text(priya, "Pick one of the four first.")).toBeVisible();
  await options(priya).nth(0).click();
  await box.fill("   ");
  await button(priya, "Save").click();
  await expect(text(priya, "Write a few words, or record them instead.")).toBeVisible();
  await box.fill("");
  await box.pressSequentially("x".repeat(205), { delay: 0 });
  await expect(box).toHaveValue("x".repeat(200));
  await expect(text(priya, "200 / 200")).toBeVisible();
  await button(priya, "Save").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible();
});

test("A5: a failed upload keeps the recording, through a reload, and goes up on the next try", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  priya.expectProblem(/net::ERR_/);
  await toFirstAnswer(priya);
  await options(priya).nth(2).click();
  await recordTake(priya, 2000);

  // The network drops while the file goes up.
  let cut = true;
  await priya.context.route(/\/storage\/v1\/object\/upload\//, (route) => (cut ? route.abort("connectionreset") : route.continue()));
  await button(priya, "Use this one").click();
  await expect(text(priya, "The upload didn't get through. Your recording is safe here.")).toBeVisible();
  await button(priya, "Try again").click();
  await expect(button(priya, "Try again")).toBeEnabled();

  // She closes the page and comes back: same take, same pick.
  await priya.page.reload();
  await expect(heading(priya, "Happy with that?")).toBeVisible();
  await expect(text(priya, "0:02")).toBeVisible();
  await button(priya, "Play your answer").click();
  await expect(button(priya, "Pause your answer")).toBeVisible();
  cut = false;
  await button(priya, "Use this one").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible({ timeout: 30_000 });
  // Nothing is left on the phone once the server has it.
  const left = await priya.page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open("spotlight", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const count = request.result.transaction("drafts").objectStore("drafts").count();
          count.onsuccess = () => resolve(count.result);
        };
      }),
  );
  expect(left).toBe(0);

  await button(priya, "Copy link").click();
  const link = await priya.page.evaluate(() => navigator.clipboard.readText());
  const arjun = await world.person("Arjun");
  await arjun.page.goto(link);
  expect(await guessTeaser(arjun, 2)).toBe(true);
});

test("A5: offline when saving, then back online", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  priya.expectProblem(/net::ERR_INTERNET_DISCONNECTED|WebSocket/);
  await toFirstAnswer(priya);
  await options(priya).nth(1).click();
  await recordTake(priya);
  await priya.context.setOffline(true);
  await button(priya, "Use this one").click();
  await expect(text(priya, "You're offline. Check your connection and try again.")).toBeVisible();
  await priya.context.setOffline(false);
  await button(priya, "Try again").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible({ timeout: 30_000 });
});

test("A6: a blocked microphone shows screen 11, keeps the draft, and typing works", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya", { mic: false });
  await toFirstAnswer(priya);
  await options(priya).nth(3).click();
  await button(priya, "Record your answer").click();
  await expect(heading(priya, "This app is covering my ears")).toBeVisible();
  await expect(text(priya, "The microphone is switched off for this page.")).toBeVisible();
  await expect(text(priya, "Your draft is saved.")).toBeVisible();
  // The draft survives leaving the page altogether.
  await priya.page.reload();
  await expect(options(priya).nth(3)).toHaveAttribute("aria-pressed", "true");

  // Still blocked, then allowed in the browser's settings.
  await button(priya, "Record your answer").click();
  await button(priya, "Try the mic again").click();
  await expect(heading(priya, "This app is covering my ears")).toBeVisible();
  await priya.context.grantPermissions(["microphone"]);
  await button(priya, "Try the mic again").click();
  await expect(heading(priya, "Spill it.")).toBeVisible();
  await button(priya, "Back").click();

  await priya.context.clearPermissions();
  await button(priya, "Record your answer").click();
  await button(priya, "Type my answer instead").click();
  await expect(options(priya).nth(3)).toHaveAttribute("aria-pressed", "true");
  await priya.page.getByLabel("Say why").fill("No mic, no problem");
  await button(priya, "Save").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible();
});

test("A6: in a chat app's browser, screen 11 offers the link for a real one", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya", { mic: false, context: { userAgent: IN_APP } });
  await toFirstAnswer(priya);
  await options(priya).nth(0).click();
  await button(priya, "Record your answer").click();
  await expect(text(priya, "Chat apps sometimes block the mic in their built-in browser.")).toBeVisible();
  await button(priya, "Copy link, open in browser").click();
  await expect(text(priya, "Link copied. Paste it in your browser")).toBeVisible();
  await expect(heading(priya, "This app is covering my ears")).toHaveCount(0);
  expect(await priya.page.evaluate(() => navigator.clipboard.readText())).toContain("/g/");
  await button(priya, "Record your answer").click();
  await button(priya, "Type my answer instead").click();
  await priya.page.getByLabel("Say why").fill("Typed");
  await button(priya, "Save").click();
  await expect(heading(priya, "Now make them sweat")).toBeVisible();
});

test("03 12: tapping the mic before picking an option never leads to a recording that cannot be used", async ({ world }) => {
  await world.at(0, "10:00");
  const priya = await world.person("Priya");
  await toFirstAnswer(priya);
  await expect(button(priya, "Record your answer")).toBeDisabled();
  // It is only marked disabled, so that the tap can be answered.
  await button(priya, "Record your answer").click({ force: true });
  await expect(priya.page.getByRole("alert").filter({ hasText: "Pick one of the four first." })).toBeVisible();
  await priya.page.waitForTimeout(1500);
  expect(await mic(priya), "the microphone was never asked for").toEqual({ asked: 0, live: 0 });
  await expect(heading(priya, "Spill it.")).toHaveCount(0);
  await expect(options(priya)).toHaveCount(4);

  // With a pick, the same button records.
  await options(priya).nth(1).click();
  await expect(text(priya, "Pick one of the four first.")).toHaveCount(0);
  await button(priya, "Record your answer").click();
  await expect(heading(priya, "Spill it.")).toBeVisible();
  expect((await mic(priya)).asked).toBe(1);
});
