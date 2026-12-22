// W5: the link preview names the group, spotlight and question, and never depends on an answer.
import { afterAll, describe, expect, it } from "vitest";
import { answer, Browser, groupOf, ist, resetClock, round, setNow } from "./helpers";

afterAll(resetClock);

const SECRET = "Only-the-spotlight-knows-this-9f3a";

describe("W5: link preview", () => {
  it("is the same page text and picture before and after the spotlight answers", async () => {
    await setNow(ist("2041-05-06T10:00:00"));
    const game = await groupOf(3);
    const { current } = await round(game);
    const preview = async () => {
      const visitor = new Browser();
      const html = (await visitor.get(`/g/${game.token}`)).bytes.toString();
      const tags = html.match(/<meta (property|name)="(og|twitter):[^>]*>/g) ?? [];
      const image = await visitor.get(`/api/og/${game.token}`);
      expect(image.status).toBe(200);
      expect(image.headers.get("content-type")).toBe("image/png");
      return { html, tags: tags.join("\n"), image: image.bytes };
    };

    const before = await preview();
    expect(before.tags).toContain("College idiots on Spotlight");
    expect(before.tags).toContain(`${current.spotlight.name} is on the spot`);
    expect(before.tags).toContain("og:image");

    await answer(game, 2, SECRET);
    const after = await preview();
    expect(after.html).not.toContain(SECRET);
    expect(after.tags).toBe(before.tags);
    expect(after.image.equals(before.image)).toBe(true);
  });
});
