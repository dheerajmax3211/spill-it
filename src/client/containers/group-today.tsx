"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { GuessAck, GuessBody, LinkInfo, MeResult, Ok, PostedBody, SwapResult, TodayView } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { track } from "@/client/events";
import { copyText, shareCard, shareText } from "@/client/share";
import { store } from "@/client/store";
import { useResource } from "@/client/use-resource";
import { useMoveOn } from "@/client/use-move-on";
import { useScrollTop } from "@/client/use-scroll-top";
import { TabBar } from "@/ui/components/bars";
import { ErrorScreen, LoadingScreen } from "@/ui/components/states";
import { groupLink, nudge, pokeGuesser, pokeSpotlight, questionPost, revealPost, skippedPost, teaserPost } from "@/ui/copy";
import { clockIn, dayIn, nextDay, opensPhrase } from "@/ui/format";
import { FirstAnswerScreen, PostQuestionScreen, SpotlightPickScreen } from "@/ui/screens/answer";
import { InviteScreen, WaitingRoomScreen, type Seat } from "@/ui/screens/invite";
import { DaySkippedScreen, HostEmailSheet, RevealScreen, TodayGuessScreen, TodayWaitingScreen, type Banner, type NextUp } from "@/ui/screens/today";
import { AnswerFlow } from "./answer-flow";
import { Gate } from "./gate";
import { NOT_YOUR_GROUP, useGroupFrame, useToday } from "./group";
import { EditNewGroup } from "./new-group";

export type Setup = "group" | "answer" | "invite" | null;

const REFRESH_MS = 20_000;

export function GroupToday({ groupId, setup }: { groupId: string; setup: Setup }) {
  const today = useToday(groupId);
  return (
    <Gate resource={today} footer={<TabBar groupId={groupId} active="today" />} notFound={NOT_YOUR_GROUP}>
      {(view) => <Today view={view} setup={setup} reload={today.reload} />}
    </Gate>
  );
}

/** While someone is waiting on friends, look again now and then. */
function Refresh({ reload, children }: { reload: () => Promise<void>; children: ReactNode }) {
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);
  return children;
}

function Today({ view, setup, reload }: { view: TodayView; setup: Setup; reload: () => Promise<void> }) {
  const router = useRouter();
  const { frame, switcher } = useGroupFrame(view);
  const { group, me, members, current, last } = view;
  const home = `/groups/${group.id}`;
  const [seen, setSeen] = useState(() => store.get(`seen.${group.id}`));
  /** The reveal this browser had already played when this visit began. */
  const [shownBefore] = useState(() => store.get(`animated.${group.id}`));
  /** The round whose question the spotlight is about to post. */
  const [postFor, setPostFor] = useState<string | null>(null);

  const today = dayIn(group.timezone);
  const nextIsMe = current?.spotlight.id === me.id;
  const canContinue = !current || current.isOpen || nextIsMe;
  // A reveal already watched must not stand in front of a new question (the morning after).
  const stale = !!current?.isOpen && last?.roundId === shownBefore;
  const showReveal = !!last && !stale && (last.roundId !== seen || !canContinue);
  const banner: Banner | null = view.birthdayBanner ? { ...view.birthdayBanner, href: `${home}/birthdays` } : null;
  const link = (day = current?.day ?? today) => groupLink(location.origin, group.token, day);
  const next: NextUp | null = current
    ? { player: current.spotlight, isYou: nextIsMe, when: nextDay(current.day, today), opens: current.isOpen ? null : clockIn(group.timezone, current.opensAt) }
    : null;

  // A browser that took over a seat after the guess gets no `myGuess` back, though the guess stands.
  const hasGuessed = !!current?.guessedPlayerIds.includes(me.id);
  useScrollTop(
    setup ??
      (showReveal
        ? "reveal"
        : !current
          ? "waiting-room"
          : nextIsMe
            ? postFor === current.roundId
              ? "post"
              : current.spotlightAnswered
                ? "waiting"
                : "turn"
            : !hasGuessed
              ? "guess"
              : "waiting"),
  );

  const withExtras = (screen: ReactNode, ask = true) => (
    <>
      {screen}
      {switcher}
      {ask && <HostPrompt view={view} />}
    </>
  );

  // Only the host, and only until the first answer is in; otherwise the address is just today.
  if (setup === "group" && view.teaserPending && group.isHost) {
    return (
      <EditNewGroup
        view={view}
        onSaved={async () => {
          await reload();
          router.replace(`${home}?setup=answer`);
        }}
      />
    );
  }

  if (setup === "answer" && view.teaserPending) {
    const teaser = view.teaserPending;
    return (
      <AnswerFlow
        key={teaser.question.id}
        roundId={teaser.roundId}
        question={teaser.question}
        look={me}
        copyLink={link(today)}
        onSaved={() => {
          void reload();
          router.replace(`${home}?setup=invite`);
        }}
        onStale={() => void reload()}
      >
        {(pick) => <FirstAnswerScreen {...pick} onBack={() => router.replace(group.isHost ? `${home}?setup=group` : home)} />}
      </AnswerFlow>
    );
  }

  if (setup === "invite") return <Invite view={view} link={link(today)} onDone={() => router.replace(home)} />;

  if (last && showReveal) {
    const onContinue = canContinue
      ? () => {
          store.set(`seen.${group.id}`, last.roundId);
          setSeen(last.roundId);
        }
      : undefined;
    return withExtras(
      <Reveal
        key={last.roundId}
        view={view}
        frame={frame}
        banner={banner}
        next={next}
        link={link()}
        onContinue={onContinue}
        continueLabel={nextIsMe ? "You’re up. Go" : current ? "See today’s" : "Carry on"}
        reload={reload}
      />,
    );
  }

  if (!current) {
    const host = members.find((m) => m.isHost);
    const seats: Seat[] = members.map((member) => ({
      player: member,
      status: member.id !== host?.id ? "Joined" : !group.isHost ? "Host" : view.teaserPending ? "Host, not answered yet" : "Host, answered",
    }));
    return withExtras(
      <Refresh reload={reload}>
        <WaitingRoomScreen
          groupName={group.name}
          streak={group.streak}
          settingsHref={frame.settingsHref}
          onSwitch={frame.onSwitch}
          seats={seats}
          teaserPending={Boolean(view.teaserPending)}
          onNudge={() => void shareText(nudge(group.name, Math.max(1, 3 - members.length), link(today)))}
          onRecord={() => router.replace(`${home}?setup=answer`)}
        />
      </Refresh>,
      false,
    );
  }

  const revealAt = clockIn(group.timezone, current.revealsAt);
  const { spotlight, question } = current;
  const expected = new Set([...current.waitingOnIds, ...current.guessedPlayerIds]);
  const people = members
    .filter((m) => m.id !== spotlight.id && expected.has(m.id))
    .map((m) => ({ player: m, done: current.guessedPlayerIds.includes(m.id), isYou: m.id === me.id }));

  const poke = () => {
    const names = people.filter((p) => !p.done && !p.isYou).map((p) => p.player.name);
    const text =
      !current.spotlightAnswered && !nextIsMe
        ? pokeSpotlight(spotlight.name, revealAt, link())
        : pokeGuesser(names.length ? names : ["Everyone"], spotlight.name, link());
    void shareText(text);
    track("poke_tapped", { groupId: group.id });
  };

  if (nextIsMe && postFor === current.roundId) {
    return withExtras(
      <PostQuestion key={current.roundId} view={view} revealAt={revealAt} link={link()} onBack={() => setPostFor(null)} />,
      false,
    );
  }

  if (nextIsMe && !current.spotlightAnswered) {
    return withExtras(
      <SpotlightTurn
        key={current.roundId}
        view={view}
        frame={frame}
        link={link()}
        reload={reload}
        onSaved={() => {
          setPostFor(current.roundId);
          void reload();
        }}
      />,
      false,
    );
  }

  if (!nextIsMe && !hasGuessed) {
    return withExtras(
      <Refresh reload={reload}>
        <Guess
          key={current.roundId}
          view={view}
          frame={frame}
          banner={banner}
          revealAt={revealAt}
          onPoke={poke}
          reload={reload}
        />
      </Refresh>,
    );
  }

  const myChoice = nextIsMe ? current.myAnswer?.choice : current.myGuess;
  return withExtras(
    <Refresh reload={reload}>
      <TodayWaitingScreen
        frame={frame}
        spotlight={spotlight}
        isSpotlight={nextIsMe}
        spotlightAnswered={current.spotlightAnswered}
        people={people}
        revealAt={revealAt}
        myPick={myChoice == null ? null : question.options[myChoice]}
        banner={banner}
        onPoke={poke}
        onPost={nextIsMe ? () => setPostFor(current.roundId) : undefined}
      />
    </Refresh>,
  );
}

/** Once a group has three people, ask the host (once) for a way back in. */
function HostPrompt({ view }: { view: TodayView }) {
  const { group, members, me } = view;
  const key = `hostmail.${group.id}`;
  const [dismissed, setDismissed] = useState(() => store.get(key) !== null);
  const wanted = group.isHost && members.length >= 3 && !dismissed;
  const account = useResource(wanted ? "me" : null, () => api<MeResult>("/api/me"));
  const open = wanted && !!account.data?.player && account.data.player.email === null;
  const dismiss = () => {
    store.set(key, "asked");
    setDismissed(true);
  };
  return <HostEmailSheet open={open} look={me} saveHref={`/me/account?group=${group.id}`} onClose={dismiss} />;
}

function SpotlightTurn({
  view,
  frame,
  link,
  reload,
  onSaved,
}: {
  view: TodayView;
  frame: Parameters<typeof SpotlightPickScreen>[0]["frame"];
  link: string;
  reload: () => Promise<void>;
  onSaved: () => void;
}) {
  const current = view.current!;
  const [swapping, setSwapping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function swap() {
    setSwapping(true);
    setProblem(null);
    try {
      await api<SwapResult>(`/api/rounds/${current.roundId}/swap`, { method: "POST" });
    } catch (cause) {
      setProblem(toApiError(cause).message);
    }
    await reload();
    setSwapping(false);
  }

  return (
    <AnswerFlow
      key={current.question.id}
      roundId={current.roundId}
      question={current.question}
      look={view.me}
      copyLink={link}
      onSaved={onSaved}
      onStale={(message) => {
        setProblem(message);
        void reload();
      }}
    >
      {(pick) => (
        <SpotlightPickScreen
          {...pick}
          error={pick.error ?? problem}
          frame={frame}
          look={view.me}
          canSwap={current.canSwap}
          swapping={swapping}
          onSwap={() => void swap()}
        />
      )}
    </AnswerFlow>
  );
}

function PostQuestion({ view, revealAt, link, onBack }: { view: TodayView; revealAt: string; link: string; onBack: () => void }) {
  const current = view.current!;
  const [copied, setCopied] = useState(false);
  useMoveOn(copied, onBack);
  const text = questionPost(current.question.them, link);
  const record = () => {
    const body: PostedBody = { kind: "question" };
    void api<Ok>(`/api/rounds/${current.roundId}/posted`, { method: "POST", body, keepalive: true }).catch(() => undefined);
  };
  return (
    <PostQuestionScreen
      look={view.me}
      message={questionPost(current.question.them, `${location.host}/g/${view.group.token}`)}
      revealAt={revealAt}
      copied={copied}
      onBack={onBack}
      onPost={() => {
        void shareText(text).then((outcome) => {
          if (outcome === "cancelled") return;
          record();
          onBack();
        });
      }}
      onCopy={() => void copyText(text).then(setCopied)}
    />
  );
}

function Guess({
  view,
  frame,
  banner,
  revealAt,
  onPoke,
  reload,
}: {
  view: TodayView;
  frame: Parameters<typeof TodayGuessScreen>[0]["frame"];
  banner: Banner | null;
  revealAt: string;
  onPoke: () => void;
  reload: () => Promise<void>;
}) {
  const current = view.current!;
  // A pick belongs to the question it was made on; the reason it was turned away outlives a swap.
  const [pick, setPick] = useState<{ questionId: string; choice: number } | null>(null);
  const choice = pick?.questionId === current.question.id ? pick.choice : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function lock() {
    if (choice === null) return;
    setBusy(true);
    setError(null);
    const body: GuessBody = { questionId: current.question.id, choice };
    try {
      await api<GuessAck>(`/api/rounds/${current.roundId}/guess`, { method: "POST", body });
      await reload();
    } catch (cause) {
      const failure = toApiError(cause);
      setError(failure.message);
      if (failure.code !== "OFFLINE") await reload();
    }
    setBusy(false);
  }

  return (
    <TodayGuessScreen
      frame={frame}
      spotlight={current.spotlight}
      question={current.question}
      choice={choice}
      opensAt={current.isOpen ? null : opensPhrase(view.group.timezone, current.opensAt)}
      guessed={view.members.filter((m) => current.guessedPlayerIds.includes(m.id))}
      answered={current.spotlightAnswered}
      revealAt={revealAt}
      busy={busy}
      error={error}
      banner={banner}
      onPick={(next) => setPick({ questionId: current.question.id, choice: next })}
      onLock={() => void lock()}
      onPoke={onPoke}
    />
  );
}

function Reveal({
  view,
  frame,
  banner,
  next,
  link,
  onContinue,
  continueLabel,
  reload,
}: {
  view: TodayView;
  frame: Parameters<typeof RevealScreen>[0]["frame"];
  banner: Banner | null;
  next: NextUp | null;
  link: string;
  onContinue?: () => void;
  continueLabel: string;
  reload: () => Promise<void>;
}) {
  const router = useRouter();
  const result = view.last!;
  const { group, me } = view;
  const revealed = result.outcome === "revealed";
  const [fresh] = useState(() => store.get(`animated.${group.id}`) !== result.roundId);
  const [talking, setTalking] = useState(false);
  /** From the tap until the server has answered, so that a second tap cannot open a second share. */
  const [sending, setSending] = useState(false);
  /** Sent from this screen: it says who posted for a moment, then the story (16 → 18). */
  const [posted, setPosted] = useState(false);
  useMoveOn(posted, () => router.push(`/groups/${group.id}/story`));
  /** Undefined while it downloads; null if it could not be made. */
  const [card, setCard] = useState<File | null | undefined>(undefined);

  useEffect(() => {
    store.set(`animated.${group.id}`, result.roundId);
  }, [group.id, result.roundId]);

  // Fetched as the screen loads: Safari only lets a tap share what is already here.
  useEffect(() => {
    if (!revealed) return;
    let live = true;
    void fetch(`/api/rounds/${result.roundId}/card.png`, { signal: AbortSignal.timeout?.(8_000) })
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (live) setCard(blob ? new File([blob], "spotlight.png", { type: "image/png" }) : null);
      })
      .catch(() => {
        if (live) setCard(null);
      });
    return () => {
      live = false;
    };
  }, [result.roundId, revealed]);

  async function post(text: string) {
    const outcome = revealed ? await shareCard(text, card ?? null) : await shareText(text);
    if (outcome === "cancelled") return false;
    const body: PostedBody = { kind: "reveal" };
    await api<Ok>(`/api/rounds/${result.roundId}/posted`, { method: "POST", body, keepalive: true }).catch(() => undefined);
    await reload();
    return true;
  }

  const nextPost = next ? { name: next.player.name, when: next.when } : null;

  if (!revealed) {
    return (
      <DaySkippedScreen
        frame={frame}
        spotlight={result.spotlight}
        isSpotlight={result.spotlight.id === me.id}
        departed={!view.members.some((m) => m.id === result.spotlight.id)}
        streak={group.streak}
        next={next}
        banner={banner}
        sending={sending}
        onTease={() => {
          setSending(true);
          void post(skippedPost(result.spotlight.name, nextPost, link)).then((sent) => {
            // Sent, the button stays busy until the story is here.
            if (sent) router.push(`/groups/${group.id}/story`);
            else setSending(false);
          });
        }}
        onContinue={onContinue}
        continueLabel={continueLabel}
      />
    );
  }
  return (
    <RevealScreen
      frame={frame}
      result={result}
      isSpotlight={result.spotlight.id === me.id}
      meId={me.id}
      next={next}
      talking={talking}
      animate={fresh}
      banner={banner}
      preparing={card === undefined}
      sending={sending}
      justPosted={posted}
      onTalking={setTalking}
      onStale={() => void reload()}
      onPost={() => {
        setSending(true);
        void post(
          revealPost({
            spotlight: result.spotlight.name,
            picked: result.question.options[result.answer ?? 0] ?? "",
            right: result.guesses.filter((g) => g.correct).map((g) => g.player.name),
            guesses: result.guesses.length,
            next: nextPost,
            link,
          }),
        )
          .then(setPosted)
          .finally(() => setSending(false));
      }}
      onContinue={onContinue}
      continueLabel={continueLabel}
    />
  );
}

/** 06, straight after the first answer. */
function Invite({ view, link, onDone }: { view: TodayView; link: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  useMoveOn(copied, onDone);
  const info = useResource(`link:${view.group.token}`, () => api<LinkInfo>(`/api/g/${view.group.token}`));
  if (info.loading) return <LoadingScreen />;
  const question = info.data?.teaser?.question ?? view.teaserPending?.question;
  if (!question) return <ErrorScreen message={info.error?.message ?? "Your first answer is gone. Carry on and invite your friends from today."} onRetry={onDone} />;
  return (
    <InviteScreen
      look={view.me}
      question={question.them}
      groupName={view.group.name}
      members={view.members}
      copied={copied}
      onBack={onDone}
      onShare={() =>
        void shareText(teaserPost(question.them, link)).then((outcome) => {
          if (outcome !== "cancelled") onDone();
        })
      }
      onCopy={() => void copyText(link).then(setCopied)}
      onContinue={onDone}
    />
  );
}
