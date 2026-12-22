"use client";

import { useId } from "react";

/**
 * The spotlight: a soft cone from the top of the screen and a pool on the floor.
 * `floor` is how far below the top of the screen the pool sits. The parent is the lit subject.
 */
export function Beam({ floor, half, topHalf = 26, strength = 0.3, lost = 0, className }: { floor: number; half: number; topHalf?: number; strength?: number; lost?: number; className?: string }) {
  const id = useId();
  const width = half * 2 + 24;
  const height = floor + 20 + 30;
  const centre = width / 2;
  const floorY = floor + 20;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`beam pointer-events-none absolute -z-10 max-w-none ${className ?? ""}`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      // `lost` is the subject's full height: what short screens take off it comes off the cone too.
      style={{ left: `calc(50% - ${centre}px)`, bottom: -30, height: `calc(${height}px - ${lost}px * (1 - var(--stage-scale, 1)))` }}
    >
      <defs>
        <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-art-beam)" stopOpacity={strength} />
          <stop offset="1" stopColor="var(--color-accent)" stopOpacity={0.03} />
        </linearGradient>
        <radialGradient id={`${id}-pool`}>
          <stop offset="0" stopColor="var(--color-accent)" stopOpacity={0.07} />
          <stop offset="1" stopColor="var(--color-accent)" stopOpacity={0} />
        </radialGradient>
      </defs>
      <path
        d={`M${centre - topHalf} 0 L${centre + topHalf} 0 L${centre + half} ${floorY} L${centre - half} ${floorY} Z`}
        fill={`url(#${id}-cone)`}
        style={{ filter: "blur(3px)" }}
      />
      <ellipse cx={centre} cy={floorY} rx={half} ry={26} fill={`url(#${id}-pool)`} />
    </svg>
  );
}
