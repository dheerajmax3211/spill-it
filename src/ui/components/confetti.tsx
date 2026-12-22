const COLOURS = ["accent", "record", "good", "info", "peach"] as const;

// A fixed scatter from integer maths, so the server and the browser draw exactly the same confetti.
const seeded = (seed: number) => {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const PIECES = Array.from({ length: 34 }, (_, i) => {
  const r = (n: number) => seeded(i * 7 + n);
  return {
    left: Math.round(3 + r(1) * 92),
    top: r(2),
    width: r(3) > 0.5 ? 9 : 6,
    height: r(4) > 0.5 ? 16 : 12,
    rotate: Math.round(r(5) * 140 - 70),
    colour: COLOURS[Math.floor(r(6) * COLOURS.length)]!,
    delay: Math.round(r(7) * 350),
  };
});

/** Only for a correct guess and the reveal. */
export function Confetti({ top, height, delayMs = 0 }: { top: number; height: number; delayMs?: number }) {
  return (
    <div aria-hidden="true" data-testid="confetti" className="pointer-events-none absolute inset-x-0 -z-[5]" style={{ top: `calc(${top}px * var(--stage-scale, 1))`, height: `calc(${height}px * var(--stage-scale, 1))` }}>
      {PIECES.map((p, i) => (
        <span key={i} className="absolute block" style={{ left: `${p.left}%`, top: `${(p.top * 100).toFixed(1)}%`, rotate: `${p.rotate}deg` }}>
          <span
            className="confetti-piece block rounded-fleck"
            style={{ width: p.width, height: p.height, background: `var(--color-${p.colour})`, animationDelay: `${delayMs + p.delay}ms` }}
          />
        </span>
      ))}
    </div>
  );
}
