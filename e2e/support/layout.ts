import { mkdirSync } from "node:fs";
import { ROOT } from "./env";
import { expect, type Person } from "./world";

export const WIDTHS = [320, 360, 390, 768, 1440] as const;
const SHOTS = `${ROOT}proof/e2e/`;

/** What is wrong with the page at its current width, in words. Runs in the page. */
function faults(): string[] {
  const found: string[] = [];
  const name = (el: Element) => `<${el.tagName.toLowerCase()}> "${(el.textContent ?? "").trim().slice(0, 40)}"`;
  const wide = document.scrollingElement!;
  if (wide.scrollWidth > window.innerWidth) found.push(`the page scrolls sideways: ${wide.scrollWidth}px in ${window.innerWidth}px`);

  const column = document.querySelector(".app-column");
  if (!column) return [...found, "no centred column"];
  const box = column.getBoundingClientRect();
  if (box.width > 440.5) found.push(`the column is ${box.width}px wide, over 440`);
  if (Math.abs(box.left - (document.documentElement.clientWidth - box.right)) > 1) found.push(`the column is not centred: ${box.left} left, ${document.documentElement.clientWidth - box.right} right`);

  const dialog = document.querySelector("dialog[open]");
  const root = dialog ?? column;
  const bounds = root.getBoundingClientRect();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement!;
    if (!node.textContent!.trim() || !parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    // Words meant for screen readers only sit in a one-pixel box.
    const own = parent.getBoundingClientRect();
    if (own.width <= 1.5 && own.height <= 1.5) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.left < bounds.left - 1 || r.right > bounds.right + 1) found.push(`text leaves the screen: ${name(parent)}`);
      const control = parent.closest("button, a, [role=button], label");
      const edge = control?.getBoundingClientRect();
      if (edge && getComputedStyle(control!).display !== "inline" && (r.left < edge.left - 1 || r.right > edge.right + 1 || r.top < edge.top - 4 || r.bottom > edge.bottom + 4))
        found.push(`text spills out of its control: ${name(control!)}`);
    }
    // Cut off: some of the words themselves lie outside a box that hides what overflows it.
    for (let el: Element | null = parent; el && el !== root; el = el.parentElement) {
      const style = getComputedStyle(el);
      const clip = el.getBoundingClientRect();
      const hidesX = /hidden|clip/.test(style.overflowX);
      const hidesY = /hidden|clip/.test(style.overflowY);
      for (const r of range.getClientRects()) {
        if ((hidesX && (r.left < clip.left - 1 || r.right > clip.right + 1)) || (hidesY && (r.top < clip.top - 4 || r.bottom > clip.bottom + 4))) found.push(`text is cut off: ${name(parent)}`);
      }
    }
  }
  for (const el of root.querySelectorAll("button, a, input, textarea, [role=spinbutton]")) {
    if (!el.checkVisibility()) continue;
    const r = el.getBoundingClientRect();
    if (r.left < bounds.left - 1 || r.right > bounds.right + 1) found.push(`a control leaves the screen: ${name(el)}`);
  }
  return [...new Set(found)];
}

/** Checks one real screen at all five widths, and keeps pictures at three of them. */
export async function checkLayout(who: Person, screen: string): Promise<void> {
  const { page } = who;
  const before = page.viewportSize()!;
  mkdirSync(SHOTS, { recursive: true });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width >= 768 ? 900 : 844 });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect.soft(await page.evaluate(faults), `${screen} at ${width}px`).toEqual([]);
    if (width === 320 || width === 390 || width === 1440) {
      await page.screenshot({ path: `${SHOTS}${screen}--${width}.jpg`, type: "jpeg", quality: 60, scale: "css", animations: "disabled" });
    }
  }
  await page.setViewportSize(before);
}
