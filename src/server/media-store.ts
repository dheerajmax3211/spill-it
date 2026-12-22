import "server-only";
import { now } from "./clock";
import type { Sql } from "./db";
import { clipPath, rawPath, remove } from "./storage";

/**
 * Marks recordings deleted and removes their files; answers then show "Removed". The mark goes
 * first, so that a conversion running at the same time sees it and removes what it made (S4).
 * `storage_path` is cleared last: a deleted row that still has one is swept up later.
 */
export async function deleteMedia(sql: Sql, mediaIds: string[]): Promise<void> {
  if (mediaIds.length === 0) return;
  await sql`update media set deleted_at = coalesce(deleted_at, ${now()}) where id in ${sql(mediaIds)}`;
  await remove(mediaIds.flatMap((m) => [rawPath(m), clipPath(m)]));
  await sql`update media set storage_path = null where id in ${sql(mediaIds)}`;
}
