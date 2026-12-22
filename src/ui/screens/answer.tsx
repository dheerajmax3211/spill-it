import type { ReactNode } from "react";
import { LIMITS, type Look, type QuestionView } from "@/contract/api";
import { BackBar, StepsBar } from "@/ui/components/bars";
import { Button, TextButton } from "@/ui/components/button";
import { cx } from "@/ui/components/cx";
import { Dock } from "@/ui/components/dock";
import { TextBox } from "@/ui/components/field";
import { GroupFrame, type Frame } from "@/ui/components/group-frame";
import { MicButton } from "@/ui/components/mic-button";
import { OptionButton } from "@/ui/components/option";
import { Screen } from "@/ui/components/screen";
import { Stage } from "@/ui/components/stage";
import { Notice } from "@/ui/components/states";
import { formatDuration, VoicePlayer } from "@/ui/components/voice";
import { useShowProblem } from "@/ui/components/use-show-problem";

export interface PickProps {
  question: QuestionView;
  choice: number | null;
  typing: boolean;
  text: string;
  hint?: string | null;
  error?: string | null;
  /** News from another screen, such as the link having been copied on 11. */
  notice?: string | null;
  busy?: boolean;
  onPick: (choice: number) => void;
  onMic: () => void;
  onType: (typing: boolean) => void;
  onText: (text: string) => void;
  onSaveText: () => void;
}

const Copied = ({ notice, className }: { notice: string; className: string }) => (
  <p role="status" className={cx("rounded-card border-hair border-good bg-surface px-4 py-3 text-center text-14 font-bold text-good short:py-2 tiny:py-1", className)}>
    {notice}
  </p>
);

function Options({ question, choice, onPick, height, gap }: Pick<PickProps, "question" | "choice" | "onPick"> & { height: number; gap: string }) {
  return (
    <div role="group" aria-label="Pick one" data-problem={choice === null || undefined} className={`flex flex-col ${gap}`}>
      {question.options.map((option, i) => (
        <OptionButton key={option} height={height} state={choice === i ? "picked" : "idle"} onClick={() => onPick(i)}>
          {option}
        </OptionButton>
      ))}
    </div>
  );
}

/**
 * The text box and its Save, which stays in view. A direct child of the tall column, so that
 * the dock can stick above the tab bar.
 */
function TypedAnswer({ tabs, choice, text, busy, error, onText, onSaveText, onType }: PickProps & { tabs?: boolean }) {
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        onSaveText();
      }}
    >
      <TextBox
        // Above the tab bar there is less room: a smaller box, and the way back to the mic beside its label.
        className={tabs ? "mt-1 [&_textarea]:h-16 [&_textarea]:py-2 tiny:[&_textarea]:h-12 tiny:[&_textarea]:py-1" : "mt-4 tiny:mt-1 tiny:[&_textarea]:h-16 tiny:[&_textarea]:py-2"}
        label="Say why"
        action={
          tabs && (
            <TextButton className="-my-3 text-14" onClick={() => onType(false)}>
              Use the mic instead
            </TextButton>
          )
        }
        max={LIMITS.textAnswerMax}
        value={text}
        aria-invalid={error && choice !== null ? true : undefined}
        onChange={(e) => onText(e.target.value)}
        // The docked Save covers the foot of a short screen; bring the box clear of it to type.
        onFocus={(e) => e.currentTarget.scrollIntoView({ block: "center" })}
        placeholder="Because…"
      />
      <Dock tabs={tabs} className={tabs ? "mt-1 gap-1! pt-0! pb-2" : "mt-2 pb-2"}>
        {error && <Notice>{error}</Notice>}
        <Button data-main type="submit" busy={busy} busyLabel="Saving…">
          Save
        </Button>
      </Dock>
    </form>
  );
}

/** What the mic is for, or why it did not start: said where the thumb already is. */
function MicCaption({ error, hint, children, className }: { error?: string | null; hint?: string | null; children: string; className: string }) {
  const kind = error ? "alert" : hint ? "status" : undefined;
  return (
    <p key={kind ?? "caption"} role={kind} className={cx(className, error && "text-record", !error && hint && "text-muted")}>
      {error || hint || children}
    </p>
  );
}

/** Shows what is wrong after a tap on the mic or Save that could not go through. */
function useAnswerProblem(props: PickProps) {
  const problem = useShowProblem<HTMLDivElement>(props.error);
  const retried = (action: () => void) => () => {
    problem.tried();
    action();
  };
  return { ref: problem.ref, props: { ...props, onMic: retried(props.onMic), onSaveText: retried(props.onSaveText) } };
}

/** 03. The host's first answer, made while starting the group. */
export function FirstAnswerScreen({ onBack, ...given }: PickProps & { onBack?: () => void }) {
  const { ref, props } = useAnswerProblem(given);
  return (
    <Screen>
      <StepsBar step={2} onBack={onBack} href={onBack ? undefined : "/"} />
      <div ref={ref} className="flex flex-1 flex-col px-6 pt-d20 short:pt-1">
        {props.notice && <Copied notice={props.notice} className="mb-3 short:mb-1" />}
        <h1 className="text-center text-27 short:text-22">{props.question.you}</h1>
        <div className="mt-d28 short:mt-3 tiny:mt-2">
          <Options question={props.question} choice={props.choice} onPick={props.onPick} height={54} gap="gap-d7 tiny:gap-1" />
        </div>
        <p className="mx-auto mt-2 max-w-wave text-center text-14 font-bold text-muted short:mt-1 short:text-13">Now say why. Anyone with your group link can guess and hear this one.</p>
        {props.typing ? (
          <TypedAnswer {...props} />
        ) : (
          // Side by side on a short screen, so the button and what it does are both on it.
          <div className="mt-d28 flex flex-col items-center short:mt-2 short:flex-row short:justify-center short:gap-2">
            <div className="shrink-0 short:[zoom:0.7]">
              <MicButton size={96} disabled={props.choice === null} onClick={props.onMic} label="Record your answer" />
            </div>
            <MicCaption error={props.error} hint={props.hint} className="mt-d14 text-center text-15 font-bold short:mt-0 short:max-w-40 short:text-left">
              Tap and talk, up to 20 seconds
            </MicCaption>
          </div>
        )}
        <TextButton className="mt-auto" onClick={() => props.onType(!props.typing)}>
          {props.typing ? "Use the mic instead" : "Type it instead"}
        </TextButton>
        <div className="h-3 shrink-0" />
      </div>
    </Screen>
  );
}

/** 12. Your turn on a normal day. */
export function SpotlightPickScreen({ frame, look, canSwap, swapping, onSwap, ...given }: PickProps & { frame: Frame; look: Look; canSwap: boolean; swapping?: boolean; onSwap: () => void }) {
  const { ref, props } = useAnswerProblem(given);
  return (
    <GroupFrame frame={frame} tab="today">
      <div ref={ref} className="flex flex-1 flex-col px-6 pt-2 short:pt-0">
        {/*
         * The screen is full. The copied-link notice takes the character's place; typing, the box has to
         * clear Save, so below the drawn height the character makes way, and on a short screen the title too.
         */}
        {props.notice && <Copied notice={props.notice} className="mb-2 tiny:mb-1" />}
        <Stage look={look} mood="shock" size={112} top={66} half={140} className={props.notice ? "hidden" : props.typing ? "under-844:hidden" : "tiny:hidden"} />
        <h1 className={cx("mt-d6 text-center text-34 text-accent short:mt-0 short:text-27", props.typing && "short:sr-only")}>You&rsquo;re up!</h1>
        <h2 className="mt-d10 text-center text-19 short:mt-1 short:text-16">{props.question.you}</h2>
        <div className="mt-d15 short:mt-2 tiny:mt-1">
          <Options question={props.question} choice={props.choice} onPick={props.onPick} height={48} gap="gap-d5 tiny:gap-1" />
        </div>
        {/* Typing on the smallest phones there is no line for the swap; it is back with the mic. */}
        {canSwap && (
          <TextButton className={cx("-my-d6 text-14 tiny:-my-2", props.typing && "tiny:hidden")} onClick={onSwap} disabled={swapping}>
            {swapping ? "Swapping…" : "Swap this question (1 left)"}
          </TextButton>
        )}
        {props.typing ? (
          <TypedAnswer {...props} tabs />
        ) : (
          <div className={`flex flex-col items-center under-844:mt-1 under-844:flex-row under-844:justify-center under-844:gap-1 ${canSwap ? "mt-2" : "mt-6"}`}>
            <div className="shrink-0 under-844:[zoom:0.75]">
              <MicButton size={72} disabled={props.choice === null} onClick={props.onMic} label="Record your answer" />
            </div>
            <div className="flex flex-col items-center under-844:items-start">
              <MicCaption error={props.error} hint={props.hint} className="mt-3 text-center text-14 font-bold text-muted under-844:mt-0 under-844:max-w-48 under-844:px-3 under-844:text-left">
                Pick one, then tap to say why
              </MicCaption>
              <TextButton className="-mt-1 text-14 under-844:self-start" onClick={() => props.onType(true)}>
                Type it instead
              </TextButton>
            </div>
          </div>
        )}
      </div>
    </GroupFrame>
  );
}

const LIVE_HEIGHTS = [18, 38, 62, 30, 80, 52, 28, 66, 44, 24];

/** 04. Recording. */
export function RecordingScreen({ look, elapsedMs, onStop, onBack }: { look: Look; elapsedMs: number; onStop: () => void; onBack: () => void }) {
  const done = (elapsedMs / LIMITS.maxAudioMs) * 32;
  return (
    <Screen>
      <BackBar onBack={onBack} right={`${formatDuration(Math.floor(elapsedMs / 1000) * 1000)} / ${formatDuration(LIMITS.maxAudioMs)}`} />
      <div className="flex flex-1 flex-col px-6 pt-d64 short:pt-4">
        <Stage look={look} mood="laugh" size={170} top={120} />
        <h1 className="mt-d36 text-center text-36 short:mt-2 short:text-30">Spill it.</h1>
        <div aria-hidden="true" className="mx-auto mt-d45 flex h-20 w-full short:mt-4 short:h-20 max-w-wave items-center justify-between">
          {Array.from({ length: 32 }, (_, i) => (
            <span key={i} className={`w-1.5 min-w-0 shrink rounded-full ${i < done ? "bg-record" : "bg-line"}`} style={{ height: LIVE_HEIGHTS[i % LIVE_HEIGHTS.length] }} />
          ))}
        </div>
        <div className="mt-d38 flex flex-col items-center short:mt-3">
          <MicButton size={104} live onClick={onStop} label="Stop recording" />
          <p role="status" className="mt-6 text-center text-15 font-bold text-muted short:mt-2">
            Tap to stop
          </p>
        </div>
      </div>
    </Screen>
  );
}

/** 05. Play it back, use it or go again. */
export function ReviewScreen({
  look,
  src,
  durationMs,
  talking,
  busy,
  error,
  demoProgress,
  onTalking,
  onUse,
  onAgain,
  onBack,
}: {
  look: Look;
  src: string | null;
  durationMs: number;
  talking?: boolean;
  busy?: boolean;
  error?: string | null;
  demoProgress?: number;
  onTalking?: (talking: boolean) => void;
  onUse: () => void;
  onAgain: () => void;
  /** Back to the question without recording. */
  onBack: () => void;
}) {
  return (
    <Screen>
      <BackBar onBack={onBack} />
      <div className="flex flex-1 flex-col px-6 pt-d44 short:pt-2">
        <Stage look={look} mood="wink" size={150} top={100} talking={talking} />
        <h1 className="mt-d50 text-center text-32 short:mt-4">Happy with that?</h1>
        <VoicePlayer className="mt-d36 short:mt-4" src={src} durationMs={durationMs} label="Your answer" name="your answer" onPlayingChange={onTalking} demoProgress={demoProgress} />
        <p className="mx-auto mt-d20 max-w-copy text-center text-15 font-semibold text-muted short:mt-3">Your friends hear this only after they&rsquo;ve guessed.</p>
        <Dock className="mt-auto pt-6 short:pb-2 short:pt-3">
          {error && <Notice>{error}</Notice>}
          <Button data-main onClick={onUse} busy={busy} busyLabel="Sending it up…">
            {error ? "Try again" : "Use this one"}
          </Button>
          <Button kind="secondary" onClick={onAgain} disabled={busy}>
            Record again
          </Button>
        </Dock>
      </div>
    </Screen>
  );
}

/** 11. The microphone is blocked. Recording is never the only way to answer. */
export function MicBlockedScreen({
  look,
  inApp,
  hasDraft,
  onCopy,
  onRetry,
  onType,
  onBack,
}: {
  look: Look;
  inApp: boolean;
  hasDraft: boolean;
  onCopy: () => void;
  onRetry: () => void;
  onType: () => void;
  onBack: () => void;
}) {
  return (
    <Screen>
      <BackBar onBack={onBack} />
      <div className="flex flex-1 flex-col px-6 pt-d44 text-center short:pt-2">
        <Stage look={look} mood="sad" size={150} top={100} />
        <h1 className="mx-auto mt-d36 max-w-lead text-30 short:mt-3 short:text-27">This app is covering my ears</h1>
        <p className="mx-auto mt-d22 max-w-copy text-15 font-semibold text-muted short:mt-d10">
          {inApp
            ? "Chat apps sometimes block the mic in their built-in browser. Open in Safari or Chrome and it will work. Add your email first, or ask your host for a seat link, so it’s still you there."
            : "The microphone is switched off for this page. Allow it in your browser’s settings, then try again. Or just type."}
        </p>
        {hasDraft && <p className="mt-d64 text-14 font-bold text-good short:mt-3">Your draft is saved.</p>}
        <Dock className="mt-auto pt-6 short:pb-2 short:pt-3">
          {inApp ? (
            <Button data-main onClick={onCopy}>Copy link, open in browser</Button>
          ) : (
            <Button data-main onClick={onRetry}>
              Try the mic again
            </Button>
          )}
          <Button kind="secondary" onClick={onType}>
            Type my answer instead
          </Button>
        </Dock>
      </div>
    </Screen>
  );
}

/** 13. Saved. Now send the question to the group. Shown until guessing closes. */
export function PostQuestionScreen({
  look,
  message,
  revealAt,
  copied,
  onBack,
  onPost,
  onCopy,
  children,
}: {
  look: Look;
  /** What will be sent, as shown in the preview bubble. */
  message: string;
  revealAt: string;
  copied?: boolean;
  onBack: () => void;
  onPost: () => void;
  onCopy: () => void;
  children?: ReactNode;
}) {
  return (
    <Screen>
      <BackBar onBack={onBack} />
      <div className="flex flex-1 flex-col px-6 pt-6 text-center short:pt-1">
        <Stage look={look} mood="wink" size={130} top={80} half={150} />
        <h1 className="mx-auto mt-d18 max-w-lead text-30 short:mt-2 short:text-27">Saved. Now make them guess.</h1>
        <p className="mt-6 text-14 font-bold text-muted short:mt-2">This goes to your group:</p>
        <div className="mx-3 mt-d10 min-h-32 rounded-row short:min-h-0 short:py-3 bg-paper px-d18 py-4 text-left text-15 font-bold leading-[1.65] text-onAccent [overflow-wrap:anywhere]">
          {message}
        </div>
        <Dock className="mt-auto pt-6 short:pt-3">
          <Button data-main kind="good" onClick={onPost}>
            Post to your group
          </Button>
          <Button kind="secondary" onClick={onCopy}>
            {copied ? "Copied" : "Copy message"}
          </Button>
        </Dock>
        <p className="mt-4 pb-d44 text-13 font-semibold text-muted short:mt-2 short:pb-3">Reveals when everyone has guessed, or at {revealAt}.</p>
        {children}
      </div>
    </Screen>
  );
}
