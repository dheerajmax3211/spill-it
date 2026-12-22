import "server-only";
import type { Clip } from "@/contract/api";
import { admin } from "./supabase";

export const BUCKET = "audio";
export const SIGNED_URL_SECONDS = 600;

function check<T>(result: { data: T; error: Error | null }): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) throw result.error ?? new Error("Storage failed.");
  return result.data;
}

export async function signedUploadUrl(path: string): Promise<string> {
  return check(await admin().storage.from(BUCKET).createSignedUploadUrl(path)).signedUrl;
}

/** A 10-minute URL. Call only after checking that the viewer may hear it. */
export async function clip(path: string, durationMs: number): Promise<Clip> {
  const data = check(await admin().storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS));
  return { url: data.signedUrl, durationMs };
}

/** `clip` for many at once, in the order asked; null where there is no file. */
export async function clips(items: { path: string; durationMs: number }[]): Promise<(Clip | null)[]> {
  if (items.length === 0) return [];
  const paths = items.map((i) => i.path);
  const data = check(await admin().storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS));
  const urls = new Map(data.map((d) => [d.path, d.error ? null : d.signedUrl]));
  return items.map((i) => {
    const url = urls.get(i.path);
    return url ? { url, durationMs: i.durationMs } : null;
  });
}

/** Null when nothing was uploaded to that path. */
export async function download(path: string): Promise<Buffer | null> {
  const { data } = await admin().storage.from(BUCKET).download(path);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}

export async function upload(path: string, bytes: Buffer, contentType: string): Promise<void> {
  check(await admin().storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true }));
}

export async function remove(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  check(await admin().storage.from(BUCKET).remove(paths));
}

export const rawPath = (mediaId: string) => `raw/${mediaId}`;
export const clipPath = (mediaId: string) => `clips/${mediaId}.m4a`;
