// A3, A4 and X9: what the server does with a recording, checked with ffprobe.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Me, Recordings, Story } from "@/contract/api";
import { testEnv } from "./config";
import {
  type Browser, type Game, errorOf, groupOf, guess, ist, ok, resetClock, round, setNow, sql, today, uploadAudio,
} from "./helpers";
import { probe, tone } from "./tone";

let game: Game;
let player: Browser;
const dir = mkdtempSync(join(tmpdir(), "spotlight-audio-test-"));

beforeAll(async () => {
  await setNow(ist("2035-01-08T10:00:00"));
  game = await groupOf(3);
  player = game.players[1]!;
});

afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await resetClock();
});

const objects = async (mediaId: string) =>
  (await sql`select name from storage.objects where bucket_id = 'audio' and name like ${`%${mediaId}%`}`).map((r) => r.name);

async function fetchToFile(url: string, name: string): Promise<string> {
  const file = join(dir, name);
  writeFileSync(file, Buffer.from(await (await fetch(url)).arrayBuffer()));
  return file;
}

/** The loudness ffmpeg measures, in LUFS. */
function loudness(file: string): number {
  const out = execFileSync("sh", ["-c", `"${ffmpeg}" -nostdin -hide_banner -i "$0" -af ebur128 -f null - 2>&1`, file]).toString();
  return Number([...out.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)![1]);
}

describe("A4: the stored file", () => {
  it.each([
    ["Chromium's WebM/Opus", "webm", "audio/webm;codecs=opus"],
    ["Safari's MP4/AAC", "mp4", "audio/mp4"],
    ["WAV", "wav", "audio/wav"],
  ] as const)("from %s is AAC mono 64 kbps in m4a, without metadata, and the original is gone", async (_name, kind, type) => {
    const source = tone(4, kind, ["-metadata", "title=Where I live", "-metadata", "comment=secret"]);
    const { mediaId, complete } = await uploadAudio(player, source, type);
    expect(ok(complete).durationMs).toBeGreaterThan(3900);
    expect(complete.body.durationMs).toBeLessThan(4200);

    expect(await objects(mediaId)).toEqual([`clips/${mediaId}.m4a`]);
    const [row] = await sql`select storage_path, mime, status from media where id = ${mediaId}`;
    expect(row).toMatchObject({ storagePath: `clips/${mediaId}.m4a`, mime: "audio/mp4", status: "ready" });

    const download = await fetch(`${testEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/audio/clips/${mediaId}.m4a`, {
      headers: { Authorization: `Bearer ${testEnv.SUPABASE_SECRET_KEY}`, apikey: testEnv.SUPABASE_SECRET_KEY! },
    });
    const file = join(dir, `${kind}.m4a`);
    writeFileSync(file, Buffer.from(await download.arrayBuffer()));
    const info = probe(file);
    expect(info.format.format_name).toContain("m4a");
    expect(info.streams).toHaveLength(1);
    expect(info.streams[0]).toMatchObject({ codec_type: "audio", codec_name: "aac", channels: 1 });
    // A pure tone needs few bits, so the encoder stays at or under its 64 kbps target.
    expect(Number(info.streams[0]!.bit_rate)).toBeLessThanOrEqual(72_000);
    const tags = JSON.stringify([info.format.tags, info.streams[0]!.tags]);
    expect(tags).not.toContain("Where I live");
    expect(tags).not.toContain("secret");
    expect(Object.keys(info.format.tags ?? {}).filter((k) => !["major_brand", "minor_version", "compatible_brands"].includes(k))).toEqual([]);
    // The tone goes in at about -21 LUFS and comes out normalised to -16.
    expect(loudness(file)).toBeGreaterThan(-18);
    expect(loudness(file)).toBeLessThan(-14);
  });

  it("completing twice at once is safe", async () => {
    const bytes = tone(3);
    const created = ok(await player.post("/api/media", { contentType: "audio/webm", bytes: bytes.length }));
    await fetch(created.uploadUrl, { method: "PUT", headers: { "Content-Type": "audio/webm" }, body: new Uint8Array(bytes) });
    const replies = await Promise.all([0, 1, 2].map(() => player.post(`/api/media/${created.mediaId}/complete`)));
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await objects(created.mediaId)).toEqual([`clips/${created.mediaId}.m4a`]);
  });

  it("completing again is safe", async () => {
    const { mediaId, complete } = await uploadAudio(player, tone(2), "audio/webm");
    const again = await player.post(`/api/media/${mediaId}/complete`);
    expect(ok(again)).toEqual(ok(complete));
  });
});

describe("A3: limits on the server", () => {
  it.each([
    ["too short", tone(0.4)],
    ["too long", tone(24)],
    ["not audio at all", Buffer.from("this is a text file pretending to be a recording")],
    ["a playlist that points at another file", Buffer.from("#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\nfile:///etc/passwd\n#EXT-X-ENDLIST\n")],
    ["a truncated file", tone(3).subarray(0, 40)],
  ])("refuses a recording that is %s and keeps nothing", async (_name, bytes) => {
    const { mediaId, complete } = await uploadAudio(player, bytes, "audio/webm");
    expect(errorOf(complete)).toEqual([400, "BAD_AUDIO"]);
    expect(await objects(mediaId)).toEqual([]);
    expect((await sql`select status from media where id = ${mediaId}`)[0]!.status).toBe("failed");
  });

  it("accepts exactly 1 and 20 seconds", async () => {
    for (const seconds of [1, 20]) {
      const { complete } = await uploadAudio(player, tone(seconds), "audio/webm");
      expect(ok(complete).durationMs).toBeLessThanOrEqual(20_000);
      expect(complete.body.durationMs).toBeGreaterThanOrEqual(900);
    }
  });

  it("refuses a file over 2 MB: when asked, and by storage if the size was understated", async () => {
    expect(errorOf(await player.post("/api/media", { contentType: "audio/wav", bytes: 2 * 1024 * 1024 + 1 }))).toEqual([400, "BAD_AUDIO"]);
    expect(errorOf(await player.post("/api/media", { contentType: "image/png", bytes: 100 }))).toEqual([400, "BAD_AUDIO"]);
    const big = tone(12, "wav", ["-ar", "96000"]);
    expect(big.length).toBeGreaterThan(2 * 1024 * 1024);
    const created = ok(await player.post("/api/media", { contentType: "audio/wav", bytes: 1000 }));
    const put = await fetch(created.uploadUrl, { method: "PUT", headers: { "Content-Type": "audio/wav" }, body: new Uint8Array(big) });
    expect(put.ok).toBe(false);
    expect(errorOf(await player.post(`/api/media/${created.mediaId}/complete`))).toEqual([400, "BAD_AUDIO"]);
    expect(await objects(created.mediaId)).toEqual([]);
  });
});

describe("X9: deleting a recording", () => {
  it("removes the file, and the story shows it as removed", async () => {
    const { current, spotlight, others } = await round(game);
    const { mediaId, complete } = await uploadAudio(spotlight, tone(3), "audio/webm");
    ok(complete);
    ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 1, mediaId }));
    for (const other of others) ok(await guess(game, other, 1));

    const recordings = ok(await spotlight.get<Recordings>("/api/me/recordings"));
    const mine = recordings.items.find((r) => r.mediaId === mediaId)!;
    expect(mine).toMatchObject({ groupName: "College idiots" });
    expect(mine.question).toContain(spotlight.name);
    const clip = (await today(game)).last!.audio!;
    const file = await fetchToFile(clip.url, "story.m4a");
    expect(probe(file).streams[0]!.codec_name).toBe("aac");
    const before = ok(await spotlight.get<{ player: Me }>("/api/me")).player.recordingCount;

    ok(await spotlight.del(`/api/media/${mediaId}`));
    expect(await objects(mediaId)).toEqual([]);
    expect((await fetch(clip.url)).status).not.toBe(200);
    const view = await today(game);
    expect(view.last).toMatchObject({ removed: true, audio: null, answer: 1 });
    const story = ok(await others[0]!.get<Story>(`/api/groups/${game.groupId}/story`));
    expect(story.items[0]).toMatchObject({ removed: true, audio: null });
    expect(ok(await spotlight.get<{ player: Me }>("/api/me")).player.recordingCount).toBe(before - 1);
    expect((await spotlight.del(`/api/media/${mediaId}`)).status).toBe(404);
  });
});
