// Screenshots every gallery screen and state, checks layout and accessibility, and puts each
// 390px shot beside its design PNG. The WxH sizes are what real phone browsers leave a page:
// there the whole page is not captured, only what is on screen, and each screen's main action
// ([data-main]) has to be in it, uncovered.
//   node proof/screens/shoot.mjs [--only 01-landing,16-today-reveal] [--sizes 390,360x640]
// Needs the dev server: NEXT_DIST_DIR=.next-ui pnpm exec next dev -p 3200
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const design = join(here, "../../../design/screens");
const base = process.env.GALLERY_URL ?? "http://localhost:3200";
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1].split(",") : null;
};
const SIZES = {
  320: [320, 640],
  360: [360, 740],
  390: [390, 844],
  768: [768, 1024],
  1440: [1440, 900],
  "360x640": [360, 640],
  "375x667": [375, 667],
  "390x664": [390, 664],
  "390x780": [390, 780],
  "320x568": [320, 568],
};
const sizes = arg("sizes") ?? Object.keys(SIZES);

const browser = await chromium.launch();
const open = (size) => {
  const [width, height] = SIZES[size];
  return browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", deviceScaleFactor: 1 });
};

const index = await (await open(390)).newPage();
await index.goto(`${base}/dev/screens`);
const all = await index.locator("main a").allTextContents();
const ids = arg("only") ?? all;

/** Text that runs off the side, or is cut by its own box. */
const layoutProblems = () => {
  const problems = [];
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > vw) problems.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${vw})`);
  const root = document.querySelector("dialog[open]") ?? document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || !el || el.closest(".sr-only, script, style, nextjs-portal, svg")) continue;
    // Words meant for screen readers only sit in a one-pixel box (short:sr-only).
    const own = el.getBoundingClientRect();
    if (own.width <= 1.5 && own.height <= 1.5) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.left < -0.5 || rect.right > vw + 0.5) problems.push(`off screen: "${node.textContent.trim().slice(0, 40)}" ${Math.round(rect.left)}..${Math.round(rect.right)}`);
    }
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") problems.push(`cut: "${node.textContent.trim().slice(0, 40)}"`);
  }
  return [...new Set(problems)];
};

/** The main action must be on screen as the page opens, with nothing over it. */
const hiddenActions = () => {
  const root = document.querySelector("dialog[open]") ?? document.body;
  const problems = [];
  for (const el of root.querySelectorAll("[data-main]")) {
    const rect = el.getBoundingClientRect();
    const name = (el.getAttribute("aria-label") ?? el.textContent).trim().slice(0, 40);
    const hit = (y) => el.contains(document.elementFromPoint(rect.left + rect.width / 2, y));
    if (rect.top < 0 || rect.bottom > innerHeight) problems.push(`main action off screen: "${name}" ${Math.round(rect.top)}..${Math.round(rect.bottom)} of ${innerHeight}`);
    else if (!hit(rect.top + 6) || !hit(rect.bottom - 6)) problems.push(`main action covered: "${name}"`);
  }
  // What is wrong must be readable without hunting for it: the first message, whole.
  const message = [...root.querySelectorAll('[role="alert"]')].find((el) => el.textContent.trim());
  if (message) {
    const rect = message.getBoundingClientRect();
    // Short of the edges: a neighbouring control's touch area may reach a few pixels in.
    const seen = [rect.top + 3, rect.bottom - 6].every((y) => message.contains(document.elementFromPoint(rect.left + rect.width / 2, y)));
    if (!seen) problems.push(`message hidden: "${message.textContent.trim().slice(0, 40)}" ${Math.round(rect.top)}..${Math.round(rect.bottom)} of ${innerHeight}`);
  }
  // At rest, no character goes under the top bar and nothing typed into goes under a docked bar.
  const meet = (a, b) => a.width && b.width && a.left < b.right && a.right > b.left && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
  for (const drawing of root.querySelectorAll(".char-body")) {
    const parts = [...drawing.closest("svg").querySelectorAll("path, circle, ellipse, rect")].map((e) => e.getBoundingClientRect());
    for (const pill of root.querySelectorAll("header button, header a")) {
      if (parts.some((part) => meet(part, pill.getBoundingClientRect()))) problems.push("character under the top bar");
    }
  }
  // The text box goes with its label and count. The other way of answering is part of the check:
  // it must not sit behind a button dock or the tab bar.
  const bars = [...root.querySelectorAll(".sticky, nav")];
  const typed = [...root.querySelectorAll("textarea")].map((e) => [e.parentElement, "text box"]);
  const buttons = (words) => [...root.querySelectorAll("button")].filter((e) => e.textContent.trim() === words);
  const other = buttons("Use the mic instead").map((e) => [e, "way back to the mic"]);
  // With the mic: its hint and "Type it instead", which share a box.
  const spoken = buttons("Type it instead").map((e) => [e.parentElement, "mic hint or \"Type it instead\""]);
  for (const [el, what] of [...typed, ...other, ...spoken]) {
    if (bars.some((bar) => !bar.contains(el) && meet(el.getBoundingClientRect(), bar.getBoundingClientRect()))) problems.push(`${what} behind a docked bar`);
  }
  return [...new Set(problems)];
};

const report = {};
for (const size of sizes) {
  const context = await open(size);
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const id of ids) {
    errors.length = 0;
    const response = await page.goto(`${base}/dev/screens/${id}`, { waitUntil: "load" });
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const problems = response.status() === 200 ? await page.evaluate(layoutProblems) : [`HTTP ${response.status()}`];
    if (response.status() === 200) problems.push(...(await page.evaluate(hiddenActions)));
    await page.screenshot({ path: join(here, `${id}--${size}.png`), fullPage: !size.includes("x") });
    const entry = (report[id] ??= { layout: {}, console: [], axe: {} });
    if (problems.length) entry.layout[size] = problems;
    entry.console.push(...errors.map((e) => `${size}: ${e.slice(0, 300)}`));
    if (size === "390" || size === "320" || size === "360x640") {
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
      entry.axe[size] = axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} :: ${n.failureSummary?.split("\n")[1]?.trim()}`) }));
    }
  }
  await context.close();
}

// Design on the left, app on the right.
if (sizes.includes("390")) {
  const side = join(here, "side-by-side");
  mkdirSync(side, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 804, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const data = (path) => `data:image/png;base64,${readFileSync(path).toString("base64")}`;
  for (const id of ids) {
    const reference = join(design, `${id}.png`);
    if (!existsSync(reference)) continue;
    await page.setContent(
      `<body style="margin:0;background:white;display:flex;gap:24px;align-items:flex-start"><img src="${data(reference)}" width="390"><img src="${data(join(here, `${id}--390.png`))}" width="390"></body>`,
    );
    await page.screenshot({ path: join(side, `${id}.png`), fullPage: true });
  }
  await context.close();
}

await browser.close();

if (!arg("only")) writeFileSync(join(here, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
let layout = 0;
let serious = 0;
for (const [id, entry] of Object.entries(report)) {
  for (const [width, problems] of Object.entries(entry.layout)) {
    layout += problems.length;
    console.log(`LAYOUT ${id} @${width}: ${problems.join(" | ")}`);
  }
  for (const [width, violations] of Object.entries(entry.axe)) {
    for (const v of violations) {
      if (v.impact === "serious" || v.impact === "critical") serious++;
      console.log(`AXE ${v.impact} ${id} @${width}: ${v.id} ${v.nodes.join(" || ")}`);
    }
  }
  if (entry.console.length) console.log(`CONSOLE ${id}: ${[...new Set(entry.console)].join(" | ")}`);
}
console.log(`${ids.length} screens x ${sizes.length} sizes. layout problems: ${layout}; serious or critical axe violations: ${serious}`);
