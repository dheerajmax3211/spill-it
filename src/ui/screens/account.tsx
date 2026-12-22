import type { FormEvent } from "react";
import type { Look, Recording, SeatPreview } from "@/contract/api";
import { BackBar } from "@/ui/components/bars";
import { Button, ButtonLink, TextButton, TextLink } from "@/ui/components/button";
import { Dock } from "@/ui/components/dock";
import { Field } from "@/ui/components/field";
import { Screen } from "@/ui/components/screen";
import { Stage } from "@/ui/components/stage";
import { Notice, StateScreen } from "@/ui/components/states";
import { VoicePlayer } from "@/ui/components/voice";
import { useShowProblem } from "@/ui/components/use-show-problem";

export type AccountStep = "email" | "code" | "done";

/** 26. Add an email to keep your seat, or sign back in with one. */
export function SaveAccountScreen({
  step,
  look,
  email,
  code,
  busy,
  error,
  backHref,
  savedEmail,
  doneHref,
  onEmail,
  onCode,
  onSend,
  onVerify,
  onChangeEmail,
}: {
  step: AccountStep;
  look: Look;
  email: string;
  code: string;
  busy?: boolean;
  error?: string | null;
  backHref: string;
  /** Already attached to this account. */
  savedEmail?: string | null;
  doneHref: string;
  onEmail: (email: string) => void;
  onCode: (code: string) => void;
  onSend: () => void;
  onVerify: () => void;
  onChangeEmail: () => void;
}) {
  const { ref: formRef, tried } = useShowProblem(error);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    tried();
    if (step === "email") onSend();
    else onVerify();
  };
  const title = step === "done" ? "Seat saved" : step === "code" ? "Check your email" : "Keep your seat";
  const blurb =
    step === "done"
      ? `${email || savedEmail} brings you back on any phone or browser.`
      : step === "code"
        ? `We sent a 6-digit code to ${email}.`
        : savedEmail
          ? `Your seat is saved under ${savedEmail}.`
          : "Add an email. If you change phone or browser, a 6-digit code brings you back.";
  return (
    <Screen>
      <BackBar href={backHref} title="Save my account" />
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-1 flex-col px-6 pt-[34px] text-center short:pt-1">
        <Stage look={look} mood={error ? "sad" : "wink"} size={130} top={90} half={150} />
        <h1 className="mt-[26px] text-30 short:mt-2">{title}</h1>
        <p className="mx-auto mt-5 max-w-[310px] text-15 font-semibold text-muted [overflow-wrap:anywhere] short:mt-2">{blurb}</p>
        {step === "email" && (
          <Field
            className="mt-[58px] text-left short:mt-4"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onEmail(e.target.value)}
          />
        )}
        {step === "code" && (
          <Field
            className="mt-[58px] text-left short:mt-4"
            label="6-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onCode(e.target.value.replace(/\D/g, ""))}
          />
        )}
        {error && (
          <div className="mt-3">
            <Notice>{error}</Notice>
          </div>
        )}
        <Dock className="mt-auto pt-8 short:pt-3">
          {step === "done" ? (
            <ButtonLink main href={doneHref}>
              Back to the show
            </ButtonLink>
          ) : (
            <Button data-main type="submit" busy={busy} busyLabel={step === "email" ? "Sending…" : "Checking…"} disabled={step === "code" && code.length !== 6}>
              {step === "email" ? "Send me a code" : "Confirm code"}
            </Button>
          )}
        </Dock>
        <div className="flex min-h-[148px] short:min-h-0 short:pb-3 flex-col items-center gap-1 pt-4">
          {step === "email" && <p className="max-w-[310px] text-13 font-semibold text-muted">Saved one already? Use this box to sign in.</p>}
          {step === "code" && (
            <>
              <TextButton onClick={onSend} disabled={busy}>
                Send a new code
              </TextButton>
              <TextButton tone="muted" onClick={onChangeEmail}>
                Use a different email
              </TextButton>
            </>
          )}
        </div>
      </form>
    </Screen>
  );
}

export type RecordingEntry = Recording;

/** 27. Your clips. */
export function RecordingsScreen({ items, backHref, demoProgress, onDelete, onStale }: { items: RecordingEntry[]; backHref: string; demoProgress?: number; onDelete: (item: RecordingEntry) => void; onStale?: () => void }) {
  return (
    <Screen>
      <BackBar href={backHref} title="My recordings" />
      <div className="flex flex-1 flex-col px-6 pt-3.5">
        <h1 className="text-28">Your voice notes</h1>
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col justify-center pb-16 text-center">
            <Stage look={{ colour: "sky", accessory: "headphones" }} mood="sleep" size={130} top={260} />
            <p className="mx-auto mt-9 max-w-[300px] text-15 font-semibold text-muted">Nothing on tape yet. Your turn will come.</p>
          </div>
        ) : (
          <ul className="mt-[22px] flex flex-col gap-[22px] pb-6">
            {items.map((item) => (
              <li key={item.mediaId}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 font-body text-15 font-bold leading-snug">{item.question}</h2>
                  <button type="button" onClick={() => onDelete(item)} aria-label={`Delete recording: ${item.question}`} className="hit shrink-0 text-13 font-bold text-record">
                    Delete
                  </button>
                </div>
                <VoicePlayer className="mt-2.5" src={item.audio.url} durationMs={item.audio.durationMs} label={item.groupName} name={`your answer to ${item.question}`} demoProgress={demoProgress} onStale={onStale} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Screen>
  );
}

export type SeatState = "ready" | "claiming" | "invalid";

/** A seat link from the host. It names whose seat it is before anything moves. */
export function SeatScreen({ state, seat, error, onClaim }: { state: SeatState; seat?: SeatPreview | null; error?: string | null; onClaim: () => void }) {
  if (state === "invalid" || !seat)
    return (
      <StateScreen
        mood="sad"
        title="That seat link is spent"
        actions={
          <>
            <ButtonLink href="/">Back to the start</ButtonLink>
            <TextLink href="/me/account" tone="muted">
              Sign in with your email
            </TextLink>
          </>
        }
      >
        <p>Seat links work once, for 24 hours. Ask your host for a fresh one.</p>
      </StateScreen>
    );
  if (!seat.canClaim)
    return (
      <StateScreen mood="shock" title={`This is ${seat.name}’s seat`} actions={<ButtonLink href="/">Back to the start</ButtonLink>}>
        <p>
          This browser already has its own Spotlight seat, so it can’t take {seat.name}’s. Send them the link, or open it on their phone.
        </p>
      </StateScreen>
    );
  return (
    <StateScreen
      mood="wink"
      title={`Are you ${seat.name}?`}
      actions={
        <>
          {error && <Notice>{error}</Notice>}
          <Button data-main onClick={onClaim} busy={state === "claiming"} busyLabel="Saving your seat…">
            Yes, I’m {seat.name}
          </Button>
          <TextLink href="/" tone="muted">
            No, that’s not me
          </TextLink>
        </>
      }
    >
      <p>
        This is {seat.name}’s seat in {seat.groupName}. Taking it moves their place and points into this browser. It only works once.
      </p>
      {seat.replaces && <p className="mt-3 text-record">This browser is also in {seat.groupName} as {seat.replaces}. That second seat is removed.</p>}
    </StateScreen>
  );
}
