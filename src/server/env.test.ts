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

describe("the public address", () => {
  // Vercel lists domains without "https://"; pasted like that, shared links and previews break.
  it.each(["spill-it.example", "localhost:3000"])("is refused without http(s)://, as %j", (address) => {
    vi.stubEnv("APP_URL", address);
    expect(() => env.appUrl).toThrow(/APP_URL must start with https:\/\//);
  });

  it("drops a trailing slash", () => {
    vi.stubEnv("APP_URL", "https://spill-it.example/");
    expect(env.appUrl).toBe("https://spill-it.example");
  });
});
