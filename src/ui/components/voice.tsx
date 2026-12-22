"use client";

import { useEffect, useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "./icons";

const HEIGHTS = [9, 17, 27, 15, 33, 21, 11, 29, 23, 13, 25, 35, 19, 10, 31];

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function WaveBars({ count, progress }: { count: number; progress: number }) {
  return (
    <div aria-hidden="true" className="flex h-9 min-w-0 items-center justify-between gap-px">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`w-[4.5px] min-w-0 shrink rounded-full ${i < count * progress ? "bg-accent" : "bg-line"}`}
          style={{ height: HEIGHTS[i % HEIGHTS.length] }}
        />
      ))}
    </div>
  );
}

/**
 * A voice note. Plays only when tapped. `onPlayingChange` lets the speaker's character talk.
 * `onStale` is called when the signed link no longer works.
 */
export function VoicePlayer({
  src,
  durationMs,
  label,
  name,
  onPlayingChange,
  onStale,
  demoProgress = 0,
  className,
}: {
  src: string | null;
  durationMs: number;
  label: string;
  /** Whose voice, for the button's accessible name. */
  name: string;
  onPlayingChange?: (playing: boolean) => void;
  onStale?: () => void;
  demoProgress?: number;
  className?: string;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [failed, setFailed] = useState(false);
  const report = useRef(onPlayingChange);

  useEffect(() => {
    report.current = onPlayingChange;
  });
  useEffect(() => () => report.current?.(false), []);

  const change = (next: boolean) => {
    setPlaying(next);
    report.current?.(next);
  };
  const fail = () => {
    setFailed(true);
    change(false);
    onStale?.();
  };

  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (playing) return el.pause();
    setFailed(false);
    if (el.error) el.load();
    el.play().catch(fail);
  };

  // A fresh recording may report no duration of its own, so the measured length is used.
  const progress = playing || position > 0 ? Math.min(1, (position * 1000) / Math.max(1, durationMs)) : demoProgress;

  return (
    <div className={`flex min-h-[78px] shrink-0 items-center gap-3.5 rounded-card border-[1.5px] border-line bg-surface py-2 pl-3 pr-3.5 ${className ?? ""}`}>
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? `Pause ${name}` : `Play ${name}`}
        className="flex size-[50px] shrink-0 items-center justify-center rounded-full bg-accent pl-0.5 text-onAccent transition-transform duration-150 active:scale-95"
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className="min-w-0 flex-1">
        <WaveBars count={30} progress={progress} />
        <div className="mt-0.5 flex items-start justify-between gap-2 text-12 font-bold text-muted">
          <span role="status" className="min-w-0 [overflow-wrap:anywhere]">
            {failed ? "Couldn't play that. Tap to try again." : label}
          </span>
          <span className="shrink-0 tabular-nums">{formatDuration(playing ? position * 1000 : durationMs)}</span>
        </div>
      </div>
      {src && (
        <audio
          ref={audio}
          src={src}
          preload="none"
          onPlay={() => change(true)}
          onPause={() => change(false)}
          onEnded={() => {
            change(false);
            setPosition(0);
          }}
          onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
          onError={fail}
        />
      )}
    </div>
  );
}
