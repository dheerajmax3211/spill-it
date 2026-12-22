import type { FormEvent } from "react";
import { LIMITS, type Look, type PlayerRef, type QuestionView, type TeaserReveal } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { Wordmark } from "@/ui/components/bars";
import { Button, ButtonLink, TextButton, TextLink } from "@/ui/components/button";
import { Confetti } from "@/ui/components/confetti";
import { Checkbox, Field } from "@/ui/components/field";
import { OptionButton, OptionRow } from "@/ui/components/option";
import { Screen } from "@/ui/components/screen";
import { SpeechBubble, Stage } from "@/ui/components/stage";
import { Notice, StateScreen } from "@/ui/components/states";
import { VoicePlayer } from "@/ui/components/voice";
import { useShowProblem } from "@/ui/components/use-show-problem";
import { TermsLine } from "./create-group";

/** In-app browsers forget people, so suggest a real one before they join. */
function InAppNotice({ copied, onCopy }: { copied?: boolean; onCopy: () => void }) {
  return (
    <div role="note" className="rounded-card border-[1.5px] border-info bg-surface px-4 py-3 text-center">
      <p className="text-14 font-bold">Open in Safari or Chrome so we remember you.</p>
      <TextButton className="text-14" onClick={onCopy}>
        {copied ? "Link copied" : "Copy the link"}
      </TextButton>
    </div>
  );
}

const SeatHint = () => (
  <div className="text-center text-13 font-semibold text-muted">
    <p>Already playing? Ask your host for your seat link.</p>
    <TextLink href="/me/account" tone="muted" className="text-13 underline underline-offset-2">
      Or sign in with your email
    </TextLink>
  </div>
);

function LinkHeader({ groupName }: { groupName: string }) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 px-6 pt-6 short:pt-3">
      <Wordmark size={22} />
      <p className="min-w-0 text-right text-14 font-bold text-muted [overflow-wrap:anywhere]">{groupName}</p>
    </header>
  );
}

/** 08. A visitor guesses the host's answer. No signup, no app. */
export function LinkGuessScreen({
  groupName,
  host,
  question,
  choice,
  busy,
  error,
  inApp,
  copied,
  roundsRunning,
  onGuess,
  onCopy,
}: {
  groupName: string;
  host: PlayerRef;
  question: QuestionView;
  /** The tapped option while the answer is on its way. */
  choice?: number | null;
  busy?: boolean;
  error?: string | null;
  inApp?: boolean;
  copied?: boolean;
  /** The group is big enough to have daily questions, which visitors do not see. */
  roundsRunning?: boolean;
  onGuess: (choice: number) => void;
  onCopy: () => void;
}) {
  return (
    <Screen>
      <LinkHeader groupName={groupName} />
      <div className="flex flex-1 flex-col px-6">
        <div className="mt-[46px] short:mt-3">
          <Stage look={host} mood="smug" size={140} top={96} label={host.name}>
            <SpeechBubble className="absolute -top-5 left-[calc(50%+35px)] w-34 max-[359px]:left-[calc(50%+14px)] short:-top-2">Bet you can&rsquo;t</SpeechBubble>
          </Stage>
        </div>
        <h1 className="mt-[26px] text-center text-26 short:mt-2 short:text-22">{question.them}</h1>
        {/* The link preview names today's question, which is for members: say why this one differs. */}
        {roundsRunning && (
          <p className="mx-auto mt-3 max-w-[320px] text-center text-13 font-bold text-muted short:mt-1.5">
            Daily questions are for the group. Warm up on {host.name}&rsquo;s, then join.
          </p>
        )}
        <div role="group" aria-label="Your guess" className={`flex flex-col gap-[9px] short:mt-3 short:gap-1.5 ${roundsRunning ? "mt-5" : "mt-[38px]"}`}>
          {question.options.map((option, i) => (
            <OptionButton key={option} data-main={i === question.options.length - 1 || undefined} height={58} state={choice === i ? "picked" : "idle"} disabled={busy} onClick={() => onGuess(i)}>
              {option}
            </OptionButton>
          ))}
        </div>
        <p className="mt-[22px] text-center text-14 font-bold text-muted short:mt-2" role={busy ? "status" : undefined}>
          {busy ? "Let’s see…" : "Tap your guess. No signup, no app."}
        </p>
        {error && (
          <div className="mt-2">
            <Notice>{error}</Notice>
          </div>
        )}
        {inApp && (
          <div className="mt-4">
            <InAppNotice copied={copied} onCopy={onCopy} />
          </div>
        )}
        <div className="mt-auto pb-1 pt-6">
          <SeatHint />
        </div>
      </div>
    </Screen>
  );
}

export interface JoinValues {
  name: string;
  adult: boolean;
  look: Look;
}
export type JoinErrors = Partial<Record<"name" | "adult" | "form", string>>;

export function checkJoin(values: JoinValues): JoinErrors {
  const errors: JoinErrors = {};
  if (!values.name.trim()) errors.name = "Tell them who you are.";
  else if (values.name.trim().length > LIMITS.nameMax) errors.name = `Keep it to ${LIMITS.nameMax} characters.`;
  if (!values.adult) errors.adult = "You need to be 18 or older to play.";
  return errors;
}

/**
 * 09. Hear it, then join. Without a `reveal` there is no first answer to play,
 * so the visitor simply names themself.
 */
export function LinkJoinScreen({
  groupName,
  host,
  question,
  reveal,
  values,
  errors,
  busy,
  talking,
  inApp,
  copied,
  demoProgress,
  onTalking,
  onChange,
  onChangeLook,
  onJoin,
  onCopy,
  onStale,
}: {
  groupName: string;
  host: PlayerRef;
  question?: QuestionView | null;
  reveal?: (TeaserReveal & { picked: number }) | null;
  values: JoinValues;
  errors: JoinErrors;
  busy?: boolean;
  talking?: boolean;
  inApp?: boolean;
  copied?: boolean;
  demoProgress?: number;
  onTalking?: (talking: boolean) => void;
  onChange: (values: JoinValues) => void;
  onChangeLook: () => void;
  onJoin: () => void;
  onCopy: () => void;
  onStale?: () => void;
}) {
  const { ref: formRef, tried } = useShowProblem(errors);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    tried();
    onJoin();
  };
  const right = reveal?.correct;
  return (
    <Screen>
      {right && <Confetti top={14} height={140} />}
      <div className="flex flex-1 flex-col px-6 pt-[46px] short:pt-3">
        <Stage look={host} mood={!reveal ? "smile" : right ? "laugh" : "sad"} size={120} top={46} talking={talking} label={host.name} />
        <h1 className={`mt-3 text-center text-38 ${!reveal ? "text-30" : right ? "text-good" : "text-record"}`}>
          {!reveal ? `${host.name} saved you a seat` : right ? "Nailed it!" : "Not quite"}
        </h1>
        {reveal && question && (
          <>
            {!right && <p className="mt-1 text-center text-14 font-bold text-muted">You said: {question.options[reveal.picked]}</p>}
            <ul className="mt-[19px] short:mt-2">
              <OptionRow state="correct">
                <span className="sr-only">{host.name} picked: </span>
                {question.options[reveal.answer]}
              </OptionRow>
            </ul>
            {reveal.audio && (
              <VoicePlayer
                className="mt-[13px]"
                src={reveal.audio.url}
                durationMs={reveal.audio.durationMs}
                label={`${host.name} explains`}
                name={host.name}
                onPlayingChange={onTalking}
                onStale={onStale}
                demoProgress={demoProgress}
              />
            )}
            {reveal.text && (
              <p className="mt-[13px] rounded-card bg-paper px-4.5 py-4 text-16 font-bold text-onAccent">&ldquo;{reveal.text}&rdquo;</p>
            )}
          </>
        )}
        <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col">
          <Field
            className="mt-3.5"
            label="Add your name to join in"
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            maxLength={LIMITS.nameMax}
            autoComplete="given-name"
            error={errors.name}
          />
          <button type="button" onClick={onChangeLook} className="mt-3.5 flex min-h-[60px] items-center gap-3.5 rounded-button border-[1.5px] border-line bg-surface px-3 text-left">
            <Character colour={values.look.colour} accessory={values.look.accessory} mood="wink" size={48} />
            <span className="text-14 font-bold text-muted">This is you. Tap to change.</span>
          </button>
          <div className="mt-[18px]">
            <Checkbox checked={values.adult} onChange={(adult) => onChange({ ...values, adult })} error={errors.adult}>
              <TermsLine short />
            </Checkbox>
          </div>
          {errors.form && (
            <div className="mt-3">
              <Notice>{errors.form}</Notice>
            </div>
          )}
          <Button type="submit" className="mt-[18px]" busy={busy} busyLabel="Pulling up a chair…">
            Join {groupName}
          </Button>
        </form>
        {inApp && (
          <div className="mt-4">
            <InAppNotice copied={copied} onCopy={onCopy} />
          </div>
        )}
        <div className="flex flex-col pb-4 pt-5">
          <TextLink href="/new">Start my own group</TextLink>
          {!reveal && <SeatHint />}
        </div>
      </div>
    </Screen>
  );
}

/** The link was replaced, never existed, or the group has 20 people already. */
export function LinkClosedScreen({ reason, groupName }: { reason: "replaced" | "full"; groupName?: string }) {
  return (
    <StateScreen
      mood={reason === "full" ? "shock" : "sad"}
      title={reason === "full" ? "Full house" : "This link stopped working"}
      actions={
        <>
          <ButtonLink href="/new">Start my own group</ButtonLink>
          <TextLink href="/me/account" tone="muted">
            Already playing? Sign in with your email
          </TextLink>
        </>
      }
    >
      <p>
        {reason === "full"
          ? `${groupName ?? "This group"} already has ${LIMITS.maxMembers} people. That is as loud as it gets.`
          : "The host may have made a new one. Ask your group for the latest link."}
      </p>
    </StateScreen>
  );
}
