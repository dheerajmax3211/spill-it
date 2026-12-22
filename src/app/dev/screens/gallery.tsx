"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { BackBar, TabBar } from "@/ui/components/bars";
import { ConfirmSheet } from "@/ui/components/confirm-sheet";
import type { Frame } from "@/ui/components/group-frame";
import { Screen } from "@/ui/components/screen";
import { ErrorScreen, LoadingScreen, NotFoundScreen, OfflineScreen, SignedOutScreen } from "@/ui/components/states";
import { RecordingsScreen, SaveAccountScreen, SeatScreen } from "@/ui/screens/account";
import { FirstAnswerScreen, MicBlockedScreen, PostQuestionScreen, RecordingScreen, ReviewScreen, SpotlightPickScreen, type PickProps } from "@/ui/screens/answer";
import { BirthdayScreen } from "@/ui/screens/birthday";
import { BirthdaysScreen, GiftRequestScreen } from "@/ui/screens/birthdays";
import { CreateGroupScreen } from "@/ui/screens/create-group";
import { GroupSettingsScreen, GroupSwitcherSheet, NewLinkSheet, SeatLinkSheet } from "@/ui/screens/group-settings";
import { InviteScreen, WaitingRoomScreen } from "@/ui/screens/invite";
import { LandingScreen } from "@/ui/screens/landing";
import { PrivacyScreen, TermsScreen } from "@/ui/screens/legal";
import { LinkClosedScreen, LinkGuessScreen, LinkJoinScreen } from "@/ui/screens/link";
import { CharacterScreen, SettingsScreen, type SettingsData } from "@/ui/screens/settings";
import { clipActions, ClipMenuSheet, StoryScreen } from "@/ui/screens/story";
import { DaySkippedScreen, RevealScreen, TodayGuessScreen, TodayWaitingScreen } from "@/ui/screens/today";
import type { SeatPreview } from "@/contract/api";
import { questionPost } from "@/ui/copy";
import type { ScreenId } from "./ids";
import { arjun, birthdays, clip, dheeraj, groups, longName, longQuestion, members, priya, recordings, reveal, riya, salary, salaryForVisitor, sam, story, storyStates, sunday } from "./sample";

const no = () => {};

const frame = (streak = 12): Frame => ({ groupId: "g1", groupName: "College idiots", streak, settingsHref: "/dev/screens/22-settings", onSwitch: no });

const pick: PickProps = { question: salary, choice: 1, typing: false, text: "", onPick: no, onMic: no, onType: no, onText: no, onSaveText: no };

/** The dimmed page behind a sheet, as drawn in the design. */
function Behind({ title }: { title: string }) {
  return (
    <Screen>
      <div className="px-6 pt-d76">
        <h1 className="text-28">{title}</h1>
        <div className="mt-d34 h-tall rounded-row border-hair border-line bg-surface" />
        <div className="mt-d18 h-tall rounded-row border-hair border-line bg-surface" />
      </div>
    </Screen>
  );
}

const withSheet = (title: string, sheet: ReactNode) => (
  <>
    <Behind title={title} />
    {sheet}
  </>
);

const invite = (copied?: boolean) => (
  <InviteScreen look={dheeraj} question={salary.them} groupName="College idiots" members={[dheeraj]} copied={copied} onBack={no} onShare={no} onCopy={no} onContinue={no} />
);

const waitingRoom = (count: 1 | 2, teaserPending?: boolean) => (
  <WaitingRoomScreen
    groupName="College idiots"
    streak={0}
    settingsHref="/dev/screens/22-settings"
    onSwitch={no}
    seats={[
      { player: dheeraj, status: teaserPending ? "Host, not answered yet" : "Host, answered" },
      { player: priya, status: "Joined" },
    ].slice(0, count)}
    teaserPending={teaserPending}
    onNudge={no}
    onRecord={no}
  />
);

const linkGuess = (inApp?: boolean, roundsRunning = true) => (
  <LinkGuessScreen groupName="College idiots" host={dheeraj} question={salaryForVisitor} inApp={inApp} roundsRunning={roundsRunning} onGuess={no} onCopy={no} />
);

const join = (kind: "right" | "wrong" | "typed" | "errors" | "none") => (
  <LinkJoinScreen
    groupName="College idiots"
    host={dheeraj}
    question={salaryForVisitor}
    reveal={
      kind === "none"
        ? null
        : {
            correct: kind !== "wrong",
            picked: kind === "wrong" ? 0 : 1,
            answer: 1,
            receipt: "r",
            text: kind === "typed" ? "Headphones. Again. I regret nothing and my drawer is full." : null,
            audio: kind === "typed" ? null : clip(18_000),
          }
    }
    values={{ name: kind === "errors" ? "" : "Priya", adult: kind !== "errors", look: priya }}
    errors={kind === "errors" ? { name: "Tell them who you are.", adult: "You need to be 18 or older to play." } : {}}
    demoProgress={0.35}
    onChange={no}
    onChangeLook={no}
    onJoin={no}
    onCopy={no}
  />
);

const spotlightPick = (extra: Partial<PickProps> & { canSwap?: boolean }) => (
  <SpotlightPickScreen {...pick} choice={null} {...extra} frame={frame()} look={dheeraj} canSwap={extra.canSwap ?? true} onSwap={no} />
);

const guess = ({ choice = 1, opensAt, banner }: { choice?: number | null; opensAt?: string; banner?: boolean }) => (
  <TodayGuessScreen
    frame={frame()}
    spotlight={priya}
    question={sunday}
    choice={choice}
    opensAt={opensAt}
    guessed={opensAt ? [] : [arjun, riya]}
    answered
    revealAt="9 pm"
    banner={banner ? { player: arjun, daysAway: 6, href: "/dev/screens/20-birthdays" } : null}
    onPick={no}
    onLock={no}
    onPoke={no}
  />
);

const waiting = (kind: "one" | "spotlight" | "several" | "mine") => (
  <TodayWaitingScreen
    frame={frame()}
    spotlight={priya}
    isSpotlight={kind === "mine"}
    spotlightAnswered={kind !== "spotlight"}
    people={[
      { player: dheeraj, done: true, isYou: true },
      { player: arjun, done: kind === "one" || kind === "spotlight", isYou: false },
      { player: riya, done: kind === "one", isYou: false },
      { player: sam, done: false, isYou: false },
    ]}
    revealAt="9 pm"
    banner={kind === "one" ? { player: arjun, daysAway: 6, href: "/dev/screens/20-birthdays" } : null}
    onPoke={no}
    onPost={kind === "mine" ? no : undefined}
  />
);

/** The reveal with the talking state the real container has, so the speaker’s mouth moves while audio plays. */
function TalkingReveal(props: ComponentProps<typeof RevealScreen>) {
  const [talking, setTalking] = useState(false);
  return <RevealScreen {...props} talking={talking} onTalking={setTalking} />;
}

const revealScreen = (kind: "base" | "live" | "nobody" | "all" | "typed" | "posted" | "removed" | "next-open" | "long") => {
  const guesses =
    kind === "nobody"
      ? reveal.guesses.map((g) => (g.correct ? { ...g, choice: 3, correct: false } : g))
      : kind === "all"
        ? reveal.guesses.map((g) => ({ ...g, choice: 1, correct: true }))
        : reveal.guesses;
  return (
    <TalkingReveal
      frame={frame(13)}
      result={{
        ...reveal,
        ...(kind === "long" ? { spotlight: longName, question: longQuestion } : {}),
        guesses,
        audio: kind === "typed" || kind === "removed" ? null : reveal.audio,
        text: kind === "typed" ? "Amma picks up on one ring. Every single time. I checked." : null,
        removed: kind === "removed",
        postedBy: kind === "posted" ? arjun : null,
      }}
      isSpotlight={false}
      meId={dheeraj.id}
      next={{ player: arjun, isYou: false, when: kind === "next-open" ? "Today" : "Tomorrow", opens: kind === "next-open" ? null : "8 am" }}
      // "live" is for trying the player and recording it: it starts from an unplayed waveform.
      demoProgress={kind === "live" ? undefined : 0.35}
      onContinue={kind === "next-open" ? no : undefined}
      continueLabel="See today’s"
      onPost={no}
    />
  );
};

const storyScreen = (kind: "base" | "empty" | "more") => (
  <StoryScreen
    frame={frame(13)}
    entries={kind === "empty" ? [] : kind === "more" ? storyStates : story}
    totalClips={142}
    since="August"
    hasMore={kind === "more"}
    demoProgress={0.35}
    onTalking={no}
    onMore={no}
    onMenu={no}
  />
);

const clipMenu = (who: { mine: boolean; isHost: boolean; typed?: boolean } | "all") =>
  withSheet(
    "The group’s story",
    <ClipMenuSheet
      open
      look={priya}
      heading="Priya, yesterday"
      question="A free Sunday with no plans"
      actions={
        // The design draws all three rows at once; a real viewer sees only theirs.
        who === "all"
          ? [...clipActions({ mine: false, isHost: false, hasClip: true, reportable: true }), ...clipActions({ mine: true, isHost: false, hasClip: true, reportable: false }), ...clipActions({ mine: false, isHost: true, hasClip: true, reportable: false })]
          : clipActions({ ...who, hasClip: true, reportable: true })
      }
      onAction={no}
      onClose={no}
    />,
  );

const birthdaysScreen = (kind: "base" | "off" | "none") => (
  <BirthdaysScreen
    frame={frame(13)}
    items={kind === "none" ? [] : kind === "off" ? birthdays.map((b) => ({ ...b, canGift: false })) : birthdays}
    mine={kind === "off" ? { day: 12, month: 3 } : null}
    reminderHref={() => "#"}
    onGift={no}
  />
);

const settingsData: SettingsData = {
  name: "Dheeraj",
  look: dheeraj,
  birthday: null,
  email: null,
  recordingCount: 23,
  group: { id: "g1", name: "College idiots", isHost: true },
};

const groupSettings = (seat?: boolean, extra?: "long" | "new-link") => (
  <>
    <GroupSettingsScreen
      backHref="/dev/screens/22-settings"
      name="College idiots"
      revealHour={21}
      members={extra === "long" ? [{ ...longName, isHost: false, joinedAt: "2026-08-01T00:00:00Z" }, ...members] : members}
      onName={no}
      onHour={no}
      onSeatLink={no}
      onRemove={no}
      onNewLink={no}
      onSave={no}
    />
    {seat && <SeatLinkSheet open member={members[0]!} onShare={no} onCopy={no} onClose={no} />}
    {extra === "new-link" && <NewLinkSheet open removed="Sam" onShare={no} onCopy={no} onClose={no} />}
  </>
);

const account = (step: "email" | "code" | "done", error?: string, google?: boolean) => (
  <SaveAccountScreen
    onGoogle={google ? no : undefined}
    step={step}
    look={dheeraj}
    email={step === "email" ? "" : "you@example.com"}
    code={error ? "123456" : ""}
    error={error}
    backHref="/dev/screens/22-settings"
    doneHref="/dev/screens/22-settings"
    onEmail={no}
    onCode={no}
    onSend={no}
    onVerify={no}
    onChangeEmail={no}
  />
);

const confirm = (title: string, body: string, confirmLabel: string, keepLabel: string, typeWord?: string) =>
  withSheet(
    "Settings",
    <ConfirmSheet
      open
      look={dheeraj}
      title={title}
      body={body}
      confirmLabel={confirmLabel}
      keepLabel={keepLabel}
      typeWord={typeWord}
      initialTyped={typeWord}
      onConfirm={no}
      onClose={no}
    />,
  );

const seatOf = (more: Partial<SeatPreview> = {}): SeatPreview => ({ name: "Priya", groupName: "College idiots", replaces: null, canClaim: true, ...more });

const groupChrome = { header: <BackBar href="/" />, footer: <TabBar groupId="g1" active="today" /> };

const SCREENS: Record<ScreenId, () => ReactNode> = {
  "01-landing": () => <LandingScreen />,
  // When the app cannot tell whether this browser has a seat.
  "01-landing--offline": () => <OfflineScreen onRetry={no} />,
  "01-landing--error": () => <ErrorScreen message="Something went wrong. Try again." onRetry={no} />,
  "02-create-group": () => <CreateGroupScreen values={{ name: "Dheeraj", groupName: "College idiots", look: dheeraj, adult: true }} errors={{}} onChange={no} onSubmit={no} />,
  // 02 again, from Back on 03: filled in from the group that now exists.
  "02-create-group--edit": () => <CreateGroupScreen values={{ name: "Priyanka", groupName: "College chaos", look: { colour: "good", accessory: "cap" }, adult: true }} errors={{}} onChange={no} onSubmit={no} />,
  "02-create-group--errors": () => (
    <CreateGroupScreen
      values={{ name: "", groupName: "", look: dheeraj, adult: false }}
      errors={{ name: "Tell your friends who you are.", groupName: "Your group needs a name.", adult: "You need to be 18 or older to play.", form: "Too many groups from here for now. Try again in a bit." }}
      onChange={no}
      onSubmit={no}
    />
  ),
  "02-create-group--adult": () => <CreateGroupScreen values={{ name: "Dheeraj", groupName: "College idiots", look: dheeraj, adult: false }} errors={{ adult: "You need to be 18 or older to play." }} onChange={no} onSubmit={no} />,
  "02-create-group--refused": () => <CreateGroupScreen values={{ name: "Dheeraj", groupName: "College idiots", look: dheeraj, adult: true }} errors={{ form: "Too many groups from here for now. Try again later." }} onChange={no} onSubmit={no} />,
  "03-first-answer": () => <FirstAnswerScreen {...pick} />,
  "03-first-answer--no-pick": () => <FirstAnswerScreen {...pick} choice={null} error="Pick one of the four first." />,
  "03-first-answer--typed-empty": () => <FirstAnswerScreen {...pick} typing error="Write a few words, or record them instead." />,
  "03-first-answer--typed": () => <FirstAnswerScreen {...pick} typing text="Gadgets. Always gadgets." />,
  "03-first-answer--error": () => <FirstAnswerScreen {...pick} choice={null} hint="Pick one first, then say why." />,
  "03-first-answer--link-copied": () => <FirstAnswerScreen {...pick} notice="Link copied. Paste it in your browser" />,
  "04-recording": () => <RecordingScreen look={dheeraj} elapsedMs={7_400} onStop={no} onBack={no} />,
  "05-review-recording": () => <ReviewScreen onBack={no} look={dheeraj} src="/dev/no-audio.m4a" durationMs={14_000} demoProgress={0.35} onUse={no} onAgain={no} />,
  "05-review-recording--upload-failed": () => (
    <ReviewScreen onBack={no} look={dheeraj} src="/dev/no-audio.m4a" durationMs={14_000} error="The upload didn't get through. Your recording is safe here." onUse={no} onAgain={no} />
  ),
  "06-invite": () => invite(),
  "06-invite--copied": () => invite(true),
  "07-waiting-room": () => waitingRoom(2),
  "07-waiting-room--one-member": () => waitingRoom(1),
  "07-waiting-room--teaser-missing": () => waitingRoom(1, true),
  "08-link-guess": () => linkGuess(),
  "08-link-guess--in-app": () => linkGuess(true),
  "08-link-guess--new-group": () => linkGuess(false, false),
  "08-link-replaced": () => <LinkClosedScreen reason="replaced" />,
  "08-link-group-full": () => <LinkClosedScreen reason="full" groupName="College idiots" />,
  "09-link-reveal-join": () => join("right"),
  "09-link-reveal-join--wrong": () => join("wrong"),
  "09-link-reveal-join--typed": () => join("typed"),
  "09-link-reveal-join--errors": () => join("errors"),
  "09-link-join--no-teaser": () => join("none"),
  "10-birthday": () => <BirthdayScreen look={priya} day={12} month={1} onChange={no} onSave={no} onSkip={no} />,
  "10-birthday--invalid": () => <BirthdayScreen look={priya} day={31} month={2} onChange={no} onSave={no} onSkip={no} />,
  "10-birthday--from-settings": () => <BirthdayScreen look={dheeraj} day={29} month={2} onBack={no} onChange={no} onSave={no} onRemove={no} />,
  "11-mic-blocked": () => <MicBlockedScreen look={sam} inApp hasDraft onCopy={no} onRetry={no} onType={no} onBack={no} />,
  "11-mic-blocked--denied": () => <MicBlockedScreen look={sam} inApp={false} hasDraft={false} onCopy={no} onRetry={no} onType={no} onBack={no} />,
  "12-today-spotlight": () => spotlightPick({}),
  "12-today-spotlight--no-pick": () => spotlightPick({ choice: null, error: "Pick one of the four first." }),
  "12-today-spotlight--swap-used": () => spotlightPick({ canSwap: false, choice: 2 }),
  "12-today-spotlight--typed": () => spotlightPick({ typing: true, choice: 1, text: "" }),
  "12-today-spotlight--typed-empty": () => spotlightPick({ typing: true, choice: 1, error: "Write a few words, or record them instead." }),
  "12-today-spotlight--typed-no-pick": () => spotlightPick({ typing: true, choice: null, text: "Because", error: "Pick one of the four first." }),
  "12-today-spotlight--link-copied": () => spotlightPick({ notice: "Link copied. Paste it in your browser" }),
  "13-post-question": () => (
    <PostQuestionScreen look={dheeraj} message={questionPost(salary.them, "…/g/8fK2qX")} revealAt="9 pm" onBack={no} onPost={no} onCopy={no} />
  ),
  "14-today-guess": () => guess({}),
  "14-today-guess--nothing-picked": () => guess({ choice: null }),
  "14-today-guess--not-open": () => guess({ choice: null, opensAt: "tomorrow at 8 am" }),
  "14-today-guess--banner": () => guess({ banner: true }),
  "14-today-guess--long": () => (
    <TodayGuessScreen frame={{ ...frame(), groupName: "Hostel block C, third floor" }} spotlight={longName} question={longQuestion} choice={1} guessed={[arjun, riya]} answered revealAt="9 pm" onPick={no} onLock={no} onPoke={no} />
  ),
  "15-today-waiting": () => waiting("one"),
  "15-today-waiting--on-spotlight": () => waiting("spotlight"),
  "15-today-waiting--several": () => waiting("several"),
  "15-today-waiting--as-spotlight": () => waiting("mine"),
  "16-today-reveal": () => revealScreen("base"),
  "16-today-reveal--live": () => revealScreen("live"),
  "16-today-reveal--nobody-right": () => revealScreen("nobody"),
  "16-today-reveal--everybody-right": () => revealScreen("all"),
  "16-today-reveal--typed": () => revealScreen("typed"),
  "16-today-reveal--posted": () => revealScreen("posted"),
  "16-today-reveal--removed": () => revealScreen("removed"),
  "16-today-reveal--next-open": () => revealScreen("next-open"),
  "16-today-reveal--long": () => revealScreen("long"),
  "17-day-skipped": () => (
    <DaySkippedScreen frame={frame(13)} spotlight={priya} isSpotlight={false} streak={13} next={{ player: arjun, isYou: false, when: "Tomorrow" }} onTease={no} />
  ),
  "17-day-skipped--left": () => (
    <DaySkippedScreen frame={frame(13)} spotlight={sam} isSpotlight={false} departed streak={13} next={{ player: arjun, isYou: false, when: "Tomorrow" }} onTease={no} />
  ),
  "18-story": () => storyScreen("base"),
  "18-story--empty": () => storyScreen("empty"),
  "18-story--more-and-states": () => storyScreen("more"),
  "19-clip-menu": () => clipMenu("all"),
  "19-clip-menu--member": () => clipMenu({ mine: false, isHost: false }),
  "19-clip-menu--own": () => clipMenu({ mine: true, isHost: false }),
  "19-clip-menu--own-typed": () => clipMenu({ mine: true, isHost: false, typed: true }),
  "20-birthdays": () => birthdaysScreen("base"),
  "20-birthdays--gift-off": () => birthdaysScreen("off"),
  "20-birthdays--none": () => birthdaysScreen("none"),
  "21-gift-request": () => <GiftRequestScreen friend={arjun} onBack={no} onMessage={no} />,
  "22-settings": () => <SettingsScreen data={settingsData} backHref="/dev/screens/14-today-guess" onLeave={no} onDelete={no} />,
  "22-settings--member": () => (
    <SettingsScreen
      data={{ ...settingsData, name: "Priya", look: priya, birthday: "12 January", email: "priya@example.com", recordingCount: 1, group: { id: "g1", name: "College idiots", isHost: false } }}
      backHref="/dev/screens/14-today-guess"
      onLeave={no}
      onDelete={no}
    />
  ),
  "23-edit-character": () => <CharacterScreen look={dheeraj} onBack={no} onChange={no} onSave={no} />,
  "24-group-settings": () => groupSettings(),
  "24-group-settings--seat-link": () => groupSettings(true),
  "24-group-settings--long": () => groupSettings(false, "long"),
  "24-group-settings--new-link": () => groupSettings(false, "new-link"),
  "25-group-switcher": () => withSheet("Priya’s on the spot", <GroupSwitcherSheet open groups={groups} currentId="g1" onPick={no} onClose={no} />),
  "26-save-account": () => account("email"),
  "26-save-account--code": () => account("code"),
  "26-save-account--google": () => account("email", undefined, true),
  "26-save-account--google-taken": () => account("email", "That Google account already has a seat. Continue with Google again to switch to it. The seat here has no email, so you could lose it.", true),
  "26-save-account--has-seat": () => account("email", "That email already has a seat. Send the code again to switch to it. The seat here has no email, so you could lose it."),
  "26-save-account--wrong-code": () => account("code", "That code is wrong or has expired. Send yourself a new one."),
  "26-save-account--done": () => account("done"),
  "26-save-account--offline": () => <OfflineScreen onRetry={no} />,
  "26-save-account--error": () => <ErrorScreen message="Something went wrong. Try again." onRetry={no} />,
  "27-my-recordings": () => <RecordingsScreen items={recordings} backHref="/dev/screens/22-settings" demoProgress={0.35} onDelete={no} />,
  "27-my-recordings--empty": () => <RecordingsScreen items={[]} backHref="/dev/screens/22-settings" onDelete={no} />,
  "28-confirm-sheet": () => confirm("Delete your account?", "Your name, birthday and recordings are removed. This can’t be undone.", "Delete", "Keep my account", "DELETE"),
  "28-confirm-sheet--leave": () => confirm("Leave College idiots?", "Your past answers stay in the group’s story. You can delete your own from there first.", "Leave group", "Stay"),
  "28-confirm-sheet--remove-member": () => confirm("Remove Sam?", "Sam loses their seat, and the group link changes, so you’ll send everyone the new one. Their past answers stay in the story.", "Remove Sam", "Keep Sam"),
  "28-confirm-sheet--new-link": () => confirm("Make a new link?", "The old link stops working. You'll need to share and pin the new one.", "Make new link", "Keep this one"),
  "28-confirm-sheet--delete-recording": () => confirm("Delete this recording?", "It disappears from the group’s story for everyone. This can’t be undone.", "Delete recording", "Keep it"),
  "seat--ready": () => <SeatScreen state="ready" seat={seatOf()} onClaim={no} />,
  "seat--replaces": () => <SeatScreen state="ready" seat={seatOf({ replaces: "Priya S" })} onClaim={no} />,
  "seat--refused": () => <SeatScreen state="ready" seat={seatOf({ canClaim: false })} onClaim={no} />,
  "seat--invalid": () => <SeatScreen state="invalid" onClaim={no} />,
  "state--loading": () => <LoadingScreen {...groupChrome} />,
  "state--offline": () => <OfflineScreen onRetry={no} {...groupChrome} />,
  "state--error": () => <ErrorScreen message="Something went wrong. Try again." onRetry={no} {...groupChrome} />,
  "state--not-found": () => <NotFoundScreen />,
  "state--signed-out": () => <SignedOutScreen />,
  privacy: () => <PrivacyScreen />,
  terms: () => <TermsScreen />,
};

export function GalleryScreen({ id }: { id: ScreenId }) {
  return <>{SCREENS[id]()}</>;
}
