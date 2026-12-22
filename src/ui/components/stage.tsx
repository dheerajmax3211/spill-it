import type { ReactNode } from "react";
import type { Look, Mood } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { Beam } from "./beam";

/** Smaller on short screens; see base.css. */
const scaled = (size: number) => `calc(${size}px * var(--stage-scale, 1))`;

/**
 * A friend standing in the beam. One per screen. `top` is how far the character sits below
 * the top of the screen, so the cone can start there.
 */
export function Stage({
  look,
  mood,
  size = 150,
  top,
  half,
  talking,
  label,
  className,
  children,
}: {
  look: Look;
  mood: Mood;
  size?: number;
  top: number;
  half?: number;
  talking?: boolean;
  label?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`relative mx-auto shrink-0 ${className ?? ""}`} style={{ width: scaled(size), height: scaled(size) }}>
      <Beam floor={top + size - 6} half={half ?? Math.round(size * 0.95)} lost={size} />
      <Character colour={look.colour} accessory={look.accessory} mood={mood} size={size} talking={talking} label={label} className="size-full" />
      {children}
    </div>
  );
}

export function SpeechBubble({ children, tail = "left", className }: { children: ReactNode; tail?: "left" | "right"; className?: string }) {
  return (
    <p className={`rounded-button bg-paper px-d14 py-3 text-center text-15 font-bold leading-snug text-onAccent ${className ?? ""}`}>
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 22 15"
        width={22}
        height={15}
        className="absolute top-[calc(100%-2px)]"
        style={tail === "left" ? { left: 24 } : { right: 26 }}
      >
        <path d="M0 0 L22 0 L6 15 Z" fill="var(--color-paper)" />
      </svg>
    </p>
  );
}
