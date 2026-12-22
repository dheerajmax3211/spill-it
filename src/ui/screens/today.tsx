import { useEffect, useRef } from "react";
import Link from "next/link";
import type { Look, Mood, PlayerRef, QuestionView, RoundResult } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { Button, ButtonLink, TextButton } from "@/ui/components/button";
import { Confetti } from "@/ui/components/confetti";
import { Dock } from "@/ui/components/dock";
import { GroupFrame, type Frame } from "@/ui/components/group-frame";
import { ChevronRight } from "@/ui/components/icons";
import { OptionButton, OptionRow } from "@/ui/components/option";
import { BottomSheet } from "@/ui/components/sheet";
import { Stage } from "@/ui/components/stage";
import { Notice } from "@/ui/components/states";
import { inView } from "@/ui/components/use-show-problem";
import { VoicePlayer } from "@/ui/components/voice";
import { listNames } from "@/ui/copy";
import { daysLeft } from "@/ui/format";

export interface Banner {
  player: PlayerRef;
  daysAway: number;
  href: string;
}

/** Only ever about a friend: the server never sends someone their own. */
export function BirthdayBanner({ player, daysAway, href }: Banner) {
  const when = daysAway === 0 ? "is today" : `is in ${daysLeft(daysAway)}`;
  return (
    <Link href={href} className="flex min-h-[76px] shrink-0 items-center gap-3 rounded-card border-hair border-info bg-surface px-3 py-2">
      <Character colour={player.colour} accessory={player.accessory} size={52} alive={false} />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="block text-15 font-bold">
          {player.name}&rsquo;s birthday {when}
        </span>
        <span className="mt-d6 block text-12 font-semibold text-muted">{player.name} can&rsquo;t see this</span>
      </span>
      <span className="text-muted">
        <ChevronRight />
      </span>
    </Link>
  );
}

/** 14. Guess what they picked. */
export function TodayGuessScreen({
  frame,
  spotlight,
  question,
  choice,
  opensAt,
  guessed,
  answered,
  revealAt,
  busy,
  error,
  banner,
  onPick,
  onLock,
  onPoke,
}: {
  frame: Frame;
  spotlight: PlayerRef;
  question: QuestionView;
  choice: number | null;
  /** Set while guessing has not opened yet, e.g. "tomorrow at 8 am". */
  opensAt?: string | null;
  guessed: PlayerRef[];
  answered: boolean;
  revealAt: string;
  busy?: boolean;
  error?: string | null;
  banner?: Banner | null;
  onPick: (choice: number) => void;
  onLock: () => void;
  onPoke: () => void;
}) {
  const who = guessed.length ? `${listNames(guessed.map((p) => p.name))} ${guessed.length === 1 ? "has" : "have"} guessed.` : "Nobody has guessed yet.";
  return (
    <GroupFrame frame={frame} tab="today">
      <div className="flex flex-1 flex-col px-6 pt-6 short:pt-2">
        <Stage look={spotlight} mood="smug" size={128} top={82} half={150} />
        <h1 className="mt-d14 text-center text-28 short:mt-d6 short:text-22">{spotlight.name}&rsquo;s on the spot</h1>
        <h2 className="mx-auto mt-d17 max-w-lead text-center text-19 text-muted short:mt-d6 short:text-16">{question.them}</h2>
        <div role="group" aria-label={`What did ${spotlight.name} pick?`} className="mt-d27 flex flex-col gap-d9 short:mt-3 short:gap-d6">
          {question.options.map((option, i) => (
            <OptionButton key={option} height={52} state={choice === i ? "picked" : "idle"} disabled={Boolean(opensAt) || busy} onClick={() => onPick(i)}>
              {option}
            </OptionButton>
          ))}
        </div>
        <Dock tabs className="mt-2 short:mt-0">
          {error && <Notice>{error}</Notice>}
          <Button data-main onClick={onLock} disabled={choice === null || Boolean(opensAt)} busy={busy} busyLabel="Locking it…">
            {opensAt ? `Guessing opens ${opensAt}` : "Lock it in"}
          </Button>
        </Dock>
        <div className="mt-d18 flex items-center gap-3 short:mt-3">
          {guessed.length > 0 && (
            <ul aria-hidden="true" className="flex shrink-0">
              {guessed.slice(0, 3).map((p, i) => (
                <li key={p.id} className={`flex size-[38px] items-center justify-center rounded-full bg-raised ${i ? "-ml-d6" : ""}`}>
                  <Character colour={p.colour} accessory={p.accessory} size={32} alive={false} />
                </li>
              ))}
            </ul>
          )}
          <p className="min-w-0 text-13 font-semibold text-muted">
            {who} Reveals when everyone&rsquo;s in, or at {revealAt}.
          </p>
        </div>
        {!answered && !opensAt && (
          <TextButton className="mt-1 text-14" onClick={onPoke}>
            {spotlight.name} hasn&rsquo;t answered yet. Poke them
          </TextButton>
        )}
        {banner && (
          <div className="mt-4">
            <BirthdayBanner {...banner} />
          </div>
        )}
        <div className="h-4 shrink-0" />
      </div>
    </GroupFrame>
  );
}

export interface Waiter {
  player: PlayerRef;
  done: boolean;
  isYou: boolean;
}

const DONE_MOODS: Mood[] = ["smile", "smug", "laugh"];

/** 15. Waiting for the others, or for the spotlight to answer. */
export function TodayWaitingScreen({
  frame,
  spotlight,
  isSpotlight,
  spotlightAnswered,
  people,
  revealAt,
  myPick,
  banner,
  onPoke,
  onPost,
}: {
  frame: Frame;
  spotlight: PlayerRef;
  isSpotlight?: boolean;
  spotlightAnswered: boolean;
  /** Everyone expected to guess, in joining order. */
  people: Waiter[];
  revealAt: string;
  myPick?: string | null;
  banner?: Banner | null;
  /** Poke the missing person or people. */
  onPoke: () => void;
  /** The spotlight's way back to the question post. */
  onPost?: () => void;
}) {
  const missing = people.filter((p) => !p.done);
  const onlyOne = missing.length === 1 ? missing[0]!.player.name : null;
  const forSpotlight = !spotlightAnswered && !isSpotlight;
  const title = forSpotlight
    ? `Waiting on ${spotlight.name}`
    : onlyOne
      ? `Waiting on ${onlyOne}`
      : missing.length
        ? `Waiting on ${missing.length} of them`
        : "Everyone’s in";
  const sub = forSpotlight
    ? `${spotlight.name} hasn’t answered yet. It reveals at ${revealAt}.`
    : onlyOne
      ? `It reveals the second ${onlyOne} guesses. Or at ${revealAt}.`
      : missing.length
        ? `It reveals when everyone’s in. Or at ${revealAt}.`
        : `It reveals at ${revealAt}.`;
  const pokeName = forSpotlight ? spotlight.name : onlyOne;
  let doneIndex = 0;
  return (
    <GroupFrame frame={frame} tab="today">
      <div className="flex flex-1 flex-col px-6 pt-d30 text-center short:pt-2">
        <Stage look={spotlight} mood="think" size={120} top={88} half={140} />
        <h1 className="mt-d14 text-34 short:mt-d6 short:text-27">{title}</h1>
        <p className="mx-auto mt-d17 max-w-intro text-15 font-semibold text-muted short:mt-2">{sub}</p>
        <ul aria-label="Who has guessed" className="mt-d20 grid min-h-[136px] shrink-0 grid-cols-4 gap-y-3 short:mt-3 short:min-h-0 rounded-panel border-hair border-line bg-surface px-d6 py-3">
          {people.map(({ player, done, isYou }) => (
            <li key={player.id} className="flex min-w-0 flex-col items-center">
              <Character colour={player.colour} accessory={player.accessory} mood={done ? DONE_MOODS[doneIndex++ % 3] : "sleep"} size={54} alive={false} />
              <span className="mt-d6 max-w-full px-d2 text-13 font-bold [overflow-wrap:anywhere]">{isYou ? "You" : player.name}</span>
              <span className={`text-12 font-bold ${done ? "text-good" : "text-muted"}`}>{done ? "In" : "Snoozing"}</span>
            </li>
          ))}
        </ul>
        {myPick && <p className="mt-3 text-14 font-bold text-muted">You said: {myPick}</p>}
        <Dock tabs className="mt-6 short:mt-1">
          {(forSpotlight || missing.length > 0) && (
            <Button data-main kind="good" onClick={onPoke}>
              {pokeName ? `Poke ${pokeName} on WhatsApp` : "Poke them on WhatsApp"}
            </Button>
          )}
          {onPost && (
            <Button kind="secondary" onClick={onPost}>
              Post the question again
            </Button>
          )}
        </Dock>
        {banner && (
          <div className="mt-auto pt-d40 text-left">
            <BirthdayBanner {...banner} />
          </div>
        )}
        <div className="h-tall max-h-tall shrink short:h-4" />
      </div>
    </GroupFrame>
  );
}

export interface NextUp {
  player: PlayerRef;
  isYou: boolean;
  /** "Tomorrow", "Today" or a day name. */
  when: string;
  /** While guessing has not opened, when it will: "8 am". */
  opens?: string | null;
}

function NextChip({ next }: { next: NextUp | null }) {
  return (
    <div className="flex min-h-14 shrink-0 items-center gap-d14 rounded-button border-hair border-accent bg-surface px-3 py-2 text-left">
      {next && <Character colour={next.player.colour} accessory={next.player.accessory} mood="shock" size={40} alive={false} />}
      <p className="min-w-0 text-15 font-bold text-accent">
        {next ? `${next.when}: ${next.isYou ? "you’re" : `${next.player.name} is`} on the spot` : "The show pauses until there are 3 of you."}
        {next?.opens && <span className="block text-13 text-muted">Opens at {next.opens}</span>}
      </p>
    </div>
  );
}

export function revealHeadline(result: RoundResult, isSpotlight: boolean): string {
  const right = result.guesses.filter((g) => g.correct).length;
  if (result.guesses.length === 0) return isSpotlight ? "Nobody guessed you!" : "Nobody guessed!";
  if (right === 0) return "Nobody saw that coming!";
  if (right === result.guesses.length && right > 1) return isSpotlight ? "They’ve got your number" : `Too easy, ${result.spotlight.name}!`;
  return isSpotlight ? "Your pick is out!" : `${result.spotlight.name}’s pick is in!`;
}

function Chips({ looks, highlight }: { looks: { id: string; name: string; look: Look; mood: Mood }[]; highlight: boolean }) {
  return (
    <span className="flex shrink-0 flex-row-reverse flex-wrap justify-start">
      {looks.map(({ id, name, look, mood }, i) => (
        <span key={id} className="reveal-hop -ml-1 inline-block" style={{ "--hop": i } as React.CSSProperties}>
          <span className={highlight ? "flex size-[42px] items-center justify-center rounded-full bg-bg" : "flex"}>
            <Character colour={look.colour} accessory={look.accessory} mood={mood} size={highlight ? 38 : 30} alive={false} label={`${name} guessed this`} />
          </span>
        </span>
      ))}
    </span>
  );
}

/** 16. The reveal: the one big moment, then post it. */
export function RevealScreen({
  frame,
  result,
  isSpotlight,
  meId,
  next,
  talking,
  animate = true,
  banner,
  demoProgress,
  error,
  preparing,
  sending,
  justPosted,
  onTalking,
  onPost,
  onStale,
  onContinue,
  continueLabel,
}: {
  frame: Frame;
  result: RoundResult;
  isSpotlight: boolean;
  meId: string;
  next: NextUp | null;
  talking?: boolean;
  animate?: boolean;
  banner?: Banner | null;
  demoProgress?: number;
  error?: string | null;
  /** The result card is still downloading. */
  preparing?: boolean;
  /** Tapped, and not yet back from the share sheet and the server. */
  sending?: boolean;
  /** Just sent from here: who posted is brought into view before the screen moves on. */
  justPosted?: boolean;
  onTalking?: (talking: boolean) => void;
  onPost: () => void;
  onStale?: () => void;
  onContinue?: () => void;
  continueLabel?: string;
}) {
  const answer = result.answer ?? 0;
  const order = [answer, ...result.question.options.map((_, i) => i).filter((i) => i !== answer)];
  const right = result.guesses.filter((g) => g.correct);
  const name = isSpotlight ? "You" : result.spotlight.name;
  const postedLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (justPosted && postedLine.current && !inView(postedLine.current)) postedLine.current.scrollIntoView({ block: "center" });
  }, [justPosted]);
  return (
    <GroupFrame frame={frame} tab="today">
      <div className={`flex flex-1 flex-col px-6 pt-2 text-center short:pt-1 ${animate ? "reveal" : ""}`}>
        <Confetti top={62} height={86} delayMs={animate ? 700 : 0} />
        <Stage look={result.spotlight} mood="laugh" size={104} top={66} half={125} talking={talking} />
        <h1 className="mt-1 text-28 short:text-22">{revealHeadline(result, isSpotlight)}</h1>
        <p className="mx-auto mt-d6 max-w-prompt text-14 font-bold text-muted short:mt-1 short:text-13">{result.question.them}</p>
        <ul aria-label="Options and who picked them" className="mt-3 flex flex-col gap-d7 text-left short:mt-2 short:gap-1">
          {order.map((index) => {
            const here = result.guesses.filter((g) => g.choice === index);
            const correct = index === answer;
            return (
              <OptionRow
                key={index}
                state={correct ? "correct" : "faded"}
                height={correct ? 54 : 40}
                className={correct ? "reveal-answer mb-d7! short:mb-d5!" : "py-0!"}
                aside={
                  here.length > 0 && (
                    <Chips
                      highlight={correct}
                      looks={here.map((g) => ({ id: g.player.id, name: g.player.id === meId ? "You" : g.player.name, look: g.player, mood: correct ? "laugh" : "sad" }))}
                    />
                  )
                }
              >
                {correct && <span className="sr-only">Right answer, {name} picked: </span>}
                {result.question.options[index]}
              </OptionRow>
            );
          })}
        </ul>
        {result.hidden ? (
          <p className="mt-d6 rounded-card border-hair border-line bg-surface px-4 py-4 text-14 font-bold text-muted">You reported this clip, so it&rsquo;s hidden from you.</p>
        ) : result.removed ? (
          <p className="mt-d6 rounded-card border-hair border-line bg-surface px-4 py-4 text-14 font-bold text-muted">Removed. That recording is gone for good.</p>
        ) : result.audio ? (
          <VoicePlayer
            className="mt-d6 text-left"
            src={result.audio.url}
            durationMs={result.audio.durationMs}
            label={result.question.options[answer] ?? ""}
            name={isSpotlight ? "your answer" : result.spotlight.name}
            onPlayingChange={onTalking}
            onStale={onStale}
            demoProgress={demoProgress}
          />
        ) : result.text ? (
          <p className="mt-d6 rounded-card bg-paper px-d18 py-4 text-16 font-bold text-onAccent [overflow-wrap:anywhere]">&ldquo;{result.text}&rdquo;</p>
        ) : null}
        <p className="mt-d14 flex flex-wrap justify-center gap-x-4 text-13 font-bold text-good">
          {right.length === 0 ? (
            <span className="text-muted">No points this time. {isSpotlight ? "You stay" : `${result.spotlight.name} stays`} a mystery.</span>
          ) : (
            right.map((g) => (
              <span key={g.player.id}>
                {g.player.id === meId ? "You" : g.player.name} +1 ({g.total} total)
              </span>
            ))
          )}
        </p>
        {/* With a new question waiting, the way to it stays in view; otherwise posting does. */}
        {onContinue && (
          <Dock tabs className="mt-d10">
            <Button data-main onClick={onContinue}>
              {continueLabel}
            </Button>
          </Dock>
        )}
        {(() => {
          const actions = (
            <>
              {error && <Notice>{error}</Notice>}
              <Button data-main={onContinue ? undefined : true} kind="good" onClick={onPost} busy={preparing || sending} busyLabel={sending ? "Posting…" : "Making your card…"} disabled={justPosted}>
                Post the reveal to your group
              </Button>
            </>
          );
          return onContinue ? <div className="mt-2 flex flex-col gap-2">{actions}</div> : <Dock tabs className="mt-1">{actions}</Dock>;
        })()}
        <p ref={postedLine} role="status" className="mt-1 text-13 font-bold text-muted">
          {result.postedBy && result.postedBy.id !== meId ? `${result.postedBy.name} posted it` : result.postedBy || justPosted ? "You posted it" : "Not posted yet. Be the one."}
        </p>
        <div className="mt-d18">
          <NextChip next={next} />
        </div>
        {banner && (
          <div className="mt-4 text-left">
            <BirthdayBanner {...banner} />
          </div>
        )}
        <div className="h-4 shrink-0" />
      </div>
    </GroupFrame>
  );
}

/** 17. The spotlight never answered. Teasing, never guilt. */
export function DaySkippedScreen({
  frame,
  spotlight,
  isSpotlight,
  departed,
  streak,
  next,
  banner,
  sending,
  onTease,
  onContinue,
  continueLabel,
}: {
  frame: Frame;
  spotlight: PlayerRef;
  isSpotlight: boolean;
  /** They are no longer in the group, which is why the turn was skipped. */
  departed?: boolean;
  streak: number;
  next: NextUp | null;
  banner?: Banner | null;
  /** Tapped, and not yet back from the share sheet and the server. */
  sending?: boolean;
  onTease: () => void;
  onContinue?: () => void;
  continueLabel?: string;
}) {
  const storyHref = `/groups/${frame.groupId}/story`;
  return (
    <GroupFrame frame={frame} tab="today">
      <div className="flex flex-1 flex-col px-6 pt-d64 text-center short:pt-6">
        <Stage look={spotlight} mood="sleep" size={160} top={122}>
          <span aria-hidden="true" className="absolute -top-3 left-[calc(50%+55px)] whitespace-nowrap font-display text-28 font-extrabold text-info">
            z z z
          </span>
        </Stage>
        <h1 className="mx-auto mt-d30 max-w-title text-34 short:mt-3 short:text-27">{departed ? `${spotlight.name} left the group` : isSpotlight ? "You never showed up" : `${spotlight.name} never showed up`}</h1>
        <p className="mx-auto mt-d22 max-w-copy text-15 font-semibold text-muted short:mt-d10">
          {departed
            ? "So that turn was skipped. Nobody scores for it."
            : streak > 0
              ? "No points for that one. Your streak survives because enough of you played."
              : "No points for that one, and the streak starts over. Fresh stage next round."}
        </p>
        <div className="mt-d52 short:mt-4">
          <NextChip next={next} />
        </div>
        {onContinue && (
          <Dock tabs className="mt-d44 short:mt-3">
            <Button data-main onClick={onContinue}>
              {continueLabel}
            </Button>
          </Dock>
        )}
        <div className={`flex flex-col gap-d11 pb-6 ${onContinue ? "mt-d11" : "mt-d44 short:mt-3"}`}>
          {!isSpotlight && !departed && (
            <Button kind="good" onClick={onTease} busy={sending} busyLabel="Posting…">
              Tease {spotlight.name}
            </Button>
          )}
          <ButtonLink href={storyHref} kind="secondary">
            Open your story
          </ButtonLink>
        </div>
        {banner && (
          <div className="pb-4 text-left">
            <BirthdayBanner {...banner} />
          </div>
        )}
      </div>
    </GroupFrame>
  );
}

/** Asked of the host once the group is real: nobody else can bring the host back. */
export function HostEmailSheet({ open, look, saveHref, onClose }: { open: boolean; look: Look; saveHref: string; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Keep your seat" hideTitle handle={false}>
      <div className="flex flex-col items-center text-center">
        <div className="mt-2">
          <Character colour={look.colour} accessory={look.accessory} mood="wink" size={88} />
        </div>
        <p aria-hidden="true" className="mt-3 font-display text-27 font-extrabold">
          Keep your seat
        </p>
        <p className="mx-auto mt-3 max-w-lead text-15 font-semibold text-muted">
          Your crew is in. You&rsquo;re the host, so nobody can bring you back if this phone forgets you. An email can.
        </p>
      </div>
      <ButtonLink href={saveHref} className="mt-6">
        Add my email
      </ButtonLink>
      <TextButton tone="muted" className="mt-3 w-full text-16" onClick={onClose}>
        Not now
      </TextButton>
    </BottomSheet>
  );
}
