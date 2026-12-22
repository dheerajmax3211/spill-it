import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("B6: the gift button", () => {
  it.each([
    [undefined, "919000000000", false],
    ["false", "919000000000", false],
    ["yes", "919000000000", false],
    ["true", "", false],
    ["true", "  ", false],
    ["true", "+91 90000 00000", true],
  ])("flag %s with number %j shows: %s", (flag, number, shown) => {
    vi.stubEnv("GIFT_REQUEST_ENABLED", flag);
    vi.stubEnv("OWNER_WHATSAPP", number);
    expect(env.giftsAvailable).toBe(shown);
  });

  it("keeps only the digits of the owner's number", () => {
    vi.stubEnv("OWNER_WHATSAPP", "+91 90000-00000");
    expect(env.ownerWhatsapp).toBe("919000000000");
  });

  it("refuses a short signing secret", () => {
    vi.stubEnv("TOKEN_SECRET", "too-short");
    expect(() => env.tokenSecret).toThrow(/32/);
  });
});
