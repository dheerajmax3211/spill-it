// X7: rate limits, counted in the database.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LIMIT_RULES } from "@/server/limit-rules";
import {
  Browser, type Game, type Reply, advance, createGroup, errorOf, groupOf, ist, ok, profile, resetClock, round, setNow, answer, sql,
} from "./helpers";

let game: Game;

beforeAll(async () => {
  // The start of a day, so that no window rolls over in the middle of a test.
  await setNow(ist("2034-03-01T05:30:00"));
  game = await groupOf(3);
});

afterAll(resetClock);

/** Calls until the limit is used up, then expects one refusal. */
async function exhaust(max: number, call: () => Promise<Reply>): Promise<void> {
  for (let i = 0; i < max; i += 10) {
    const batch = await Promise.all(Array.from({ length: Math.min(10, max - i) }, call));
    expect(batch.filter((r) => r.status === 429)).toHaveLength(0);
  }
  expect(errorOf(await call())).toEqual([429, "RATE_LIMITED"]);
}

describe("X7: rate limits", () => {
  it("create", async () => {
    const browser = await Browser.signedIn();
    const body = { ...profile(0), groupName: "Again", timezone: "Asia/Kolkata" };
    await exhaust(LIMIT_RULES.create.max, () => browser.post("/api/groups", body));
    // Another address is unaffected, and the window passes.
    expect((await (await Browser.signedIn()).post("/api/groups", body)).status).toBe(200);
    await advance(LIMIT_RULES.create.windowSeconds * 1000);
    expect((await browser.post("/api/groups", body)).status).toBe(200);
  });

  // Windows of a minute are fixed to the clock, so these start on a fresh one.
  it("link lookup, including the preview picture", async () => {
    await setNow(ist("2034-03-01T12:00:00"));
    const visitor = new Browser();
    await exhaust(LIMIT_RULES.linkLookup.max, () => visitor.get("/api/g/no-such-token"));
    expect(errorOf(await visitor.get(`/api/og/${game.token}`))).toEqual([429, "RATE_LIMITED"]);
    expect((await new Browser().get(`/api/g/${game.token}`)).status).toBe(200);
  });

  it("link preview metadata on the group page stops once the address is over the limit", async () => {
    await setNow(ist("2034-03-01T12:05:00"));
    const visitor = new Browser();
    const page = async () => (await visitor.get(`/g/${game.token}`)).bytes.toString();
    expect(await page()).toContain("College idiots on Spotlight");
    await Promise.all(Array.from({ length: LIMIT_RULES.linkLookup.max }, () => visitor.get("/api/g/no-such-token")));
    expect(await page()).not.toContain("College idiots on Spotlight");
  });

  it("teaser guess", async () => {
    const visitor = new Browser();
    await exhaust(LIMIT_RULES.teaserGuess.max, () => visitor.post(`/api/g/${game.token}/teaser-guess`, { choice: 0 }));
  });

  it("join", async () => {
    const browser = await Browser.signedIn();
    await exhaust(LIMIT_RULES.join.max, () => browser.post("/api/g/no-such-token/join", profile(4)));
  });

  it("upload", async () => {
    const player = (await createGroup()).host;
    await exhaust(LIMIT_RULES.upload.max, () => player.post("/api/media", { contentType: "audio/webm", bytes: 100 }));
  });

  it("conversion", async () => {
    const player = (await createGroup()).host;
    await exhaust(LIMIT_RULES.convert.max, () => player.post("/api/media/00000000-0000-0000-0000-000000000000/complete"));
  });

  it("report", async () => {
    await answer(game, 0);
    const { current, others } = await round(game);
    for (const other of others) ok(await other.post(`/api/rounds/${current.roundId}/guess`, { questionId: current.question.id, choice: 0 }));
    const reporter = others[0]!;
    await exhaust(LIMIT_RULES.report.max, () => reporter.post(`/api/rounds/${current.roundId}/report`));
    expect(await sql`select 1 from reports where round_id = ${current.roundId}`).toHaveLength(1);
  });

  it("seat claim", async () => {
    const browser = await Browser.signedIn();
    await exhaust(LIMIT_RULES.seatClaim.max, () => browser.post("/api/seat/not-a-seat-link"));
  });

  it("gift request", async () => {
    const [friend, asker] = [game.players[1]!, game.players[2]!];
    ok(await friend.patch("/api/me", { birthDay: 8, birthMonth: 3 }));
    await exhaust(LIMIT_RULES.giftRequest.max, () => asker.post(`/api/groups/${game.groupId}/gift-requests`, { forPlayerId: friend.playerId }));
  });

  it("events", async () => {
    await setNow(ist("2034-03-01T12:10:00"));
    const visitor = new Browser();
    await exhaust(LIMIT_RULES.events.max, () => visitor.post("/api/events", { name: "link_opened", token: game.token, visitorId: "limit-visitor-1" }));
  });

  it("stores no addresses", async () => {
    const rows = await sql<{ key: string }[]>`select key from rate_limits`;
    expect(rows.length).toBeGreaterThan(0);
    for (const { key } of rows) expect(key).not.toMatch(/10\.\d+\.\d+/);
  });
});
