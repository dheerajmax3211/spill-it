import "server-only";
import { now } from "./clock";
import type { Sql } from "./db";
import { clipPath, rawPath, remove } from "./storage";

/**
 * Removes recordings' files and marks them deleted; answers then show "Removed".
 * The files go first: if storage fails, the row still points at them and it can be retried.
 */
export async function deleteMedia(sql: Sql, mediaIds: string[]): Promise<void> {
  if (mediaIds.length === 0) return;
  await remove(mediaIds.flatMap((m) => [rawPath(m), clipPath(m)]));
  await sql`
    update media set deleted_at = coalesce(deleted_at, ${now()}), storage_path = null
    where id in ${sql(mediaIds)}`;
}
