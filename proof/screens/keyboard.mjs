// Tabs through every gallery screen: each control must be reachable and show a focus ring.
//   node proof/screens/keyboard.mjs      (needs `next dev` on port 3200)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const BASE = "http://localhost:3200";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
const page = await context.newPage();
await page.goto(`${BASE}/dev/screens`);
const ids = await page.$$eval("a[href^='/dev/screens/']", (links) => links.map((a) => a.getAttribute("href").split("/").pop()));

const failures = [];
let controls = 0;
for (const id of ids) {
  await page.goto(`${BASE}/dev/screens/${id}`, { waitUntil: "networkidle" });
  const expected = await page.evaluate(() => {
    const scope = document.querySelector("dialog[open]") ?? document.body;
    const groups = new Set();
    let n = 0;
    for (const el of scope.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")) {
      if (el.disabled || el.tabIndex < 0 || el.closest("nextjs-portal, [inert]") || !el.getClientRects().length) continue;
      // A radio group is one tab stop (the checked one); arrow keys move inside it.
      if (el.type === "radio") {
        if (groups.has(el.name) || (!el.checked && scope.querySelector(`input[type=radio][name="${el.name}"]:checked`))) continue;
        groups.add(el.name);
      }
      el.dataset.wanted = String(++n);
    }
    return n;
  });
  controls += expected;
  const seen = new Set();
  for (let i = 0; i < expected * 2 + 6 && seen.size < expected; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || !el.dataset.wanted) return null;
      // The ring may sit on the control or on the visible stand-in next to a hidden input.
      const ringed = [el, el.nextElementSibling, el.parentElement, el.closest("label")].some((node) => {
        if (!node) return false;
        const style = getComputedStyle(node);
        return style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2;
      });
      return { n: el.dataset.wanted, ringed, what: (el.getAttribute("aria-label") || el.textContent || el.name || el.type || el.tagName).trim().slice(0, 40) };
    });
    if (!focus) continue;
    if (!focus.ringed && !seen.has(focus.n)) failures.push(`${id}: no focus ring on "${focus.what}"`);
    seen.add(focus.n);
  }
  if (seen.size < expected) failures.push(`${id}: Tab reached ${seen.size} of ${expected} controls`);
}
await browser.close();
console.log(`${ids.length} screens, ${controls} controls, ${failures.length} problems`);
for (const failure of failures) console.log("  ", failure);
writeFileSync(fileURLToPath(new URL("./keyboard.txt", import.meta.url)), `${ids.length} screens, ${controls} controls, ${failures.length} problems\n${failures.join("\n")}\n`);
