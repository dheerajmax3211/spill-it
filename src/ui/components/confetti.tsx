const COLOURS = ["accent", "record", "good", "info", "peach"] as const;

// A fixed, seeded scatter so the server and the browser draw the same confetti.
const PIECES = Array.from({ length: 34 }, (_, i) => {
  const r = (n: number) => {
    const v = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  return {
    left: 3 + r(1) * 92,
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
    <div aria-hidden="true" data-testid="confetti" className="pointer-events-none absolute inset-x-0 -z-[5]" style={{ top, height }}>
      {PIECES.map((p, i) => (
        <span key={i} className="absolute block" style={{ left: `${p.left}%`, top: Math.round(p.top * height), rotate: `${p.rotate}deg` }}>
          <span
            className="confetti-piece block rounded-[2px]"
            style={{ width: p.width, height: p.height, background: `var(--color-${p.colour})`, animationDelay: `${delayMs + p.delay}ms` }}
          />
        </span>
      ))}
    </div>
  );
}
