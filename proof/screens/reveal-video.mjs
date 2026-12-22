// Records the reveal from the screen gallery (no database): proof/screens/reveal.webm and
// reveal-reduced-motion.webm, at 390x844. Run `pnpm dev` first, then:
//   APP_URL=http://localhost:3200 node proof/screens/reveal-video.mjs
//
// The gallery has no real recording, so this script serves a generated tone in its place.
// Playwright videos have no sound: the playing audio shows as the pause button, the filling
// waveform, the running clock and the speaker's mouth.
import { chromium } from "@playwright/test";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const OUT = fileURLToPath(new URL(".", import.meta.url));
const SIZE = { width: 390, height: 844 };
const URL_PATH = "/dev/screens/16-today-reveal--live";

/** 16 seconds (the sample clip's length) of a tone that rises and falls like speech. */
function tone(seconds = 16, rate = 8000) {
  const samples = seconds * rate;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / rate;
    const swell = Math.abs(Math.sin(t * Math.PI * 2.7));
    wav.writeInt16LE(Math.round(6000 * swell * Math.sin(t * Math.PI * 2 * 220)), 44 + i * 2);
  }
  return wav;
}
const AUDIO = tone();

function check(ok, what) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
  if (!ok) process.exitCode = 1;
}

const serveAudio = (context) => context.route("**/dev/no-audio.m4a", (route) => route.fulfill({ contentType: "audio/wav", body: AUDIO }));

async function record(browser, file, reducedMotion) {
  console.log(`\n${file}`);
  const dir = mkdtempSync(join(tmpdir(), "reveal-"));
  const context = await browser.newContext({ viewport: SIZE, reducedMotion, recordVideo: { dir, size: SIZE } });
  await serveAudio(context);
  // The dev server's own badge is not part of the app.
  await context.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.append(style);
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(BASE + URL_PATH);
  await page.waitForTimeout(400);
  const running = await page.evaluate(() => document.getAnimations().map((a) => a.animationName).filter(Boolean));
  const names = [...new Set(running)].sort().join(", ");
  if (reducedMotion === "reduce") check(running.length === 0, "no animation runs");
  else check(["beam-narrow", "confetti-fall", "hop", "pop"].every((n) => running.includes(n)), `reveal animations run: ${names}`);
  await page.waitForTimeout(2600);

  const mouth = page.locator(".char-talk");
  check((await mouth.count()) === 0, "mouth is still before playing");
  await page.getByRole("button", { name: "Play Priya" }).click();
  await mouth.waitFor();
  const heights = [];
  for (let i = 0; i < 12; i++) {
    heights.push(Math.round((await mouth.boundingBox()).height * 10) / 10);
    await page.waitForTimeout(370);
  }
  const state = await page.locator("audio").evaluate((a) => ({ paused: a.paused, at: a.currentTime }));
  check(!state.paused && state.at > 3, `audio is playing (at ${state.at.toFixed(1)}s)`);
  const moved = Math.max(...heights) - Math.min(...heights);
  if (reducedMotion === "reduce") check(moved === 0, `talking mouth shown, held open (height ${heights[0]}px)`);
  else check(moved > 3, `talking mouth moves (height ${Math.min(...heights)} to ${Math.max(...heights)}px)`);

  await page.getByRole("button", { name: "Pause Priya" }).click();
  await page.waitForTimeout(1500);
  check((await mouth.count()) === 0, "mouth stops when the audio is paused");
  check(errors.length === 0, `no page errors ${errors.join("; ")}`);

  const video = page.video();
  await context.close();
  const out = join(OUT, file);
  await video.saveAs(out);
  rmSync(dir, { recursive: true, force: true });
  const bytes = statSync(out).size;
  check(bytes < 3 * 1024 * 1024, `${(bytes / 1024).toFixed(0)} KB`);
}

const browser = await chromium.launch();
// The first visit compiles the page in development; do it before the camera runs.
const warm = await browser.newPage();
await warm.goto(BASE + URL_PATH, { waitUntil: "networkidle" });
await warm.close();
await record(browser, "reveal.webm", "no-preference");
await record(browser, "reveal-reduced-motion.webm", "reduce");
await browser.close();
