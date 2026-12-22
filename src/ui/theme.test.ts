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
});
