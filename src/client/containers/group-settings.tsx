"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Member, NewLinkResult, Ok, PatchGroupBody, RemoveMemberResult, SeatLinkResult, TodayView } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { copyText, shareText } from "@/client/share";
import { ConfirmSheet } from "@/ui/components/confirm-sheet";
import { NotFoundScreen } from "@/ui/components/states";
import { groupLink, newLinkMessage, seatMessage } from "@/ui/copy";
import { GroupSettingsScreen, NewLinkSheet, SeatLinkSheet } from "@/ui/screens/group-settings";
import { Gate } from "./gate";
import { NOT_YOUR_GROUP, useToday } from "./group";

export function GroupSettings({ groupId }: { groupId: string }) {
  const today = useToday(groupId);
  return (
    <Gate resource={today} notFound={NOT_YOUR_GROUP}>
      {(view) =>
        view.group.isHost ? (
          <Controls view={view} reload={today.reload} />
        ) : (
          <NotFoundScreen title="Host only" message="Only the host can change group settings." />
        )
      }
    </Gate>
  );
}

type Ask = { kind: "remove"; member: Member } | { kind: "link" };

function Controls({ view, reload }: { view: TodayView; reload: () => Promise<void> }) {
  const router = useRouter();
  const { group, members, me } = view;
  const settings = `/me?group=${group.id}`;
  const [name, setName] = useState(group.name);
  const [hour, setHour] = useState(group.revealHour);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seatBusy, setSeatBusy] = useState<string | null>(null);
  const [seat, setSeat] = useState<{ member: Member; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  /** The link just made, waiting to be sent to the group. */
  const [fresh, setFresh] = useState<{ url: string; removed: string | null } | null>(null);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const body: PatchGroupBody = { name: name.trim(), revealHour: hour };
      await api<Ok>(`/api/groups/${group.id}`, { method: "PATCH", body });
      router.push(settings);
    } catch (cause) {
      setError(toApiError(cause).message);
      setBusy(false);
    }
  }

  async function seatLink(member: Member) {
    setSeatBusy(member.id);
    setError(null);
    try {
      const { url } = await api<SeatLinkResult>(`/api/groups/${group.id}/members/${member.id}/seat-link`, { method: "POST" });
      setCopied(false);
      setSeat({ member, url });
    } catch (cause) {
      setError(toApiError(cause).message);
    }
    setSeatBusy(null);
  }

  async function confirmed(what: Ask) {
    setAsking(true);
    setAskError(null);
    try {
      const { token } =
        what.kind === "remove"
          ? await api<RemoveMemberResult>(`/api/groups/${group.id}/members/${what.member.id}`, { method: "DELETE" })
          : await api<NewLinkResult>(`/api/groups/${group.id}/new-link`, { method: "POST" });
      await reload();
      setAsk(null);
      setCopied(false);
      setFresh({ url: groupLink(location.origin, token), removed: what.kind === "remove" ? what.member.name : null });
    } catch (cause) {
      setAskError(toApiError(cause).message);
    }
    setAsking(false);
  }

  const open = (next: Ask) => {
    setAskError(null);
    setAsk(next);
  };

  return (
    <>
      <GroupSettingsScreen
        backHref={settings}
        name={name}
        revealHour={hour}
        members={members.filter((m) => !m.isHost)}
        busy={busy}
        nameError={name.trim() ? null : "Your group needs a name."}
        error={error}
        seatBusyId={seatBusy}
        onName={setName}
        onHour={setHour}
        onSeatLink={(member) => void seatLink(member)}
        onRemove={(member) => open({ kind: "remove", member })}
        onNewLink={() => open({ kind: "link" })}
        onSave={() => void save()}
      />
      <SeatLinkSheet
        open={seat !== null}
        member={seat?.member ?? null}
        copied={copied}
        onShare={() => {
          if (seat) void shareText(seatMessage(seat.member.name, group.name, seat.url));
        }}
        onCopy={() => {
          if (seat) void copyText(seat.url).then(setCopied);
        }}
        onClose={() => setSeat(null)}
      />
      <NewLinkSheet
        open={fresh !== null}
        removed={fresh?.removed}
        copied={copied}
        onShare={() => {
          if (fresh) void shareText(newLinkMessage(group.name, fresh.url));
        }}
        onCopy={() => {
          if (fresh) void copyText(fresh.url).then(setCopied);
        }}
        onClose={() => setFresh(null)}
      />
      {ask && (
        <ConfirmSheet
          open
          look={ask.kind === "remove" ? ask.member : me}
          title={ask.kind === "remove" ? `Remove ${ask.member.name}?` : "Make a new group link?"}
          body={
            ask.kind === "remove"
              ? "They lose their seat, and the group link changes, so you’ll send everyone the new one. Their past answers stay in the story."
              : "The old link stops working at once. Send your group the new one."
          }
          confirmLabel={ask.kind === "remove" ? "Remove" : "Make a new link"}
          keepLabel={ask.kind === "remove" ? "Keep them" : "Keep the old link"}
          busy={asking}
          error={askError}
          onConfirm={() => void confirmed(ask)}
          onClose={() => setAsk(null)}
        />
      )}
    </>
  );
}
