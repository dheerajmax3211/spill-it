import Link from "next/link";
import type { BirthdayEntry } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { BackBar } from "@/ui/components/bars";
import { Button } from "@/ui/components/button";
import { Dock } from "@/ui/components/dock";
import { GroupFrame, type Frame } from "@/ui/components/group-frame";
import { Screen } from "@/ui/components/screen";
import { Stage } from "@/ui/components/stage";
import { Notice } from "@/ui/components/states";
import { birthdayDate, daysLeft } from "@/ui/format";

const MOODS = ["smile", "smug", "think"] as const;
const pill = "hit flex min-h-[30px] items-center justify-center whitespace-nowrap rounded-full px-4 text-13 font-bold";

/** 20. Friends' birthdays, soonest first. Your own surprise is never here. */
export function BirthdaysScreen({
  frame,
  items,
  mine,
  reminderHref,
  onReminded,
  onGift,
}: {
  frame: Frame;
  items: BirthdayEntry[];
  mine: { day: number; month: number } | null;
  reminderHref: (playerId: string) => string;
  onReminded?: (playerId: string) => void;
  onGift: (entry: BirthdayEntry) => void;
}) {
  const editHref = `/me/birthday?next=/groups/${frame.groupId}/birthdays`;
  return (
    <GroupFrame frame={frame} tab="birthdays">
      <div className="flex flex-1 flex-col px-6 pt-[18px]">
        <h1 className="text-28">Birthdays</h1>
        {items.length === 0 ? (
          <div className="py-10 text-center">
            <Stage look={{ colour: "pink", accessory: "bow" }} mood="think" size={120} top={140} />
            <p className="mx-auto mt-9 max-w-[300px] text-15 font-semibold text-muted">No friend has added a birthday yet. Add yours and dare them to follow.</p>
          </div>
        ) : (
          <ul className="mt-[22px] flex flex-col gap-2.5">
            {items.map((entry, i) => {
              const soon = entry.daysAway <= 14;
              return (
                <li key={entry.player.id} className={`flex min-h-[108px] gap-3 rounded-card border-[1.5px] bg-surface py-2 pl-3 pr-3.5 ${soon ? "border-accent" : "border-line"}`}>
                  <span className="flex w-16 shrink-0 items-center justify-center">
                    <Character colour={entry.player.colour} accessory={entry.player.accessory} mood={MOODS[i % 3]} size={64} alive={false} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="min-w-0 text-22">{entry.player.name}</h2>
                      <p className={`shrink-0 pt-2 text-14 font-bold ${soon ? "text-accent" : "text-muted"}`}>{daysLeft(entry.daysAway)}</p>
                    </div>
                    <p className="text-14 font-semibold text-muted">{birthdayDate(entry.day, entry.month)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={reminderHref(entry.player.id)} download onClick={() => onReminded?.(entry.player.id)} className={`${pill} min-w-[104px] bg-raised`} aria-label={`Remind me about ${entry.player.name}’s birthday`}>
                        Remind me
                      </a>
                      {entry.canGift && (
                        <button type="button" onClick={() => onGift(entry)} className={`${pill} min-w-[120px] bg-accent text-onAccent`}>
                          Make a gift
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-5 text-center text-13 font-semibold text-muted">Nothing planned for you is ever shown to you.</p>
        <Link href={editHref} className="mb-6 mt-5 flex min-h-[66px] shrink-0 items-center justify-between gap-3 rounded-[20px] border-[1.5px] border-line px-5 py-2">
          <span className="text-15 font-bold">{mine ? `Yours: ${birthdayDate(mine.day, mine.month)}` : "You haven’t added yours"}</span>
          <span className="text-15 font-bold text-accent">{mine ? "Change" : "Add"}</span>
        </Link>
      </div>
    </GroupFrame>
  );
}

const STEPS = ["You message us", "We collect your friends’ voice notes", "You get the gift to send"];

function GiftBox() {
  return (
    <svg viewBox="0 0 66 56" width={66} height={56} aria-hidden="true" className="absolute left-[calc(50%+72px)] top-[66px] short:top-[18px]">
      <rect x={4} y={10} width={58} height={46} rx={8} fill="var(--color-accent)" />
      <rect x={28} y={10} width={11} height={46} fill="var(--color-record)" />
      <rect x={0} y={0} width={66} height={14} rx={5} fill="var(--color-accent)" />
      <rect x={28} y={0} width={11} height={14} fill="var(--color-record)" />
    </svg>
  );
}

/** 21. Ask for a gift. Nothing is charged in the app. */
export function GiftRequestScreen({ friend, busy, error, onBack, onMessage }: { friend: BirthdayEntry["player"]; busy?: boolean; error?: string | null; onBack: () => void; onMessage: () => void }) {
  return (
    <Screen>
      <BackBar onBack={onBack} title="Birthdays" />
      <div className="flex flex-1 flex-col px-6 pt-[18px] text-center short:pt-1">
        <div className="relative h-[116px] shrink-0 short:h-[78px]">
          <Stage look={friend} mood="shock" size={116} top={74} half={150} className="left-[-35px]" />
          <GiftBox />
        </div>
        <h1 className="mx-auto mt-[18px] max-w-[260px] text-32 short:mt-2 short:text-27">Make {friend.name} something</h1>
        <p className="mx-auto mt-5 max-w-[318px] text-15 font-semibold text-muted short:mt-2">Friends&rsquo; voices, stitched into one gift. We put it together by hand.</p>
        <div className="mt-5.5 short:mt-3 rounded-[24px] border-[1.5px] border-line bg-surface px-4 pb-4 pt-2.5">
          <p className="font-display text-38 font-extrabold leading-tight text-accent">₹299</p>
          <p className="mt-2.5 text-13 font-semibold text-muted">Paid by UPI. Nothing is charged in this app.</p>
        </div>
        <ol className="mt-5.5 flex flex-col gap-4 text-left short:mt-3 short:gap-2">
          {STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-3.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised font-display text-15 font-extrabold text-accent">{i + 1}</span>
              <span className="text-15 font-semibold">{step}</span>
            </li>
          ))}
        </ol>
        <Dock className="mt-auto pt-8 short:pt-3">
          {error && <Notice>{error}</Notice>}
          <Button data-main kind="good" onClick={onMessage} busy={busy} busyLabel="Opening WhatsApp…">
            Message us on WhatsApp
          </Button>
        </Dock>
        <p className="mt-4 pb-[60px] text-13 font-bold text-muted short:mt-2 short:pb-3">{friend.name} never sees this.</p>
      </div>
    </Screen>
  );
}
