import "server-only";
import type { Clip } from "@/contract/api";
import type { Sql } from "./db";
import type { Answer } from "./model";
import { clip, clips } from "./storage";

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

/**
 * `isRemoved` and `audibleClip` for a whole page of answers, in one query and one signing call.
 * `mayHear` is asked first: nothing is signed for an answer the viewer may not hear.
 */
export async function pageClips(
  sql: Sql,
  answers: Answer[],
  mayHear: (answer: Answer) => boolean,
): Promise<{ removed: Set<string>; clips: Map<string, Clip> }> {
  const ids = answers.flatMap((a) => (a.mediaId ? [a.mediaId] : []));
  const rows = ids.length
    ? await sql<{ id: string; status: string; storagePath: string | null; durationMs: number; deletedAt: Date | null }[]>`
        select id, status, storage_path, duration_ms, deleted_at from media where id in ${sql(ids)}`
    : [];
  const media = new Map(rows.map((r) => [r.id, r]));
  const removed = new Set<string>();
  const wanted: { roundId: string; path: string; durationMs: number }[] = [];
  for (const answer of answers) {
    const found = answer.mediaId ? media.get(answer.mediaId) : undefined;
    if (answer.removedAt || (answer.mediaId && (!found || found.deletedAt))) removed.add(answer.roundId);
    else if (found?.status === "ready" && mayHear(answer)) {
      wanted.push({ roundId: answer.roundId, path: found.storagePath!, durationMs: found.durationMs });
    }
  }
  const signed = await clips(wanted);
  return { removed, clips: new Map(wanted.flatMap((w, i) => (signed[i] ? [[w.roundId, signed[i]] as const] : []))) };
}
