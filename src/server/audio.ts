import "server-only";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import ffmpeg from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import { LIMITS } from "@/contract/api";
import { ApiError } from "./errors";

const run = promisify(execFile);
const TOLERANCE_MS = 250;
const RUN = { timeout: 30_000, maxBuffer: 1024 * 1024 };

/**
 * The container, from the first bytes. ffmpeg is told this format instead of guessing, so an
 * upload cannot pose as a playlist that makes it read other files or addresses.
 */
export function containerOf(bytes: Buffer): "matroska" | "mov" | "ogg" | "wav" | "mp3" | "aac" | null {
  if (bytes.length < 12) return null;
  if (bytes.readUInt32BE(0) === 0x1a45dfa3) return "matroska";
  if (bytes.toString("latin1", 4, 8) === "ftyp") return "mov";
  if (bytes.toString("latin1", 0, 4) === "OggS") return "ogg";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WAVE") return "wav";
  if (bytes.toString("latin1", 0, 3) === "ID3") return "mp3";
  if (bytes[0] === 0xff && (bytes[1]! & 0xf6) === 0xf0) return "aac";
  if (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return "mp3";
  return null;
}

async function durationMs(path: string): Promise<number> {
  const { stdout } = await run(
    ffprobe.path,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
    RUN,
  );
  return Math.round(Number(stdout.trim()) * 1000);
}

/** Checks a recording and returns it as m4a: AAC mono 64 kbps, loudness normalised, no metadata. */
export async function convertRecording(input: Buffer): Promise<{ bytes: Buffer; durationMs: number }> {
  if (input.length > LIMITS.maxAudioBytes) throw new ApiError("BAD_AUDIO", "That recording is too big (2 MB at most).");
  const format = containerOf(input);
  if (!format) throw new ApiError("BAD_AUDIO", "That file isn't a recording we can read.");
  if (!ffmpeg) throw new Error("ffmpeg-static has no binary for this platform.");

  const dir = await mkdtemp(join(tmpdir(), "spotlight-audio-"));
  try {
    const source = join(dir, "source");
    const decoded = join(dir, "decoded.wav");
    const output = join(dir, "clip.m4a");
    await writeFile(source, input);

    // Decode first: browser recordings often carry no duration, so measure the sound itself.
    let length: number;
    try {
      await run(
        ffmpeg,
        ["-nostdin", "-v", "error", "-protocol_whitelist", "file", "-f", format, "-i", source,
          "-map", "0:a:0", "-t", "25", "-ac", "1", "-ar", "48000", "-f", "wav", decoded],
        RUN,
      );
      length = await durationMs(decoded);
    } catch (error) {
      // A binary that would not start (not shipped, not executable) is our fault: keep the recording.
      if ((error as NodeJS.ErrnoException).syscall?.startsWith("spawn")) throw error;
      throw new ApiError("BAD_AUDIO", "That file isn't a recording we can read.");
    }
    if (!(length >= LIMITS.minAudioMs - TOLERANCE_MS)) throw new ApiError("BAD_AUDIO", "That was too short. Hold on for a second or more.");
    if (length > LIMITS.maxAudioMs + TOLERANCE_MS) throw new ApiError("BAD_AUDIO", "Keep it to 20 seconds.");

    await run(
      ffmpeg,
      ["-nostdin", "-v", "error", "-f", "wav", "-i", decoded,
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-t", "20",
        "-ac", "1", "-ar", "44100", "-c:a", "aac", "-b:a", "64k",
        "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart",
        "-f", "mp4", output],
      RUN,
    );
    const converted = await durationMs(output);
    return {
      bytes: await readFile(output),
      durationMs: Math.min(converted, LIMITS.maxAudioMs),
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
