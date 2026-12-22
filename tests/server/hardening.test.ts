// The reviews' S3–S5, S8–S10, M2, M5 and M7, and the story's mediaId.
import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { CreateMediaResult, Recordings, RemoveMemberResult, Story } from "@/contract/api";
import { testEnv } from "./config";
import {
  Browser, HOUR, advance, answer, errorOf, groupOf, guess, ist, ok, profile, resetClock, round, setNow, sql, today, uploadAudio,
} from "./helpers";
import { tone } from "./tone";

afterAll(resetClock);

const files = (mediaId: string) => sql`select name from storage.objects where bucket_id = 'audio' and name like ${`%${mediaId}%`}`;

async function rawUpload(who: Browser, seconds: number) {
  const bytes = new Uint8Array(tone(seconds));
  const made = ok(await who.post<CreateMediaResult>("/api/media", { contentType: "audio/webm", bytes: bytes.length }));
  const put = () => fetch(made.uploadUrl, { method: "PUT", headers: { "Content-Type": "audio/webm" }, body: bytes });
  expect((await put()).status).toBe(200);
  return { id: made.mediaId, put };
}

describe("S3: a removed member stays out", () => {
  it("gets a new group link with the removal, and the old one stops working", async () => {
    await setNow(ist("2043-01-05T10:00:00"));
    const game = await groupOf(4);
    const removed = game.players[3]!;
    const reply = ok(await game.host.del<RemoveMemberResult>(`/api/groups/${game.groupId}/members/${removed.playerId}`));
    expect(reply).toEqual({ ok: true, token: (await today(game)).group.token });
    expect(reply.token).not.toBe(game.token);
    expect(errorOf(await removed.post(`/api/g/${game.token}/join`, profile(6)))).toEqual([404, "NOT_FOUND"]);
  });
});

describe("S4 and S5: a deleted recording leaves no file", () => {
  it("when it is deleted while converting", async () => {
    const { host } = await groupOf(1);
    const { id } = await rawUpload(host, 19);
    const converting = host.post(`/api/media/${id}/complete`);
    await sleep(120);
    ok(await host.del(`/api/media/${id}`));
    expect((await converting).status).not.toBe(500);
    expect(await files(id)).toHaveLength(0);
  });

  it("when its upload URL is used again", async () => {
    const { host } = await groupOf(1);
    const { id, put } = await rawUpload(host, 2);
    ok(await host.post(`/api/media/${id}/complete`));
    expect((await put()).status).toBeGreaterThanOrEqual(400);
    ok(await host.del(`/api/media/${id}`));
    expect((await put()).status).toBeGreaterThanOrEqual(400);
    expect(await files(id)).toHaveLength(0);
  });
});

describe("S8: one upload, one conversion", () => {
  it("converts once however many times completion is asked for at once", async () => {
    const { host } = await groupOf(1);
    const { id } = await rawUpload(host, 3);
    Object.assign(process.env, testEnv);
    const audio = await import("@/server/audio");
    const spy = vi.fn(audio.convertRecording);
    vi.resetModules();
    vi.doMock("@/server/audio", () => ({ ...audio, convertRecording: spy }));
    const { completeUpload } = await import("@/server/media");
    const owner = { id: host.playerId, displayName: "Priya", colour: "accent", accessory: "tuft", birthDay: null, birthMonth: null, authUserId: "", since: new Date(0) } as const;
    const results = await Promise.all(Array.from({ length: 5 }, () => completeUpload(owner, id)));
    vi.doUnmock("@/server/audio");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(new Set(results.map((r) => r.durationMs))).toEqual(new Set([3000]));
  });
});

describe("S9: a former member", () => {
  it("does not learn the group's new name from their recordings", async () => {
    await setNow(ist("2043-01-12T10:00:00"));
    const game = await groupOf(4);
    const { current, spotlight } = await round(game);
    const { mediaId } = await uploadAudio(spotlight, tone(2), "audio/webm");
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId }));
    expect(ok(await spotlight.get<Recordings>("/api/me/recordings")).items[0]!.groupName).toBe("College idiots");
    ok(await spotlight.post(`/api/groups/${game.groupId}/leave`));
    ok(await game.host.patch(`/api/groups/${game.groupId}`, { name: "Renamed since" }));
    expect(ok(await spotlight.get<Recordings>("/api/me/recordings")).items[0]!.groupName).toBe("A group you left");
  });
});

describe("S10: bad input is refused, not a server error", () => {
  it("handles NUL characters, odd cursors and invisible names", async () => {
    await setNow(ist("2043-01-19T10:00:00"));
    const game = await groupOf(3);
    const browser = await Browser.signedIn();
    const { current, spotlight } = await round(game);
    const cursor = Buffer.from(`2043-01-01T00:00:00Z|${"-".repeat(36)}`).toString("base64url");
    const farPast = Buffer.from("-271821-04-20T00:00:00.000Z|00000000-0000-4000-8000-000000000000").toString("base64url");
    const attempts: [string, () => Promise<{ status: number }>][] = [
      ["link", () => browser.get("/api/g/%00")],
      ["preview image", () => browser.get("/api/og/%00")],
      ["group page", () => browser.get("/g/%00")],
      ["join", () => browser.post("/api/g/%00/join", profile(1))],
      ["teaser guess", () => browser.post("/api/g/%00/teaser-guess", { choice: 0 })],
      ["event", () => browser.post("/api/events", { name: "link_opened", token: "a\u0000b", visitorId: "visitor-1234" })],
      ["media type", () => game.host.post("/api/media", { contentType: "audio/webm;\u0000", bytes: 10 })],
      ["story cursor", () => game.host.get(`/api/groups/${game.groupId}/story?cursor=${cursor}`)],
      ["story cursor year", () => game.host.get(`/api/groups/${game.groupId}/story?cursor=${farPast}`)],
      ["group name", () => browser.post("/api/groups", { ...profile(0), groupName: "a\u0000", timezone: "Asia/Kolkata" })],
    ];
    for (const [what, attempt] of attempts) expect((await attempt()).status, what).toBeLessThan(500);
    // L5: an offset is not a timezone name, and the database would read its sign the other way.
    expect((await browser.post("/api/groups", { ...profile(0), groupName: "x", timezone: "+05:30" })).status).toBe(400);
    for (const name of ["\u200b\u200b", "\u2800", "\u3164"]) {
      expect(errorOf(await game.host.patch("/api/me", { name })), JSON.stringify(name)).toEqual([400, "VALIDATION"]);
    }
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 0, text: "a\u0000b\nc" }));
    expect((await today(game, spotlight)).current!.myAnswer!.text).toBe("a b\nc");
  });
});

describe("M2: a typed answer can be deleted by the person who wrote it", () => {
  it("shows as removed; other members cannot do it", async () => {
    await setNow(ist("2043-01-26T10:00:00"));
    const game = await groupOf(4);
    await setNow(ist("2043-01-27T09:00:00"));
    const { current, spotlight, others } = await round(game);
    await answer(game, 1, "Words I regret");
    for (const other of others) ok(await guess(game, other, 1));
    const member = others.find((o) => o !== game.host)!;
    expect(errorOf(await member.del(`/api/rounds/${current.roundId}/clip`))).toEqual([403, "FORBIDDEN"]);
    ok(await spotlight.del(`/api/rounds/${current.roundId}/clip`));
    const story = ok(await member.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(story.items.find((i) => i.roundId === current.roundId)).toMatchObject({ text: null, removed: true, answer: 1 });
    expect(await sql`select 1 from answers where round_id = ${current.roundId} and text is not null`).toHaveLength(0);
  });
});

describe("the story's mediaId", () => {
  it("names the recording to its author only, until it is removed", async () => {
    await setNow(ist("2043-01-29T10:00:00"));
    const game = await groupOf(3);
    const { current, spotlight, others } = await round(game);
    const { mediaId } = await uploadAudio(spotlight, tone(2), "audio/webm");
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId }));
    for (const other of others) ok(await guess(game, other, 1));
    const item = async (who: Browser) =>
      ok(await who.get<Story>(`/api/groups/${game.groupId}/story`)).items.find((i) => i.roundId === current.roundId)!;
    expect(await item(spotlight)).toMatchObject({ mine: true, mediaId });
    expect(await item(others[0]!)).toMatchObject({ mine: false, mediaId: null });
    ok(await spotlight.del(`/api/media/${mediaId}`));
    expect(await item(spotlight)).toMatchObject({ removed: true, mediaId: null });
  });
});

describe("M5: recordings that never became an answer", () => {
  it("are cleared an hour later, and answered ones are kept", async () => {
    await setNow(ist("2043-02-02T10:00:00"));
    const game = await groupOf(3);
    const { current, spotlight } = await round(game);
    const unused = await uploadAudio(spotlight, tone(2), "audio/webm");
    const used = await uploadAudio(spotlight, tone(2), "audio/webm");
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId: used.mediaId }));
    await advance(HOUR + 60_000);
    // Clean-up runs on the next upload, the uploader's own files first.
    ok(await spotlight.post("/api/media", { contentType: "audio/webm", bytes: 100 }));
    expect(await files(unused.mediaId)).toHaveLength(0);
    expect(await files(used.mediaId)).toHaveLength(1);
  });
});

describe("M7: the story", () => {
  it("costs the same number of database and storage calls however long it is", async () => {
    await setNow(ist("2043-02-09T09:00:00"));
    const game = await groupOf(3);
    Object.assign(process.env, testEnv);
    const { db } = await import("@/server/db");
    const { story } = await import("@/server/views");
    const { playerFor } = await import("@/server/session");
    let queries = 0;
    db().options.debug = () => void queries++;
    const real = globalThis.fetch;
    let storage = 0;
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      if (String(input instanceof Request ? input.url : input).includes("/storage/v1/object/sign")) storage++;
      return real(input, init);
    });
    const viewer = (await playerFor(db(), await game.host.authUserId()))!;
    const cost = async () => {
      queries = storage = 0;
      const result = await story(viewer, game.groupId, null);
      return { items: result.items.length, audible: result.items.filter((i) => i.audio).length, queries, storage };
    };

    const playDay = async (day: number) => {
      await setNow(ist(`2043-02-${String(day).padStart(2, "0")}T09:00:00`));
      const { current, spotlight, others } = await round(game);
      const { mediaId } = await uploadAudio(spotlight, tone(1.5), "audio/webm");
      ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId }));
      for (const other of others) ok(await guess(game, other, 1));
    };
    await playDay(9);
    const short = await cost();
    for (const day of [10, 11, 12, 13]) await playDay(day);
    const long = await cost();
    spy.mockRestore();

    expect(long.items).toBe(short.items + 4);
    expect(long.audible).toBe(short.audible + 4);
    expect({ queries: long.queries, storage: long.storage }).toEqual({ queries: short.queries, storage: short.storage });
  });
});
