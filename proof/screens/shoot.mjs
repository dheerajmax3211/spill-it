// Screenshots every gallery screen and state, checks layout and accessibility, and puts each
// 390px shot beside its design PNG.
//   node proof/screens/shoot.mjs [--only 01-landing,16-today-reveal] [--widths 390]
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
const HEIGHTS = { 320: 640, 360: 740, 390: 844, 768: 1024, 1440: 900 };
const widths = (arg("widths") ?? Object.keys(HEIGHTS)).map(Number);

const browser = await chromium.launch();
const open = async (width) => {
  const context = await browser.newContext({ viewport: { width, height: HEIGHTS[width] }, reducedMotion: "reduce", deviceScaleFactor: 1 });
  return context;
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
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.left < -0.5 || rect.right > vw + 0.5) problems.push(`off screen: "${node.textContent.trim().slice(0, 40)}" ${Math.round(rect.left)}..${Math.round(rect.right)}`);
    }
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") problems.push(`cut: "${node.textContent.trim().slice(0, 40)}"`);
  }
  return [...new Set(problems)];
};

const report = {};
for (const width of widths) {
  const context = await open(width);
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
    await page.screenshot({ path: join(here, `${id}--${width}.png`), fullPage: true });
    const entry = (report[id] ??= { layout: {}, console: [], axe: {} });
    if (problems.length) entry.layout[width] = problems;
    entry.console.push(...errors.map((e) => `${width}: ${e.slice(0, 300)}`));
    if (width === 390 || width === 320) {
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
      entry.axe[width] = axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} :: ${n.failureSummary?.split("\n")[1]?.trim()}`) }));
    }
  }
  await context.close();
}

// Design on the left, app on the right.
if (widths.includes(390)) {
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
console.log(`${ids.length} screens x ${widths.length} widths. layout problems: ${layout}; serious or critical axe violations: ${serious}`);
