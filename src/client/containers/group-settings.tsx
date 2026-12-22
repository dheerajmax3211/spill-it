"use client";

import { useState } from "react";
import type { Member, NewLinkResult, Ok, PatchGroupBody, SeatLinkResult, TodayView } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { copyText, shareText } from "@/client/share";
import { ConfirmSheet } from "@/ui/components/confirm-sheet";
import { NotFoundScreen } from "@/ui/components/states";
import { seatMessage } from "@/ui/copy";
import { GroupSettingsScreen, SeatLinkSheet } from "@/ui/screens/group-settings";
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
  const { group, members, me } = view;
  const [name, setName] = useState(group.name);
  const [hour, setHour] = useState(group.revealHour);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seatBusy, setSeatBusy] = useState<string | null>(null);
  const [seat, setSeat] = useState<{ member: Member; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const body: PatchGroupBody = { name: name.trim(), revealHour: hour };
      await api<Ok>(`/api/groups/${group.id}`, { method: "PATCH", body });
      await reload();
      setSaved(true);
    } catch (cause) {
      setError(toApiError(cause).message);
    }
    setBusy(false);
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
      if (what.kind === "remove") await api<Ok>(`/api/groups/${group.id}/members/${what.member.id}`, { method: "DELETE" });
      else await api<NewLinkResult>(`/api/groups/${group.id}/new-link`, { method: "POST" });
      await reload();
      setAsk(null);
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
        backHref={`/groups/${group.id}`}
        name={name}
        revealHour={hour}
        members={members.filter((m) => !m.isHost)}
        busy={busy}
        saved={saved}
        nameError={name.trim() ? null : "Your group needs a name."}
        error={error}
        seatBusyId={seatBusy}
        onName={(next) => {
          setName(next);
          setSaved(false);
        }}
        onHour={(next) => {
          setHour(next);
          setSaved(false);
        }}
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
      {ask && (
        <ConfirmSheet
          open
          look={ask.kind === "remove" ? ask.member : me}
          title={ask.kind === "remove" ? `Remove ${ask.member.name}?` : "Make a new group link?"}
          body={
            ask.kind === "remove"
              ? "They lose their seat in this group. Their past answers stay in the story."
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
