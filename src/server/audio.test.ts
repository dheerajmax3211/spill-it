import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { convertRecording } from "./audio";
import { ApiError } from "./errors";

const binary = vi.hoisted(() => ({ path: "" }));
vi.mock("ffmpeg-static", () => ({
  get default() {
    return binary.path;
  },
}));

/** Enough of a WAV header to get as far as running ffmpeg. */
const recording = Buffer.from("RIFF\0\0\0\0WAVEfmt ", "latin1");

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "spotlight-test-"));
  await writeFile(join(dir, "not-executable"), "");
  await chmod(join(dir, "not-executable"), 0o600);
  await writeFile(join(dir, "rejects"), "#!/bin/sh\nexit 1\n", { mode: 0o700 });
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("a server that cannot run ffmpeg", () => {
  // As "BAD_AUDIO" the upload would be marked failed and the recording deleted, with nothing logged.
  it.each(["missing", "not-executable"])("is our fault, not the recording's (%s)", async (name) => {
    binary.path = join(dir, name);
    const error = await convertRecording(recording).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(ApiError);
  });

  it("still blames the file when ffmpeg runs and rejects it", async () => {
    binary.path = join(dir, "rejects");
    await expect(convertRecording(recording)).rejects.toMatchObject({ code: "BAD_AUDIO" });
  });
});
