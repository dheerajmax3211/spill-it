import { describe, expect, it } from "vitest";
import { ACCESSORIES, COLOURS, type Look } from "@/contract/api";
import { suggestLook } from "./looks";

const key = (l: Look) => `${l.colour}-${l.accessory}`;

describe("suggestLook", () => {
  it("never repeats a combination while a group of 20 fills up", () => {
    const taken: Look[] = [];
    for (let i = 0; i < 20; i++) {
      const look = suggestLook(taken);
      expect(taken.map(key)).not.toContain(key(look));
      taken.push(look);
    }
  });

  it("uses every colour and accessory once before repeating one", () => {
    const taken: Look[] = [];
    for (let i = 0; i < 8; i++) taken.push(suggestLook(taken));
    expect(new Set(taken.map((l) => l.colour)).size).toBe(COLOURS.length);
    expect(new Set(taken.map((l) => l.accessory)).size).toBe(ACCESSORIES.length);
  });

  it("finds the last free combination", () => {
    const all = COLOURS.flatMap((colour) => ACCESSORIES.map((accessory) => ({ colour, accessory })));
    const free = all[37]!;
    expect(suggestLook(all.filter((l) => l !== free))).toEqual(free);
  });
});
