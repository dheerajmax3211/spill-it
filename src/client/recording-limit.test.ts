import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIMITS } from "@/contract/api";
import { useRecorder, type Recorded } from "./recorder";
import { uploadRecording } from "./upload";

// The 2 MB limit as the browser holds it, before anything reaches the server.
const audioOf = (bytes: number) => new Blob([new Uint8Array(bytes)], { type: "audio/webm" });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Runs the real hook over a stand-in phone whose take is `bytes` long, three seconds after starting. */
async function record(bytes: number) {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const stream = { getTracks: () => [{ stop: () => {} }] };
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: async () => stream } });
  vi.stubGlobal("window", { setInterval: () => 1, clearInterval: () => {} });
  vi.stubGlobal(
    "MediaRecorder",
    class {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "audio/webm";
      stream = stream;
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: audioOf(bytes) });
        this.onstop?.();
      }
    },
  );

  const handedOn = vi.fn<(result: Recorded) => void>();
  let hook!: ReturnType<typeof useRecorder>;
  function Probe() {
    hook = useRecorder(handedOn);
    return null;
  }
  renderToString(createElement(Probe));
  await hook.start();
  now = 3_000;
  hook.stop();
  return handedOn;
}

describe("a recording over 2 MB", () => {
  it("is 2 MB", () => expect(LIMITS.maxAudioBytes).toBe(2 * 1024 * 1024));

  it("is dropped by the recorder, and one of exactly 2 MB is handed on", async () => {
    expect(await record(LIMITS.maxAudioBytes + 1)).not.toHaveBeenCalled();
    const kept = await record(LIMITS.maxAudioBytes);
    expect(kept).toHaveBeenCalledTimes(1);
    expect(kept.mock.calls[0]![0].audio.size).toBe(LIMITS.maxAudioBytes);
  });

  it("is never sent by the uploader", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(uploadRecording(audioOf(LIMITS.maxAudioBytes + 1))).rejects.toMatchObject({ code: "BAD_AUDIO", message: "That recording is too big. Try a shorter one." });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not stop the uploader sending one of exactly 2 MB", async () => {
    const fetch = vi.fn(async (url: string) => Response.json(url === "/api/media" ? { mediaId: "m1", uploadUrl: "https://storage.test/m1" } : {}));
    vi.stubGlobal("fetch", fetch);
    await expect(uploadRecording(audioOf(LIMITS.maxAudioBytes))).resolves.toBe("m1");
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/media", "https://storage.test/m1", "/api/media/m1/complete"]);
  });
});
