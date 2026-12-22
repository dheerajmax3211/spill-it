import "server-only";
import { setTimeout } from "node:timers/promises";
import { LIMITS, type CompleteMediaResult, type CreateMediaBody, type CreateMediaResult, type Ok } from "@/contract/api";
import { convertRecording } from "./audio";
import { now } from "./clock";
import { db } from "./db";
import { ApiError } from "./errors";
import { deleteMedia } from "./media-store";
import type { Player } from "./session";
import { clipPath, download, rawPath, remove, signedUploadUrl, upload } from "./storage";

const STALE_UPLOAD_MS = 3_600_000;

class MissingUpload extends ApiError {}

interface MediaRow {
  id: string;
  ownerId: string;
  status: "uploading" | "ready" | "failed";
  durationMs: number | null;
  deletedAt: Date | null;
}

/**
 * Removes recordings that will never be used, an hour after they were made: unfinished or failed
 * uploads, and converted ones that no answer took. There is no cron, so each upload clears a few,
 * the caller's own first.
 */
async function sweep(playerId: string): Promise<void> {
  const before = new Date(now().getTime() - STALE_UPLOAD_MS);
  const ids = await db().begin(async (tx) => {
    const found = await tx<{ id: string }[]>`
      select m.id from media m
      where (m.deleted_at is not null and m.storage_path is not null)
        or (m.deleted_at is null and m.created_at < ${before}
          and not exists (select 1 from answers a where a.media_id = m.id))
      order by m.owner_id = ${playerId} desc, m.created_at limit 20
      for update skip locked`;
    if (found.length === 0) return [];
    // Looked at again now that they are locked: an answer may just have taken one.
    const marked = await tx<{ id: string }[]>`
      update media m set deleted_at = coalesce(m.deleted_at, ${now()})
      where m.id in ${tx(found.map((f) => f.id))} and not exists (select 1 from answers a where a.media_id = m.id and m.deleted_at is null)
      returning m.id`;
    return marked.map((m) => m.id);
  });
  await deleteMedia(db(), ids);
}

export async function createUpload(player: Player, input: CreateMediaBody): Promise<CreateMediaResult> {
  const type = input.contentType.toLowerCase();
  if (/\p{Cc}/u.test(type) || !/^(audio\/[\w.+-]+|video\/(mp4|webm))(\s*;.*)?$/.test(type)) {
    throw new ApiError("BAD_AUDIO", "That isn't an audio recording.");
  }
  if (input.bytes > LIMITS.maxAudioBytes) throw new ApiError("BAD_AUDIO", "That recording is too big (2 MB at most).");
  const sql = db();

  await sweep(player.id);

  const [media] = await sql<{ id: string }[]>`
    insert into media (owner_id, mime, bytes, status, created_at)
    values (${player.id}, ${type}, ${input.bytes}, 'uploading', ${now()}) returning id`;
  return { mediaId: media!.id, uploadUrl: await signedUploadUrl(rawPath(media!.id)) };
}

/** The caller's own recording, or 404. */
async function ownMedia(player: Player, mediaId: string): Promise<MediaRow> {
  const [media] = await db()<MediaRow[]>`
    select id, owner_id, status, duration_ms, deleted_at from media where id = ${mediaId} and owner_id = ${player.id}`;
  if (!media || media.deletedAt) throw new ApiError("NOT_FOUND");
  return media;
}

/** Takes the right to convert this upload. False if another request has it. */
async function claimConversion(mediaId: string): Promise<boolean> {
  // A claim older than this was left behind by a request that died.
  const claimed = await db()`
    update media set converting_at = now()
    where id = ${mediaId} and status = 'uploading' and deleted_at is null
      and (converting_at is null or converting_at < now() - interval '90 seconds')
    returning 1`;
  return claimed.length > 0;
}

/**
 * Checks and converts an upload, then deletes the original (ARCHITECTURE §8). One upload is
 * converted once: other calls made meanwhile wait for that result (S8).
 */
export async function completeUpload(player: Player, mediaId: string): Promise<CompleteMediaResult> {
  for (let attempt = 0; attempt < 200; attempt++) {
    const media = await ownMedia(player, mediaId);
    if (media.status === "ready") return { mediaId, durationMs: media.durationMs! };
    if (media.status === "failed") throw new ApiError("BAD_AUDIO");
    if (await claimConversion(mediaId)) return convert(player, mediaId);
    await setTimeout(250);
  }
  throw new ApiError("BAD_AUDIO", "That recording is still being processed. Try again.");
}

async function convert(player: Player, mediaId: string): Promise<CompleteMediaResult> {
  const sql = db();
  try {
    const raw = await download(rawPath(mediaId));
    if (!raw) throw new MissingUpload("BAD_AUDIO", "The recording hasn't arrived. Upload it again.");
    const converted = await convertRecording(raw);
    await upload(clipPath(mediaId), converted.bytes, "audio/mp4");
    const kept = await sql`
      update media set status = 'ready', storage_path = ${clipPath(mediaId)}, mime = 'audio/mp4',
        bytes = ${converted.bytes.length}, duration_ms = ${converted.durationMs}
      where id = ${mediaId} and deleted_at is null
      returning 1`;
    // Deleted while it was converting: leave nothing behind (S4).
    if (kept.length === 0) {
      await remove([rawPath(mediaId), clipPath(mediaId)]);
      throw new ApiError("NOT_FOUND");
    }
    // Only now, so that the upload URL cannot put another original in its place (S5).
    await remove([rawPath(mediaId)]);
    return { mediaId, durationMs: converted.durationMs };
  } catch (error) {
    // A file we could not read is finished with. Anything else may work on another try.
    if (error instanceof ApiError && !(error instanceof MissingUpload) && error.code === "BAD_AUDIO") {
      await sql`update media set status = 'failed' where id = ${mediaId} and status = 'uploading'`;
      await remove([rawPath(mediaId)]);
    }
    await sql`update media set converting_at = null where id = ${mediaId} and status = 'uploading'`;
    // It may have been deleted under us; then that is the answer.
    await ownMedia(player, mediaId);
    throw error;
  }
}

export async function deleteRecording(player: Player, mediaId: string): Promise<Ok> {
  await ownMedia(player, mediaId);
  await deleteMedia(db(), [mediaId]);
  return { ok: true };
}
