// Lighthouse, mobile, on a real group link page (U12), against a production build:
//   NEXT_DIST_DIR=.next-ui pnpm exec next build
//   APP_URL=http://localhost:3200 NEXT_DIST_DIR=.next-ui pnpm exec next start -p 3200
//   node proof/screens/lighthouse.mjs
// It makes a group with a recorded first answer, so the page audited is what a visitor gets.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import lighthouse from "lighthouse";

const BASE = process.argv[2] ?? "http://localhost:3200";
const RUNS = 3;
const PORT = 9333;
const out = fileURLToPath(new URL("./lighthouse/", import.meta.url));
mkdirSync(out, { recursive: true });

async function newGroupLink() {
  const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const context = await browser.newContext({ baseURL: BASE, permissions: ["microphone"], viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/new");
  await page.getByLabel("Your name").fill("Asha");
  await page.getByLabel("Group name").fill("Lighthouse crew");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/setup=answer/);
  await page.getByRole("group", { name: "Pick one" }).getByRole("button").first().click();
  await page.getByRole("button", { name: "Record your answer" }).click();
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: "Stop recording" }).click();
  await page.getByRole("button", { name: "Use this one" }).click();
  await expect(page.getByRole("heading", { name: "Now make them sweat" })).toBeVisible({ timeout: 30_000 });
  const id = new URL(page.url()).pathname.split("/")[2];
  const token = await page.evaluate((group) => fetch(`/api/groups/${group}/today`).then((r) => r.json()).then((v) => v.group.token), id);
  await browser.close();
  return `${BASE}/g/${token}`;
}

const url = await newGroupLink();
const runs = [];
for (let i = 0; i < RUNS; i++) {
  // A new browser each time: an empty cache and no seat, like someone tapping the link in a chat.
  const chrome = await chromium.launch({ channel: "chromium", args: [`--remote-debugging-port=${PORT}`] });
  const { lhr, report } = await lighthouse(url, {
    port: PORT,
    onlyCategories: ["performance", "accessibility"],
    output: ["html", "json"],
    logLevel: "error",
    enableErrorReporting: false,
  });
  await chrome.close();
  const value = (id) => lhr.audits[id].displayValue;
  const run = {
    performance: Math.round(lhr.categories.performance.score * 100),
    accessibility: Math.round(lhr.categories.accessibility.score * 100),
    line: `FCP ${value("first-contentful-paint")}, LCP ${value("largest-contentful-paint")}, TBT ${value("total-blocking-time")}, CLS ${value("cumulative-layout-shift")}, SI ${value("speed-index")}`,
    lhr,
    report,
  };
  runs.push(run);
  console.log(`run ${i + 1}: performance ${run.performance}, accessibility ${run.accessibility}, ${run.line}`);
}

// Keep the run with the middle performance score.
const median = [...runs].sort((a, b) => a.performance - b.performance)[Math.floor(RUNS / 2)];
writeFileSync(`${out}group-link.html`, median.report[0]);
writeFileSync(`${out}group-link.json`, median.report[1]);
writeFileSync(
  `${out}scores.txt`,
  [
    `Lighthouse ${median.lhr.lighthouseVersion}, mobile defaults (simulated slow 4G, 4x CPU), production build, ${median.lhr.fetchTime}`,
    "Page: /g/[token], a first visit by someone with no seat",
    ...runs.map((r, i) => `run ${i + 1}: performance ${r.performance}, accessibility ${r.accessibility}, ${r.line}`),
    `median: performance ${median.performance}, accessibility ${median.accessibility}`,
    "",
  ].join("\n"),
);
console.log(`median: performance ${median.performance}, accessibility ${median.accessibility}`);

for (const category of Object.values(median.lhr.categories)) {
  for (const ref of category.auditRefs) {
    const audit = median.lhr.audits[ref.id];
    if (audit.score !== null && audit.score < 0.9 && ref.group !== "hidden") {
      console.log(`  ${category.id}: ${ref.id} = ${audit.score} ${audit.displayValue ?? ""}`);
    }
  }
}
process.exit(median.performance >= 85 && median.accessibility >= 95 ? 0 : 1);
