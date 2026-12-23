// The product is called Spill It. "The spotlight" stays as the name of a player's turn.
import { describe, expect, it } from "vitest";
import { Browser } from "./helpers";

const page = async (path: string) => (await new Browser().get(path)).bytes.toString();
const title = (html: string) => /<title>([^<]*)<\/title>/.exec(html)?.[1];

describe("product name", () => {
  it.each([
    ["/", "Spill It"],
    ["/new", "Start a group · Spill It"],
    ["/privacy", "Privacy · Spill It"],
    ["/terms", "Terms · Spill It"],
  ])("titles %s once", async (path, expected) => {
    expect(title(await page(path))).toBe(expected);
  });

  it("never shows the old name as the product", async () => {
    for (const path of ["/", "/privacy", "/terms"]) {
      const html = await page(path);
      expect(html).not.toMatch(/\bSpotlight\b|>spotlight</);
    }
    expect(await page("/privacy")).toContain("Spill It");
  });
});
