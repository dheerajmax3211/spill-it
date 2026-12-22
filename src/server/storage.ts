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
