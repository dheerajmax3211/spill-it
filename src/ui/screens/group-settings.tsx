import type { FormEvent } from "react";
import { LIMITS, type GroupSummary, type Member, type Mood } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { BackBar } from "@/ui/components/bars";
import { Button, ButtonLink, TextButton } from "@/ui/components/button";
import { Dock } from "@/ui/components/dock";
import { Field } from "@/ui/components/field";
import { Screen } from "@/ui/components/screen";
import { BottomSheet } from "@/ui/components/sheet";
import { Notice } from "@/ui/components/states";
import { revealTime } from "@/ui/format";
import { useShowProblem } from "@/ui/components/use-show-problem";

const HOURS = Array.from({ length: LIMITS.revealHourMax - LIMITS.revealHourMin + 1 }, (_, i) => LIMITS.revealHourMin + i);

/** 24. Host controls. */
export function GroupSettingsScreen({
  backHref,
  name,
  revealHour,
  members,
  busy,
  nameError,
  error,
  seatBusyId,
  onName,
  onHour,
  onSeatLink,
  onRemove,
  onNewLink,
  onSave,
}: {
  backHref: string;
  name: string;
  revealHour: number;
  /** Everyone except the host. */
  members: Member[];
  busy?: boolean;
  nameError?: string | null;
  error?: string | null;
  seatBusyId?: string | null;
  onName: (name: string) => void;
  onHour: (hour: number) => void;
  onSeatLink: (member: Member) => void;
  onRemove: (member: Member) => void;
  onNewLink: () => void;
  onSave: () => void;
}) {
  // Save stays in reach at the bottom, so a problem with the name may be far above it.
  const { ref: formRef, tried } = useShowProblem(`${nameError ?? ""}|${error ?? ""}`);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    tried();
    onSave();
  };
  return (
    <Screen>
      <BackBar href={backHref} title="Group settings" />
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-1 flex-col px-6 pt-3">
        <h1 className="sr-only">Group settings</h1>
        <Field label="Group name" value={name} maxLength={LIMITS.groupNameMax} onChange={(e) => onName(e.target.value)} error={nameError} />
        <fieldset className="mt-5">
          <legend className="mb-1.5 text-13 font-bold text-muted">Reveal time</legend>
          <div className="grid grid-cols-6 gap-1.5 max-[359px]:grid-cols-3">
            {HOURS.map((hour) => (
              <label key={hour} className="relative flex h-11 cursor-pointer">
                <input type="radio" name="reveal" checked={revealHour === hour} onChange={() => onHour(hour)} className="peer absolute inset-0 cursor-pointer appearance-none rounded-[14px]" />
                <span className="pointer-events-none relative flex flex-1 items-center justify-center whitespace-nowrap rounded-[14px] border-[1.5px] border-line bg-surface text-13 font-bold peer-checked:border-accent peer-checked:bg-accent peer-checked:text-onAccent">
                  {revealTime(hour)}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-13 font-semibold text-muted">A new time starts from the next round.</p>
        </fieldset>
        <h2 className="mb-1.5 mt-5 font-body text-13 font-bold text-muted">Members</h2>
        {members.length === 0 && <p className="text-14 font-semibold text-muted">Just you so far.</p>}
        <ul className="flex flex-col gap-2.5">
          {members.map((member) => (
            <li key={member.id} className="flex min-h-16 flex-wrap items-center gap-x-3 rounded-[20px] border-[1.5px] border-line bg-surface py-1.5 pl-3 pr-1.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-raised">
                <Character colour={member.colour} accessory={member.accessory} size={37} />
              </span>
              <span className="max-w-[calc(100%-56px)] flex-1 text-16 font-bold [overflow-wrap:break-word]">{member.name}</span>
              <span className="ml-auto flex items-center gap-3">
              <button type="button" onClick={() => onSeatLink(member)} disabled={seatBusyId === member.id} aria-label={`Seat link for ${member.name}`} className="hit flex min-h-[30px] min-w-[86px] shrink-0 items-center justify-center rounded-full bg-raised px-3 text-13 font-bold">
                {seatBusyId === member.id ? "Making…" : "Seat link"}
              </button>
              <button type="button" onClick={() => onRemove(member)} aria-label={`Remove ${member.name}`} className="min-h-11 shrink-0 px-2 text-13 font-bold text-record">
                Remove
              </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-[34px]">
          <Button kind="secondary" onClick={onNewLink}>
            Make a new group link
          </Button>
        </div>
        <p className="mt-2 text-center text-13 font-semibold text-muted">The old link stops working.</p>
        {/* Always in reach, however long the member list is. */}
        <Dock className="mt-auto pb-[18px] pt-10 short:pb-2">
          {error && <Notice>{error}</Notice>}
          <Button data-main type="submit" busy={busy} busyLabel="Saving…">
            Save
          </Button>
        </Dock>
      </form>
    </Screen>
  );
}

/** The host sends this to one member to move their seat to a new browser. */
export function SeatLinkSheet({ open, member, copied, onShare, onCopy, onClose }: { open: boolean; member: Member | null; copied?: boolean; onShare: () => void; onCopy: () => void; onClose: () => void }) {
  if (!member) return null;
  return (
    <BottomSheet open={open} onClose={onClose} title={`${member.name}’s seat link`}>
      <p className="text-14 font-semibold text-muted">It works once, for 24 hours. Send it only to {member.name}: whoever opens it takes the seat.</p>
      <div className="mt-5 flex flex-col gap-[11px]">
        <Button kind="good" onClick={onShare}>
          Send to {member.name}
        </Button>
        <Button kind="secondary" onClick={onCopy}>
          {copied ? "Copied" : "Copy seat link"}
        </Button>
        <TextButton tone="muted" onClick={onClose}>
          Done
        </TextButton>
      </div>
    </BottomSheet>
  );
}

/** After the link changes: the group needs the new one, or nobody can get back in from the chat. */
export function NewLinkSheet({ open, removed, copied, onShare, onCopy, onClose }: { open: boolean; removed?: string | null; copied?: boolean; onShare: () => void; onCopy: () => void; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} title={removed ? `${removed} is out` : "New link ready"}>
      <p className="text-14 font-semibold text-muted">The old link stopped working. Send your group the new one and pin it.</p>
      <div className="mt-5 flex flex-col gap-[11px]">
        <Button kind="good" onClick={onShare}>
          Share the new link
        </Button>
        <Button kind="secondary" onClick={onCopy}>
          {copied ? "Link copied" : "Copy new link"}
        </Button>
        <TextButton tone="muted" onClick={onClose}>
          Done
        </TextButton>
      </div>
    </BottomSheet>
  );
}

const summaryLine = (group: GroupSummary) => {
  const streak = `${group.streak}-day streak.`;
  if (group.youAreUp) return `${streak} You’re up.`;
  if (group.spotlight) return `${streak} ${group.spotlight.name}’s on the spot.`;
  return group.memberCount < LIMITS.minMembers ? `Waiting for ${LIMITS.minMembers - group.memberCount} more.` : streak;
};

/** 25. Your groups. */
export function GroupSwitcherSheet({
  open,
  groups,
  currentId,
  loading,
  error,
  onPick,
  onClose,
}: {
  open: boolean;
  groups: GroupSummary[];
  currentId: string;
  loading?: boolean;
  error?: string | null;
  onPick: (group: GroupSummary) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Your groups">
      {loading && (
        <p role="status" className="py-4 text-center text-14 font-bold text-muted">
          Rounding them up…
        </p>
      )}
      {error && <Notice>{error}</Notice>}
      <ul className="flex flex-col gap-2.5">
        {groups.map((group) => {
          const mood: Mood = group.youAreUp ? "shock" : group.spotlight ? "smug" : "sleep";
          const look = group.spotlight ?? { colour: "accent" as const, accessory: "tuft" as const };
          const current = group.id === currentId;
          return (
            <li key={group.id}>
              <button
                type="button"
                onClick={() => onPick(group)}
                aria-current={current || undefined}
                className={`flex min-h-[72px] w-full items-center gap-3 rounded-[20px] border-[1.5px] bg-raised px-3 py-2 text-left ${current ? "border-accent" : "border-transparent"}`}
              >
                <Character colour={look.colour} accessory={look.accessory} mood={mood} size={52} alive={false} />
                <span className="min-w-0">
                  <span className="block text-17 font-bold [overflow-wrap:anywhere]">{group.name}</span>
                  <span className="block text-13 font-semibold text-muted">{summaryLine(group)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <ButtonLink href="/new" className="mt-8">
        Start a new group
      </ButtonLink>
      <TextButton tone="muted" className="mb-4 mt-5 w-full text-16" onClick={onClose}>
        Cancel
      </TextButton>
    </BottomSheet>
  );
}
