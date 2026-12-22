"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LIMITS } from "@/contract/api";

export interface Recorded {
  audio: Blob;
  durationMs: number;
}
export type RecorderState = "idle" | "asking" | "recording" | "blocked";

/** Stop a touch early so the server's measurement stays inside the limit. */
const STOP_AT = LIMITS.maxAudioMs - 250;
const TYPES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];

export function useRecorder(onRecorded: (result: Recorded) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsedMs, setElapsed] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);
  const discard = useRef(false);
  const attempt = useRef(0);
  const done = useRef(onRecorded);
  useEffect(() => {
    done.current = onRecorded;
  });

  const release = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
  };

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const cancel = useCallback(() => {
    discard.current = true;
    attempt.current++;
    stop();
    release();
    setState("idle");
  }, [stop]);

  useEffect(
    () => () => {
      discard.current = true;
      attempt.current++;
      if (recorder.current?.state === "recording") recorder.current.stop();
      release();
    },
    [],
  );

  /** Only ever called from a tap: that is when the browser asks for the microphone. */
  const start = useCallback(async () => {
    setProblem(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setState("blocked");
    const mine = ++attempt.current;
    setState("asking");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (mine !== attempt.current) return;
      if (error instanceof DOMException && error.name === "NotFoundError") {
        setProblem("No microphone found. Type it instead.");
        return setState("idle");
      }
      return setState("blocked");
    }
    if (mine !== attempt.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    let media: MediaRecorder;
    try {
      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      media = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 64_000 });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      return setState("blocked");
    }
    const chunks: Blob[] = [];
    const began = performance.now();
    discard.current = false;
    media.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    media.onstop = () => {
      const durationMs = Math.min(LIMITS.maxAudioMs, Math.round(performance.now() - began));
      const type = media.mimeType || chunks[0]?.type || "audio/webm";
      release();
      if (discard.current) return;
      setState("idle");
      const audio = new Blob(chunks, { type });
      if (durationMs < LIMITS.minAudioMs || audio.size === 0) return setProblem("That was too quick. Hold on for a second or more.");
      if (audio.size > LIMITS.maxAudioBytes) return setProblem("That recording is too big. Try a shorter one.");
      done.current({ audio, durationMs });
    };
    recorder.current = media;
    media.start();
    setElapsed(0);
    setState("recording");
    timer.current = window.setInterval(() => {
      const elapsed = performance.now() - began;
      setElapsed(Math.min(elapsed, LIMITS.maxAudioMs));
      if (elapsed >= STOP_AT && media.state === "recording") media.stop();
    }, 100);
  }, []);

  const unblock = useCallback(() => setState("idle"), []);

  return { state, elapsedMs, problem, start, stop, cancel, unblock };
}
