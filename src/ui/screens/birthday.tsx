import type { KeyboardEvent } from "react";
import type { Look } from "@/contract/api";
import { BackBar } from "@/ui/components/bars";
import { Button, TextButton } from "@/ui/components/button";
import { Dock } from "@/ui/components/dock";
import { ChevronBig, ChevronUp } from "@/ui/components/icons";
import { Screen } from "@/ui/components/screen";
import { Stage } from "@/ui/components/stage";
import { Notice } from "@/ui/components/states";
import { MONTHS, validBirthday } from "@/ui/format";

const wrap = (value: number, count: number) => ((value - 1 + count) % count) + 1;

function Stepper({ label, value, text, count, className, textClass, onChange }: { label: string; value: number; text: string; count: number; className: string; textClass: string; onChange: (value: number) => void }) {
  const keys = (event: KeyboardEvent) => {
    const step = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    onChange(wrap(value + step, count));
  };
  // Above the big number: the font's tall glyph box would otherwise swallow taps on the arrows.
  const arrow = "relative z-10 flex h-11 w-full items-center justify-center text-muted";
  return (
    <div className={`flex min-h-[124px] flex-col items-center justify-between rounded-[24px] border-[1.5px] border-line bg-surface py-0.5 ${className}`}>
      <button type="button" aria-label={`Next ${label}`} className={arrow} onClick={() => onChange(wrap(value + 1, count))}>
        <ChevronUp />
      </button>
      <div
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuetext={text}
        onKeyDown={keys}
        className={`-my-2 w-full rounded-[10px] text-center font-display font-extrabold leading-none ${textClass}`}
      >
        {text}
      </div>
      <button type="button" aria-label={`Previous ${label}`} className={arrow} onClick={() => onChange(wrap(value - 1, count))}>
        <ChevronBig />
      </button>
    </div>
  );
}

/** 10. Day and month only, and skippable. */
export function BirthdayScreen({
  look,
  day,
  month,
  busy,
  error,
  onBack,
  onChange,
  onSave,
  onSkip,
  onRemove,
}: {
  look: Look;
  day: number;
  month: number;
  busy?: boolean;
  error?: string | null;
  /** Set when opened from settings or the birthdays tab. */
  onBack?: () => void;
  onChange: (day: number, month: number) => void;
  onSave: () => void;
  onSkip?: () => void;
  onRemove?: () => void;
}) {
  const ok = validBirthday(day, month);
  const name = MONTHS[month - 1]!;
  return (
    <Screen>
      {onBack && (
        <div className="absolute inset-x-0 top-0">
          <BackBar onBack={onBack} />
        </div>
      )}
      <div className="flex flex-1 flex-col px-6 pt-[96px] text-center short:pt-14">
        <Stage look={look} mood="laugh" size={150} top={96} />
        <h1 className="mx-auto mt-6.5 max-w-[280px] text-34 short:mt-2 short:text-27">When&rsquo;s your birthday?</h1>
        <p className="mx-auto mt-5 max-w-[310px] text-15 font-semibold text-muted short:mt-2">So your friends can surprise you. Day and month only, no year.</p>
        <div className="mt-[38px] flex justify-center gap-4 short:mt-3">
          <Stepper label="day" value={day} text={String(day)} count={31} className="w-[116px] shrink-0" textClass="text-[3.25rem]" onChange={(v) => onChange(v, month)} />
          <Stepper label="month" value={month} text={name} count={12} className="w-[178px] min-w-0" textClass="text-30" onChange={(v) => onChange(day, v)} />
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {!ok && <Notice>{`${name} doesn’t have a ${day}${day === 31 ? "st" : "th"}.`}</Notice>}
          {error && <Notice>{error}</Notice>}
        </div>
        <Dock className="mt-auto gap-0! pb-[56px] pt-4 short:pb-2">
          <Button data-main onClick={onSave} disabled={!ok} busy={busy} busyLabel="Saving…">
            Save
          </Button>
          {onSkip && (
            <TextButton tone="muted" className="mt-4 text-16" onClick={onSkip}>
              Skip
            </TextButton>
          )}
          {onRemove && (
            <TextButton tone="muted" className="mt-4 text-16" onClick={onRemove} disabled={busy}>
              Remove my birthday
            </TextButton>
          )}
        </Dock>
      </div>
    </Screen>
  );
}
