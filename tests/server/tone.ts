import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpeg from "ffmpeg-static";
import ffprobe from "ffprobe-static";

/** A real recording of a tone, in the kind of file a browser's MediaRecorder makes. */
export function tone(seconds: number, kind: "webm" | "mp4" | "wav" = "webm", extra: string[] = []): Buffer {
  const dir = mkdtempSync(join(tmpdir(), "spotlight-tone-"));
  const out = join(dir, `tone.${kind}`);
  const codec = kind === "webm" ? ["-c:a", "libopus"] : kind === "mp4" ? ["-c:a", "aac"] : ["-c:a", "pcm_s16le"];
  execFileSync(ffmpeg!, ["-v", "error", "-f", "lavfi", "-i", `sine=frequency=440:duration=${seconds}`, "-ac", "2", ...codec, ...extra, out]);
  const bytes = readFileSync(out);
  rmSync(dir, { recursive: true, force: true });
  return bytes;
}

export interface Probe {
  format: { format_name: string; duration: string; tags?: Record<string, string> };
  streams: { codec_type: string; codec_name: string; channels: number; bit_rate: string; tags?: Record<string, string> }[];
}

export function probe(path: string): Probe {
  return JSON.parse(
    execFileSync(ffprobe.path, ["-v", "error", "-show_format", "-show_streams", "-of", "json", path]).toString(),
  ) as Probe;
}
