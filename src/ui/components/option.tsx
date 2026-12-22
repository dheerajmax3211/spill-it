import type { ButtonHTMLAttributes, ReactNode } from "react";
import { PRESSABLE } from "./button";
import { cx } from "./cx";

export type OptionState = "idle" | "picked" | "correct" | "faded";

const STATE: Record<OptionState, string> = {
  idle: "bg-surface text-text border-hair border-line [--edge:var(--color-edge)]",
  picked: "bg-accent text-onAccent [--edge:var(--color-accentDeep)]",
  correct: "bg-good text-onAccent [--edge:var(--color-goodDeep)]",
  faded: "bg-bg text-muted border-hair border-line [--edge:var(--color-edge)]",
};

const base = "mb-lip flex w-full shrink-0 items-center justify-between gap-2 rounded-option px-d20 py-d6 text-left text-17 font-bold leading-snug tiny:px-3 tiny:py-1 tiny:text-15";
const resting = "shadow-[0_var(--spacing-lip)_0_var(--edge)]";

export function OptionButton({
  state = "idle",
  height = 60,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { state?: OptionState; height?: number }) {
  return (
    <button
      type="button"
      aria-pressed={state === "picked"}
      disabled={disabled}
      className={cx(base, STATE[state], disabled ? resting : PRESSABLE, className)}
      style={{ minHeight: `max(44px, calc(${height}px - var(--option-trim, 0px)))` }}
      {...props}
    >
      {children}
    </button>
  );
}

/** An option that only shows a result, with the guessers sitting on it. */
export function OptionRow({ state, height = 60, className, children, aside }: { state: OptionState; height?: number; className?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <li className={cx(base, STATE[state], resting, aside ? "pr-d10" : "", className)} style={{ minHeight: `calc(${height}px - var(--option-trim, 0px))` }}>
      <span className="min-w-0">{children}</span>
      {aside}
    </li>
  );
}
