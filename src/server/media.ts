import "server-only";
import { LIMITS, type CompleteMediaResult, type CreateMediaBody, type CreateMediaResult, type Ok } from "@/contract/api";
import { convertRecording } from "./audio";
import { now } from "./clock";
import { db } from "./db";
import { ApiError } from "./errors";
import { deleteMedia } from "./media-store";
import type { Player } from "./session";
import { clipPath, download, rawPath, remove, signedUploadUrl, upload } from "./storage";

const STALE_UPLOAD_MS = 3_600_000;

interface MediaRow {
  id: string;
  ownerId: string;
  status: "uploading" | "ready" | "failed";
  durationMs: number | null;
  deletedAt: Date | null;
}

export async function createUpload(player: Player, input: CreateMediaBody): Promise<CreateMediaResult> {
  const type = input.contentType.toLowerCase();
  if (!/^(audio\/[\w.+-]+|video\/(mp4|webm))(\s*;.*)?$/.test(type)) {
    throw new ApiError("BAD_AUDIO", "That isn't an audio recording.");
  }
  if (input.bytes > LIMITS.maxAudioBytes) throw new ApiError("BAD_AUDIO", "That recording is too big (2 MB at most).");
  const sql = db();

  // Clear out this player's uploads that were started and never finished.
  const stale = await sql<{ id: string }[]>`
    select id from media where owner_id = ${player.id} and status <> 'ready' and deleted_at is null
      and created_at < ${new Date(now().getTime() - STALE_UPLOAD_MS)}`;
  await deleteMedia(sql, stale.map((m) => m.id));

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

/** Checks and converts an upload, then deletes the original (ARCHITECTURE §8). */
export async function completeUpload(player: Player, mediaId: string): Promise<CompleteMediaResult> {
  const media = await ownMedia(player, mediaId);
  if (media.status === "ready") return { mediaId, durationMs: media.durationMs! };
  if (media.status === "failed") throw new ApiError("BAD_AUDIO");

  const raw = await download(rawPath(mediaId));
  if (!raw) {
    // A second call may arrive while the first one finishes and removes the original.
    const after = await ownMedia(player, mediaId);
    if (after.status === "ready") return { mediaId, durationMs: after.durationMs! };
    throw new ApiError("BAD_AUDIO", "The recording hasn't arrived. Upload it again.");
  }
  const sql = db();
  try {
    const converted = await convertRecording(raw);
    await upload(clipPath(mediaId), converted.bytes, "audio/mp4");
    await remove([rawPath(mediaId)]);
    await sql`
      update media set status = 'ready', storage_path = ${clipPath(mediaId)}, mime = 'audio/mp4',
        bytes = ${converted.bytes.length}, duration_ms = ${converted.durationMs}
      where id = ${mediaId} and deleted_at is null`;
    return { mediaId, durationMs: converted.durationMs };
  } catch (error) {
    if (error instanceof ApiError) {
      await remove([rawPath(mediaId)]);
      await sql`update media set status = 'failed' where id = ${mediaId} and status = 'uploading'`;
    }
    throw error;
  }
}

export async function deleteRecording(player: Player, mediaId: string): Promise<Ok> {
  await ownMedia(player, mediaId);
  await deleteMedia(db(), [mediaId]);
  return { ok: true };
}
