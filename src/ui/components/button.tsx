import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type ButtonKind = "primary" | "secondary" | "good" | "danger";

const KIND: Record<ButtonKind, string> = {
  primary: "bg-accent text-onAccent [--edge:var(--color-accentDeep)]",
  secondary: "bg-surface text-text border-hair border-line [--edge:var(--color-edge)]",
  good: "bg-good text-onAccent [--edge:var(--color-goodDeep)]",
  danger: "bg-record text-onAccent [--edge:var(--color-recordDeep)]",
};

/** A solid 5px edge that the face presses down into. */
export const PRESSABLE =
  "shadow-[0_var(--spacing-lip)_0_var(--edge)] transition-[translate,box-shadow] duration-150 ease-out active:translate-y-lip active:shadow-[0_0_0_var(--edge)]";

const base =
  "mb-lip flex min-h-control w-full shrink-0 items-center justify-center rounded-button px-4 py-2 text-center font-display text-18 font-bold leading-tight [overflow-wrap:anywhere]";

export const buttonClass = (kind: ButtonKind = "primary", className?: string) => cx(base, KIND[kind], PRESSABLE, className);

export function Button({
  kind = "primary",
  busy,
  busyLabel,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; busy?: boolean; busyLabel?: string }) {
  const off = disabled || busy;
  return (
    <button
      type={type}
      disabled={off}
      aria-busy={busy || undefined}
      className={off ? cx(base, "border-hair border-line bg-raised text-muted", className) : buttonClass(kind, className)}
      {...props}
    >
      {busy ? (busyLabel ?? "One moment…") : children}
    </button>
  );
}

/** `main` marks the screen's main action, which the screenshot checks expect to be in view. */
export function ButtonLink({ href, kind = "primary", className, main, children }: { href: string; kind?: ButtonKind; className?: string; main?: boolean; children: ReactNode }) {
  return (
    <Link href={href} data-main={main || undefined} className={buttonClass(kind, className)}>
      {children}
    </Link>
  );
}

const quiet = "inline-flex min-h-11 shrink-0 items-center justify-center self-center px-3 text-center text-15 font-bold";
const toneClass = (tone: "accent" | "muted" | "text") => (tone === "accent" ? "text-accent" : tone === "muted" ? "text-muted" : "text-text");

export function TextButton({ tone = "accent", className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "accent" | "muted" | "text" }) {
  return <button type={type} className={cx(quiet, toneClass(tone), className)} {...props} />;
}

export function TextLink({ href, tone = "accent", className, children }: { href: string; tone?: "accent" | "muted" | "text"; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={cx(quiet, toneClass(tone), className)}>
      {children}
    </Link>
  );
}
