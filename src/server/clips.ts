import "server-only";
import type { Clip } from "@/contract/api";
import type { Sql } from "./db";
import type { Answer } from "./model";
import { clip } from "./storage";

/** A signed URL for an answer's recording, or null. Call only after deciding the viewer may hear it. */
export async function audibleClip(sql: Sql, answer: Answer): Promise<Clip | null> {
  if (!answer.mediaId || answer.removedAt) return null;
  const [media] = await sql<{ storagePath: string; durationMs: number }[]>`
    select storage_path, duration_ms from media
    where id = ${answer.mediaId} and status = 'ready' and deleted_at is null`;
  return media ? clip(media.storagePath, media.durationMs) : null;
}

/** True once the recording has been deleted or the clip taken down. */
export async function isRemoved(sql: Sql, answer: Answer): Promise<boolean> {
  if (answer.removedAt) return true;
  if (!answer.mediaId) return false;
  const [media] = await sql`select 1 from media where id = ${answer.mediaId} and deleted_at is null`;
  return !media;
}
