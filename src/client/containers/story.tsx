"use client";

import { useState } from "react";
import type { Ok, Recordings, Story, StoryItem, TodayView } from "@/contract/api";
import { api, ApiError, toApiError } from "@/client/api";
import { useResource } from "@/client/use-resource";
import { TabBar } from "@/ui/components/bars";
import { ConfirmSheet } from "@/ui/components/confirm-sheet";
import type { Frame } from "@/ui/components/group-frame";
import { dayIn, pastDay, sinceMonth } from "@/ui/format";
import { ClipMenuSheet, clipActions, StoryScreen, type ClipAction } from "@/ui/screens/story";
import { Gate } from "./gate";
import { NOT_YOUR_GROUP, useGroupFrame, useToday } from "./group";

export function GroupStory({ groupId }: { groupId: string }) {
  const today = useToday(groupId);
  return (
    <Gate resource={today} footer={<TabBar groupId={groupId} active="story" />} notFound={NOT_YOUR_GROUP}>
      {(view) => <Loaded view={view} />}
    </Gate>
  );
}

function Loaded({ view }: { view: TodayView }) {
  const { frame, switcher } = useGroupFrame(view);
  const groupId = view.group.id;
  const first = useResource(`story:${groupId}`, () => api<Story>(`/api/groups/${groupId}/story`));
  return (
    <>
      <Gate resource={first} footer={<TabBar groupId={groupId} active="story" />}>
        {(story) => <Entries view={view} frame={frame} story={story} reload={first.reload} />}
      </Gate>
      {switcher}
    </>
  );
}

/** The storage object behind a signed URL, without the expiring signature. */
const objectOf = (url: string) => new URL(url, location.origin).pathname;

const actionsFor = (item: StoryItem, isHost: boolean) =>
  clipActions({
    mine: item.mine,
    isHost,
    // Your own: only a recording can be deleted. As host: anything still standing, reported ones too.
    hasClip: item.mine ? item.audio !== null : item.outcome === "revealed" && !item.removed && (item.audio !== null || item.text !== null || item.hidden || item.reported),
    reportable: !item.hidden && !item.removed && (item.audio !== null || item.text !== null),
  });

function Entries({ view, frame, story, reload }: { view: TodayView; frame: Frame; story: Story; reload: () => Promise<void> }) {
  const groupId = view.group.id;
  const [older, setOlder] = useState<{ items: StoryItem[]; cursor: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [talking, setTalking] = useState<string | null>(null);
  const [menu, setMenu] = useState<StoryItem | null>(null);
  const [confirm, setConfirm] = useState<{ item: StoryItem; action: "delete" | "remove" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = dayIn(view.group.timezone);
  const seen = new Set(story.items.map((i) => i.roundId));
  const items = [...story.items, ...(older?.items.filter((i) => !seen.has(i.roundId)) ?? [])];
  const cursor = older ? older.cursor : story.nextCursor;

  async function more() {
    if (!cursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api<Story>(`/api/groups/${groupId}/story?cursor=${encodeURIComponent(cursor)}`);
      setOlder({ items: [...(older?.items ?? []), ...page.items], cursor: page.nextCursor });
    } catch (cause) {
      setMoreError(toApiError(cause).message);
    }
    setLoadingMore(false);
  }

  /** Links to audio last ten minutes, and a change may touch any page, so start again. */
  async function refresh() {
    setOlder(null);
    await reload();
  }

  async function run(item: StoryItem, action: ClipAction["id"]) {
    setBusy(true);
    setError(null);
    try {
      if (action === "report") await api<Ok>(`/api/rounds/${item.roundId}/report`, { method: "POST" });
      else if (action === "remove") await api<Ok>(`/api/rounds/${item.roundId}/clip`, { method: "DELETE" });
      else {
        // The story does not name the recording, so find it among this player's own.
        const mine = await api<Recordings>("/api/me/recordings");
        const match = item.audio && mine.items.find((r) => objectOf(r.audio.url) === objectOf(item.audio!.url));
        if (!match) throw new ApiError("NOT_FOUND", "That recording is already gone.");
        await api<Ok>(`/api/media/${match.mediaId}`, { method: "DELETE" });
      }
      setMenu(null);
      setConfirm(null);
      await refresh();
    } catch (cause) {
      setError(toApiError(cause).message);
    }
    setBusy(false);
  }

  const when = (item: StoryItem) => pastDay(item.day, today);
  const heading = (item: StoryItem) => {
    const day = when(item);
    return `${item.spotlight.name}, ${day === "Yesterday" || day === "Today" ? day.toLowerCase() : day}`;
  };

  return (
    <>
      <StoryScreen
        frame={frame}
        entries={items.map((item) => ({ item, when: when(item), hasMenu: actionsFor(item, story.isHost).length > 0 }))}
        totalClips={story.totalClips}
        since={story.since ? sinceMonth(story.since) : null}
        talkingId={talking}
        hasMore={cursor !== null}
        loadingMore={loadingMore}
        moreError={moreError}
        onTalking={(roundId, playing) => setTalking((now) => (playing ? roundId : now === roundId ? null : now))}
        onMore={() => void more()}
        onMenu={(item) => {
          setError(null);
          setMenu(item);
        }}
        onStale={() => void refresh()}
      />
      {menu && (
        <ClipMenuSheet
          open={!confirm}
          look={menu.spotlight}
          heading={heading(menu)}
          question={menu.question.them}
          actions={actionsFor(menu, story.isHost)}
          error={confirm ? null : error}
          busy={busy}
          onAction={(action) => (action === "report" ? void run(menu, action) : setConfirm({ item: menu, action }))}
          onClose={() => {
            if (!confirm) setMenu(null);
          }}
        />
      )}
      {confirm && (
        <ConfirmSheet
          open
          look={confirm.item.spotlight}
          title={confirm.action === "delete" ? "Delete this recording?" : "Remove for everyone?"}
          body={
            confirm.action === "delete"
              ? "It disappears from the story for everyone. This can't be undone."
              : `${confirm.item.spotlight.name}'s answer is taken out of the story for the whole group. This can't be undone.`
          }
          confirmLabel={confirm.action === "delete" ? "Delete it" : "Remove it"}
          keepLabel="Keep it"
          busy={busy}
          error={error}
          onConfirm={() => void run(confirm.item, confirm.action)}
          onClose={() => {
            setConfirm(null);
            setMenu(null);
          }}
        />
      )}
    </>
  );
}
