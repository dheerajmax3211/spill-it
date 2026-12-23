import type { Look, PlayerRef } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { StepsBar, TopBar } from "@/ui/components/bars";
import { Button } from "@/ui/components/button";
import { Dock } from "@/ui/components/dock";
import { Screen } from "@/ui/components/screen";
import { Beam } from "@/ui/components/beam";
import { Notice } from "@/ui/components/states";

/** The share card: the host's face, the question and a dare. */
export function ShareCard({ look, question, groupName }: { look: Look; question: string; groupName: string }) {
  return (
    <div className="relative isolate mx-3 flex min-h-[398px] flex-col items-center overflow-hidden rounded-hero bg-linear-to-b from-art-cardTop to-art-cardBottom px-d20 pb-6 pt-d22 text-center text-onAccent">
      <div aria-hidden="true" className="absolute left-1/2 top-[242px] -z-10 h-px w-px">
        <Beam floor={378} half={120} topHalf={24} strength={0.66} />
      </div>
      <h2 className="text-25">{question}</h2>
      <div className="mt-auto flex size-[156px] shrink-0 items-center justify-center rounded-full bg-bg">
        <Character colour={look.colour} accessory={look.accessory} mood="smug" size={130} />
      </div>
      <p className="mt-4 flex min-h-11 w-full max-w-[266px] items-center justify-center rounded-full bg-onAccent px-4 text-16 font-bold text-accent">Guess, then hear me</p>
      <p className="mt-8 text-13 font-bold [overflow-wrap:anywhere]">{groupName} on Spill It</p>
    </div>
  );
}

/** 06. Share the link. */
export function InviteScreen({
  look,
  question,
  groupName,
  members,
  copied,
  onBack,
  onShare,
  onCopy,
  onContinue,
}: {
  look: Look;
  question: string;
  groupName: string;
  members: PlayerRef[];
  copied?: boolean;
  onBack: () => void;
  onShare: () => void;
  onCopy: () => void;
  onContinue: () => void;
}) {
  const missing = Math.max(0, 3 - members.length);
  return (
    <Screen>
      {/* The same beam behind the page, lighting the dark above the card. */}
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[378px] -z-10 h-px w-px">
        <Beam floor={378} half={120} topHalf={24} strength={0.66} />
      </div>
      <StepsBar step={3} onBack={onBack} />
      <div className="flex flex-1 flex-col px-6 pt-d20 text-center short:pt-1">
        <h1 className="text-30">Now make them sweat</h1>
        {/* The card keeps its drawing and just gets smaller on a short screen. */}
        <div className="mt-d28 short:mt-2 short:[zoom:0.76]">
          <ShareCard look={look} question={question} groupName={groupName} />
        </div>
        <Dock className="mt-d30 short:mt-1">
          <Button data-main kind="good" onClick={onShare}>
            Share to WhatsApp
          </Button>
          <Button kind="secondary" onClick={onCopy}>
            {copied ? "Link copied" : "Copy link"}
          </Button>
        </Dock>
        <ul aria-label="Seats" className="mt-3 flex justify-center gap-2">
          {Array.from({ length: Math.max(3, members.length) }, (_, i) => {
            const member = members[i];
            return (
              <li key={member?.id ?? i} className="flex size-10 items-center justify-center rounded-full bg-raised">
                {member ? <Character colour={member.colour} accessory={member.accessory} mood="laugh" size={34} label={member.name} /> : <span className="sr-only">Empty seat</span>}
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={onContinue} className="hit mt-3 self-center text-14 font-bold">
          {missing > 0 ? `${missing} more ${missing === 1 ? "friend" : "friends"} and the game starts` : "Everyone’s here. Go to today"}
        </button>
        <p className="mt-2 pb-d20 text-13 font-semibold text-muted">Pin the link in your group. Everyone plays from it.</p>
        {copied && <Notice tone="good">Paste it in your WhatsApp group.</Notice>}
      </div>
    </Screen>
  );
}

export interface Seat {
  player: PlayerRef;
  status: string;
}

/** 07. Fewer than three members: the show can't start yet. */
export function WaitingRoomScreen({
  groupName,
  streak,
  settingsHref,
  onSwitch,
  seats,
  teaserPending,
  onNudge,
  onRecord,
}: {
  groupName: string;
  streak: number;
  settingsHref: string;
  onSwitch: () => void;
  /** Members so far, in joining order. */
  seats: Seat[];
  /** The viewer is the host and has not made the first answer yet. */
  teaserPending?: boolean;
  onNudge: () => void;
  onRecord: () => void;
}) {
  const missing = Math.max(1, 3 - seats.length);
  const lit = seats[1]?.player ?? seats[0]?.player;
  const beside = seats.length > 1 ? seats[0]?.player : undefined;
  return (
    <Screen>
      <TopBar group={groupName} streak={streak} settingsHref={settingsHref} onSwitch={onSwitch} />
      <div className="flex flex-1 flex-col px-6 pt-d26 short:pt-3">
        <h1 className="max-w-headline text-32 short:text-27">{missing === 1 ? "1 more and the show starts" : `${missing} more and the show starts`}</h1>
        <div className="relative mt-d53 h-art shrink-0 short:mt-3 short:[zoom:0.75]">
          {lit && (
            <div className="absolute left-[calc(50%-125px)] top-0 size-[110px]">
              <Beam floor={206 + 104} half={110} />
              <Character colour={lit.colour} accessory={lit.accessory} mood="smile" size={110} />
            </div>
          )}
          {beside && <Character colour={beside.colour} accessory={beside.accessory} mood="wink" size={96} className="absolute left-[calc(50%+20px)] top-4" />}
        </div>
        <ul className="mt-d38 flex flex-col gap-3 short:mt-3 short:gap-2">
          {seats.map(({ player, status }) => (
            <li key={player.id} className="flex min-h-row items-center gap-d14 short:min-h-row-short rounded-row border-hair border-line bg-surface px-d14 py-2">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-raised">
                <Character colour={player.colour} accessory={player.accessory} size={37} />
              </span>
              <span className="min-w-0">
                <span className="block text-17 font-bold [overflow-wrap:anywhere]">{player.name}</span>
                <span className="mt-d2 block text-13 font-semibold text-muted">{status}</span>
              </span>
            </li>
          ))}
          {Array.from({ length: Math.max(0, 3 - seats.length) }, (_, i) => (
            <li key={i}>
              <button type="button" onClick={onNudge} className="flex min-h-row w-full items-center gap-d14 short:min-h-row-short rounded-row border-hair border-line px-d14 py-2 text-left">
                <span className="size-11 shrink-0 rounded-full bg-raised" />
                <span>
                  <span className="block text-17 font-bold text-muted">Invite a friend</span>
                  <span className="block text-13 font-semibold text-muted">Empty seat · tap to invite</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center text-14 font-bold text-muted short:mt-3">
          {teaserPending ? "Your first answer is missing. Friends who open the link have nothing to guess yet." : "The moment they join, the first round opens."}
        </p>
        <Dock className="mt-auto pt-6 short:pb-3 short:pt-2">
          {teaserPending && (
            <Button data-main onClick={onRecord}>
              Record your first answer
            </Button>
          )}
          <Button data-main={teaserPending ? undefined : true} kind="good" onClick={onNudge}>
            Nudge on WhatsApp
          </Button>
        </Dock>
      </div>
    </Screen>
  );
}

