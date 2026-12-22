import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import tokens from "./tokens.json";
import { themeCss } from "./theme-css";

const src = fileURLToPath(new URL("..", import.meta.url));
const design = fileURLToPath(new URL("../../../design/tokens.json", import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/*
 * Radii, spacing, hairlines and repeated sizes must come from the theme. What this does NOT
 * catch, on purpose or by limit:
 *  - a width, height or position written once (w-[178px], top-[242px], left-[calc(50%+72px)]),
 *    and Tailwind's numbered widths and heights (h-9, w-20);
 *  - numbers given to components and drawings (size={104}, height={54}, rx={11}, strokeWidth);
 *  - shadows, outlines and blurs, and the few sizes base.css names for itself (44px, 440px);
 *  - anything put together while the app runs.
 */
const theme = readFileSync(join(src, "ui/theme.css"), "utf8");
const named = (kind: string) => [...theme.matchAll(new RegExp(`--${kind}-([\\w-]+):`, "g"))].map((m) => m[1]!);
const RADII = new Set([...named("radius"), "full", "none"]);
const STEPS = new Set([...named("spacing"), "0", "px", "auto"]);

const BEFORE = String.raw`(?<![\w.\-])`;
const SPACING = new RegExp(`${BEFORE}-?(?:scroll-)?(?:gap-x|gap-y|gap|space-x|space-y|p[xytrblse]?|m[xytrblse]?)-(\\[[^\\]]*\\]|\\d+(?:\\.\\d+)?(?![\\w/])|d\\d+)`, "g");
const RADIUS = new RegExp(`${BEFORE}rounded(?:-(?:tl|tr|bl|br|ss|se|es|ee|t|r|b|l|s|e))?(?:-(\\[[^\\]]*\\]|\\([^)]*\\)|[\\w]+))?(?![\\w\\-\\[(])`, "g");

/** Every value in one source file that should have been a name from the theme. */
function rawValues(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, "");
  const found: string[] = [];
  for (const [whole, value] of code.matchAll(SPACING)) {
    // An arbitrary value may only combine theme variables and the device's safe area.
    const ok = value!.startsWith("[") ? !/\d/.test(value!.replace(/(?:var|env)\([^()]*\)/g, "")) : STEPS.has(value!);
    if (!ok) found.push(whole);
  }
  // A bare "rounded" only counts inside a class list, not in a sentence.
  for (const [whole, value] of code.matchAll(RADIUS)) if (value ? !RADII.has(value) : whole !== "rounded" || /className="[^"]*(?<![\w-])rounded(?![\w-])/.test(code)) found.push(whole);
  const others = [
    /(?<![\w-])border(?:-[trblxy])?-\[\d[^\]]*\]/g,
    /(?<![\w-])text-\[\d[^\]]*(?:px|rem)\]/g,
    /\b(?:borderRadius|padding\w*|margin\w*|gap|rowGap|columnGap)\s*:\s*["'`]?-?[\d.]*[1-9]/g,
    /(?<![\w-])(?:border-radius|padding|margin|gap|row-gap|column-gap)(?:-[a-z-]+)?\s*:[^;{}]*?\d(?:px|rem|em)\b/g,
  ];
  for (const pattern of others) found.push(...[...code.matchAll(pattern)].map((m) => m[0]));
  return found;
}

const SIZE = /(?<![\w-])(?:min-w|min-h|max-w|max-h|size|w|h)-\[\d+(?:\.\d+)?(?:px|rem)\]/g;

function sources(): [string, string][] {
  return ["ui", "client", "app"]
    .flatMap((dir) => files(join(src, dir)))
    .map((path) => relative(src, path))
    .filter((path) => !path.startsWith("app/api/") && !/\.test\.tsx?$/.test(path) && /\.(tsx?|css)$/.test(path))
    .filter((path) => path !== "ui/theme.css" && path !== "ui/theme-css.ts")
    .map((path) => [path, readFileSync(join(src, path), "utf8")]);
}

describe("design tokens", () => {
  it("theme.css is what tokens.json generates (run `node src/ui/gen-theme.mjs`)", () => {
    expect(readFileSync(join(src, "ui/theme.css"), "utf8")).toBe(themeCss());
  });

  it.runIf(statSync(design, { throwIfNoEntry: false }))("keeps every value of the design's tokens", () => {
    const original = JSON.parse(readFileSync(design, "utf8")) as Record<string, unknown>;
    expect(tokens).toMatchObject(original);
  });

  it("no colour is written anywhere else", () => {
    const generated = new Set(["ui/tokens.json", "ui/theme.css", "app/icon.svg"]);
    const stray = ["ui", "client", "app"]
      .flatMap((dir) => files(join(src, dir)))
      .map((path) => relative(src, path))
      .filter((path) => !path.startsWith("app/api/") && !generated.has(path) && /\.(tsx?|css|svg|json)$/.test(path))
      .filter((path) => !path.endsWith(".test.ts"))
      .filter((path) => /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?![-\w])|\b(?:rgb|hsl)a?\(/i.test(readFileSync(join(src, path), "utf8")));
    expect(stray).toEqual([]);
  });

  it("the theme has every radius and spacing step of the design", () => {
    for (const [name, px] of Object.entries(tokens.radius)) expect(theme).toContain(`--radius-${name}: ${px}px;`);
    for (const px of tokens.space) expect(theme).toContain(`--spacing-${px / 4}: ${px / 16}rem;`);
  });

  // A spacing or width name makes utilities with every prefix: "block" would size every `inline-block`.
  it("no theme name is a CSS word", () => {
    const words = ["auto", "block", "contents", "dense", "fit", "flex", "flow", "grid", "hidden", "inline", "list", "max", "min", "none", "reverse", "screen", "table", "wrap"];
    expect([...named("spacing"), ...named("container")].filter((name) => words.includes(name!))).toEqual([]);
  });

  it("no radius or spacing is written as a raw value", () => {
    const stray = sources().flatMap(([path, source]) => rawValues(source).map((value) => `${path}: ${value}`));
    expect(stray).toEqual([]);
  });

  it("no size is written as a raw value twice", () => {
    const seen = new Map<string, number>();
    for (const [, source] of sources()) for (const [value] of source.matchAll(SIZE)) seen.set(value, (seen.get(value) ?? 0) + 1);
    expect([...seen].filter(([, times]) => times > 1)).toEqual([]);
  });

  it("the check above catches raw values, and allows the theme's names", () => {
    const bad = ["mt-[18px]", "short:-mt-1.5", "p-[1rem]", "gap-5", "pb-[max(env(safe-area-inset-bottom),1rem)]", "mt-d12", "rounded-[20px]", "rounded-t-[28px]", "rounded-lg", "border-[1.5px]", "text-[18px]"];
    for (const value of bad) expect(rawValues(`<p className="${value}" />`), value).not.toEqual([]);
    expect(rawValues('<p className="rounded" />')).not.toEqual([]);
    expect(rawValues("<p style={{ marginTop: 12 }} />")).not.toEqual([]);
    expect(rawValues(".a { padding: 0 12px; }")).not.toEqual([]);
    const good = "mt-4 -mx-6 short:mt-d18 gap-0! mb-lip rounded-card rounded-t-sheet rounded-full p-0 m-auto pb-[env(safe-area-inset-bottom)] pb-[max(env(safe-area-inset-bottom),var(--spacing-4))] border-hair w-[178px]";
    expect(rawValues(`<p className="${good}" />`)).toEqual([]);
  });
});
