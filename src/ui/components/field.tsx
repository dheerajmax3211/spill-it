"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Tick } from "./icons";

const box = "w-full rounded-field border-hair bg-surface px-d18 text-17 font-semibold text-text focus:border-accent";

export function Field({ label, error, hint, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null; hint?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-d6 block text-13 font-bold text-muted">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={`${box} min-h-control ${error ? "border-record" : "border-line"}`}
        {...props}
      />
      {(error || hint) && (
        <p id={`${id}-note`} role={error ? "alert" : undefined} className={`mt-d6 text-13 font-bold ${error ? "text-record" : "text-muted"}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function TextBox({ label, action, max, value, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; action?: ReactNode; max: number; value: string }) {
  const id = useId();
  return (
    <div className={className}>
      {/* The action shares the label's line, so it costs a short screen no height. */}
      <div className="mb-d6 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-13 font-bold text-muted">
          {label}
        </label>
        {action}
      </div>
      <textarea id={id} value={value} maxLength={max} rows={3} className={`${box} block resize-none border-line py-3 leading-snug`} aria-describedby={`${id}-count`} {...props} />
      <p id={`${id}-count`} className="mt-1 text-right text-13 font-bold tabular-nums text-muted">
        {value.length} / {max}
      </p>
    </div>
  );
}

export function Checkbox({ checked, onChange, children, error }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; error?: string | null }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-start gap-3">
        <span className="relative mt-d2 flex size-check shrink-0">
          <input
            id={id}
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            aria-describedby={error ? `${id}-note` : undefined}
            aria-invalid={error ? true : undefined}
            className="peer absolute -left-2.5 -top-2.5 z-10 size-[46px] cursor-pointer appearance-none rounded-tile focus-visible:outline-hidden"
          />
          <span aria-hidden="true" className="flex size-check items-center justify-center rounded-check border-hair border-line bg-surface text-onAccent peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-text peer-focus-visible:outline-solid">
            {checked && <Tick />}
          </span>
        </span>
        <label htmlFor={id} className="min-w-0 text-14 font-semibold text-muted">
          {children}
        </label>
      </div>
      {error && (
        <p id={`${id}-note`} role="alert" className="mt-d6 text-13 font-bold text-record">
          {error}
        </p>
      )}
    </div>
  );
}
