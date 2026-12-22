import Link from "next/link";
import type { Look, Mood } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { BackBar } from "@/ui/components/bars";
import { Button, TextLink } from "@/ui/components/button";
import { CharacterPicker } from "@/ui/components/character-picker";
import { Dock } from "@/ui/components/dock";
import { ChevronRight } from "@/ui/components/icons";
import { Screen } from "@/ui/components/screen";
import { Stage } from "@/ui/components/stage";
import { Notice } from "@/ui/components/states";

function Row({ title, detail, href, onClick }: { title: string; detail: string; href?: string; onClick?: () => void }) {
  const inside = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-16 font-bold [overflow-wrap:anywhere]">{title}</span>
        <span className="mt-1 block text-13 font-semibold text-muted [overflow-wrap:anywhere]">{detail}</span>
      </span>
      <span className="text-muted">
        <ChevronRight />
      </span>
    </>
  );
  const box = "flex min-h-[66px] w-full items-center gap-3 rounded-[20px] border-[1.5px] border-line bg-surface px-5 py-2 text-left";
  return (
    <li>
      {href ? (
        <Link href={href} className={box}>
          {inside}
        </Link>
      ) : (
        <button type="button" onClick={onClick} aria-haspopup="dialog" className={box}>
          {inside}
        </button>
      )}
    </li>
  );
}

export interface SettingsData {
  name: string;
  look: Look;
  birthday: string | null;
  email: string | null;
  recordingCount: number;
  group: { id: string; name: string; isHost: boolean } | null;
}

/** 22. You. Only the host sees group settings. */
export function SettingsScreen({ data, backHref, onLeave, onDelete }: { data: SettingsData; backHref: string; onLeave: () => void; onDelete: () => void }) {
  const here = data.group ? `?group=${data.group.id}` : "";
  const me = `/me${here}`;
  return (
    <Screen>
      <BackBar href={backHref} title="Settings" />
      <div className="flex flex-1 flex-col px-6 text-center">
        <Stage look={data.look} mood="smile" size={96} top={56} half={105} />
        <h1 className="mt-1.5 text-26">{data.name}</h1>
        <ul className="mt-5 flex flex-col gap-2.5">
          <Row title="My character" detail="Colour and accessory" href={`/me/character?from=${encodeURIComponent(me)}`} />
          <Row title="Birthday" detail={data.birthday ?? "Not added"} href={`/me/birthday?next=${encodeURIComponent(me)}`} />
          <Row title="Save my account" detail={data.email ?? "Add an email so you keep your seat"} href={`/me/account${here}`} />
          <Row title="My recordings" detail={`${data.recordingCount} voice ${data.recordingCount === 1 ? "note" : "notes"}`} href={`/me/recordings${here}`} />
          {data.group?.isHost && <Row title="Group settings" detail="You’re the host" href={`/groups/${data.group.id}/settings`} />}
          {data.group && <Row title={`Leave ${data.group.name}`} detail="Your past answers stay" onClick={onLeave} />}
        </ul>
        <div className="mt-auto pt-[38px]">
          <Button kind="danger" onClick={onDelete}>
            Delete my account
          </Button>
        </div>
        <div className="flex justify-center gap-2 pb-6 pt-3">
          <TextLink href="/privacy" tone="muted" className="text-13">
            Privacy
          </TextLink>
          <TextLink href="/terms" tone="muted" className="text-13">
            Terms
          </TextLink>
        </div>
      </div>
    </Screen>
  );
}

const FACES: [Mood, string][] = [
  ["smug", "Being guessed"],
  ["shock", "Your turn"],
  ["sleep", "Snoozing"],
  ["laugh", "Right"],
];

/** 23. Pick your look. Returns to wherever it was opened from. */
export function CharacterScreen({ look, busy, error, onBack, onChange, onSave }: { look: Look; busy?: boolean; error?: string | null; onBack: () => void; onChange: (look: Look) => void; onSave: () => void }) {
  return (
    <Screen>
      <BackBar onBack={onBack} title="My character" />
      <div className="flex flex-1 flex-col px-6 pt-5">
        <h1 className="text-28">Pick your look</h1>
        <CharacterPicker className="mt-[21px]" value={look} onChange={onChange} />
        <p className="mt-6 text-center text-14 font-bold text-muted">Your face changes with the game</p>
        <ul className="mt-[15px] grid grid-cols-4">
          {FACES.map(([mood, label]) => (
            <li key={mood} className="flex flex-col items-center">
              <Character colour={look.colour} accessory={look.accessory} mood={mood} size={58} />
              <span className="mt-2 text-center text-12 font-bold">{label}</span>
            </li>
          ))}
        </ul>
        <Dock className="mt-auto pb-[49px] pt-6 short:pb-3 short:pt-3">
          {error && <Notice>{error}</Notice>}
          <Button data-main onClick={onSave} busy={busy} busyLabel="Saving…">
            Save
          </Button>
        </Dock>
      </div>
    </Screen>
  );
}
