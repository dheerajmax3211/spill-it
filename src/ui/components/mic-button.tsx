import { cx } from "./cx";

/** The big record button. Rings pulse while it listens. */
export function MicButton({ size = 96, live, disabled, onClick, label }: { size?: number; live?: boolean; disabled?: boolean; onClick?: () => void; label: string }) {
  const rings = live ? [size + 84, size + 56, size + 28] : [size + 56, size + 32];
  const alpha = live ? [0.16, 0.28, 0.44] : [0.1, 0.19];
  const outer = rings[0]!;
  return (
    <div className="relative mx-auto flex shrink-0 items-center justify-center" style={{ width: outer, height: outer }}>
      {rings.map((d, i) => (
        <span key={d} aria-hidden="true" className={cx("absolute rounded-full bg-record", live && "mic-rings")} style={{ width: d, height: d, opacity: alpha[i] }} />
      ))}
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-disabled={disabled || undefined}
        className={cx("relative flex items-center justify-center rounded-full bg-record text-onAccent transition-transform duration-150 active:scale-95", disabled && "saturate-50")}
        style={{ width: size, height: size }}
      >
        {live ? (
          <span className="block size-9 rounded-[8px] bg-onAccent" />
        ) : (
          <svg viewBox="0 0 44 72" width={size * 0.46} height={size * 0.75} aria-hidden="true">
            <rect x={11} y={3} width={22} height={38} rx={11} fill="currentColor" />
            <path d="M2 30 C2 60 42 60 42 30 M22 53 L22 66 M12 66 L32 66" fill="none" stroke="currentColor" strokeWidth={4.5} strokeLinecap="round" />
          </svg>
        )}
      </button>
    </div>
  );
}
