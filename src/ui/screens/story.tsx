import type { Look, Mood, StoryItem } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { Button, TextButton } from "@/ui/components/button";
import { GroupFrame, type Frame } from "@/ui/components/group-frame";
import { DotsIcon } from "@/ui/components/icons";
import { BottomSheet } from "@/ui/components/sheet";
import { Stage } from "@/ui/components/stage";
import { Notice } from "@/ui/components/states";
import { VoicePlayer } from "@/ui/components/voice";

const MOODS: Mood[] = ["laugh", "smug", "shock"];

export interface StoryEntry {
  item: StoryItem;
  /** "Yesterday", "Sunday", "12 March" */
  when: string;
  /** Which of report, delete and remove this viewer may use. */
  hasMenu: boolean;
}

function Body({ item, talking, onTalking, onStale, demoProgress }: { item: StoryItem; talking: boolean; onTalking: (playing: boolean) => void; onStale?: () => void; demoProgress?: number }) {
  const quiet = "rounded-card border-[1.5px] border-line bg-surface px-4 py-4 text-14 font-bold text-muted";
  const picked = item.answer === null ? "" : (item.question.options[item.answer] ?? "");
  if (item.outcome === "skipped") return <p className={quiet}>{item.spotlight.name} never showed up.</p>;
  if (item.hidden) return <p className={quiet}>You reported this clip, so it&rsquo;s hidden from you.</p>;
  if (item.removed)
    return (
      <p className={quiet}>
        Removed{picked && <span className="block text-13 font-semibold">They picked: {picked}</span>}
      </p>
    );
  if (item.audio)
    return (
      <VoicePlayer
        src={item.audio.url}
        durationMs={item.audio.durationMs}
        label={picked}
        name={`${item.spotlight.name}’s answer`}
        onPlayingChange={onTalking}
        onStale={onStale}
        demoProgress={talking ? undefined : demoProgress}
      />
    );
  return (
    <div className="rounded-card bg-paper px-4 py-3 text-onAccent">
      {item.text && <p className="text-15 font-bold">&ldquo;{item.text}&rdquo;</p>}
      {picked && <p className="text-12 font-bold">{picked}</p>}
    </div>
  );
}

/** 18. Every past answer, newest first. */
export function StoryScreen({
  frame,
  entries,
  totalClips,
  since,
  talkingId,
  hasMore,
  loadingMore,
  moreError,
  demoProgress,
  onTalking,
  onMore,
  onMenu,
  onStale,
}: {
  frame: Frame;
  entries: StoryEntry[];
  totalClips: number;
  /** "August" */
  since: string | null;
  talkingId?: string | null;
  hasMore: boolean;
  loadingMore?: boolean;
  moreError?: string | null;
  demoProgress?: number;
  onTalking: (roundId: string, playing: boolean) => void;
  onMore: () => void;
  onMenu: (item: StoryItem) => void;
  onStale?: () => void;
}) {
  return (
    <GroupFrame frame={frame} tab="story">
      <div className="flex flex-1 flex-col px-6 pt-[18px]">
        <h1 className="text-28">The group&rsquo;s story</h1>
        <p className="mt-3.5 text-14 font-bold text-muted">
          {entries.length === 0 ? "Nothing here yet" : `${totalClips} voice ${totalClips === 1 ? "note" : "notes"}${since ? ` since ${since}` : ""}`}
        </p>
        {entries.length === 0 ? (
          <div className="flex flex-1 flex-col justify-center py-8 text-center">
            <Stage look={{ colour: "info", accessory: "curls" }} mood="sleep" size={130} top={230} />
            <p className="mx-auto mt-9 max-w-[300px] text-15 font-semibold text-muted">Answers land here after each reveal. The first one is still warming up.</p>
          </div>
        ) : (
          <ol className="relative mt-[18px]">
            <li aria-hidden="true" className="absolute bottom-0 left-[20.5px] top-1.5 w-[3px] rounded-full bg-line" />
            {entries.map(({ item, when, hasMenu }, i) => {
              const talking = talkingId === item.roundId;
              return (
                <li key={item.roundId} className="relative flex gap-3 pb-[60px]">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-raised">
                    <Character
                      colour={item.spotlight.colour}
                      accessory={item.spotlight.accessory}
                      mood={item.outcome === "skipped" ? "sleep" : MOODS[i % 3]}
                      size={37}
                      talking={talking}
                      alive={talking}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2 pt-0.5">
                      <div className="min-w-0">
                        <p className="text-13 font-bold text-accent">
                          {item.spotlight.name}, {when}
                          {item.reported && <span className="ml-2 rounded-full bg-record px-2 py-0.5 text-12 text-onAccent">Reported</span>}
                        </p>
                        <h2 className="mt-0.5 text-17">{item.question.them}</h2>
                      </div>
                      {hasMenu && (
                        <button
                          type="button"
                          onClick={() => onMenu(item)}
                          aria-label={`Options for ${item.spotlight.name}’s answer, ${when}`}
                          aria-haspopup="dialog"
                          className="hit flex h-[22px] w-8 shrink-0 items-center justify-center rounded-full bg-surface text-muted"
                        >
                          <DotsIcon />
                        </button>
                      )}
                    </div>
                    <div className="mt-[19px]">
                      <Body item={item} talking={talking} onTalking={(playing) => onTalking(item.roundId, playing)} onStale={onStale} demoProgress={demoProgress} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {(hasMore || moreError) && (
          <div className="flex flex-col gap-2 pb-6">
            {moreError && <Notice>{moreError}</Notice>}
            <Button kind="secondary" onClick={onMore} busy={loadingMore} busyLabel="Digging…">
              Show older days
            </Button>
          </div>
        )}
      </div>
    </GroupFrame>
  );
}

export interface ClipAction {
  id: "report" | "delete" | "delete-typed" | "remove";
  title: string;
  detail: string;
}

export function clipActions({ mine, isHost, hasClip, reportable, typed }: { mine: boolean; isHost: boolean; hasClip: boolean; reportable: boolean; typed?: boolean }): ClipAction[] {
  const actions: ClipAction[] = [];
  if (!mine && reportable) actions.push({ id: "report", title: "Report this clip", detail: "Hidden for you at once" });
  if (mine && hasClip)
    actions.push(typed ? { id: "delete-typed", title: "Delete my answer", detail: "It disappears from the story" } : { id: "delete", title: "Delete my recording", detail: "It disappears from the story" });
  if (isHost && !mine && hasClip) actions.push({ id: "remove", title: "Remove for everyone", detail: "Because you’re the host" });
  return actions;
}

/** 19. Report or delete. What you see depends on who you are. */
export function ClipMenuSheet({
  open,
  look,
  heading,
  question,
  actions,
  error,
  busy,
  onAction,
  onClose,
}: {
  open: boolean;
  look: Look;
  /** "Priya, yesterday" */
  heading: string;
  question: string;
  actions: ClipAction[];
  error?: string | null;
  busy?: boolean;
  onAction: (action: ClipAction["id"]) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title={heading} hideTitle>
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-raised">
          <Character colour={look.colour} accessory={look.accessory} mood="laugh" size={37} />
        </span>
        <p className="min-w-0">
          <span aria-hidden="true" className="block text-17 font-bold">
            {heading}
          </span>
          <span className="block text-13 font-semibold text-muted">{question}</span>
        </p>
      </div>
      <ul className="mt-5 flex flex-col gap-2.5">
        {actions.map((action) => (
          <li key={action.id}>
            <button type="button" disabled={busy} onClick={() => onAction(action.id)} className="min-h-[60px] w-full rounded-button bg-raised px-5 py-2 text-left">
              <span className={`block text-16 font-bold ${action.id === "report" ? "text-text" : "text-record"}`}>{action.title}</span>
              <span className="block text-12 font-semibold text-muted">{action.detail}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <div className="mt-3">
          <Notice>{error}</Notice>
        </div>
      )}
      <TextButton tone="muted" className="mt-4 w-full text-16" onClick={onClose}>
        Cancel
      </TextButton>
    </BottomSheet>
  );
}
