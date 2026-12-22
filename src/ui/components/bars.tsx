import Link from "next/link";
import { cx } from "./cx";
import { BackIcon, ChevronDown, Flame, GiftIcon, HomeIcon, SlidersIcon, StoryIcon } from "./icons";

const roundButton = "hit flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-text";

export function BackButton({ href, onClick, label = "Back" }: { href?: string; onClick?: () => void; label?: string }) {
  if (href)
    return (
      <Link href={href} aria-label={label} className={roundButton}>
        <BackIcon />
      </Link>
    );
  return (
    <button type="button" onClick={onClick} aria-label={label} className={roundButton}>
      <BackIcon />
    </button>
  );
}

export function BackBar({ href, onBack, title, right }: { href?: string; onBack?: () => void; title?: string; right?: string }) {
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-2.5 px-4 pt-4 short:min-h-12 short:pt-2">
      <BackButton href={href} onClick={onBack} />
      {title && <p className="min-w-0 flex-1 text-14 font-bold text-muted">{title}</p>}
      {right && <p className="ml-auto pr-2 text-14 font-bold tabular-nums text-accent">{right}</p>}
    </header>
  );
}

/** The three-step progress line used while starting a group. */
export function StepsBar({ step, href, onBack }: { step: 1 | 2 | 3; href?: string; onBack?: () => void }) {
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-4 px-4 pt-4 short:min-h-12 short:pt-2">
      <BackButton href={href} onClick={onBack} />
      <div role="img" aria-label={`Step ${step} of 3`} className="mr-2.5 flex flex-1 gap-2">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx("h-2 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-raised")} />
        ))}
      </div>
    </header>
  );
}

export function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <span className="font-display font-extrabold leading-none text-accent" style={{ fontSize: `${size / 16}rem` }}>
      spotlight
    </span>
  );
}

export function TopBar({ group, streak, settingsHref, onSwitch }: { group: string; streak: number; settingsHref: string; onSwitch: () => void }) {
  const pill = "flex min-h-10 items-center rounded-full border-[1.5px] border-line bg-surface";
  return (
    <header className="flex shrink-0 items-center gap-2 pl-5 pr-2 pt-[18px] short:pt-2">
      <button
        type="button"
        onClick={onSwitch}
        aria-haspopup="dialog"
        className={cx(pill, "hit w-[190px] min-w-0 shrink justify-between gap-1 py-1 pl-4 pr-1.5 text-left text-15 font-bold leading-tight")}
      >
        <span className="min-w-0 [overflow-wrap:anywhere]">{group}</span>
        <span className="text-muted">
          <ChevronDown />
        </span>
        <span className="sr-only">, switch group</span>
      </button>
      <p className={cx(pill, "ml-auto min-w-[66px] shrink-0 justify-center gap-1 px-2 text-15 font-bold")}>
        <Flame />
        <span>{streak}</span>
        <span className="sr-only">day streak</span>
      </p>
      <Link href={settingsHref} aria-label="Settings" className={roundButton}>
        <SlidersIcon />
      </Link>
    </header>
  );
}

export type Tab = "today" | "story" | "birthdays";

export function TabBar({ groupId, active }: { groupId: string; active: Tab }) {
  const tabs = [
    { id: "today", label: "Today", href: `/groups/${groupId}`, icon: <HomeIcon /> },
    { id: "story", label: "Story", href: `/groups/${groupId}/story`, icon: <StoryIcon /> },
    { id: "birthdays", label: "Birthdays", href: `/groups/${groupId}/birthdays`, icon: <GiftIcon /> },
  ] as const;
  return (
    <nav aria-label="Group" className="sticky bottom-0 z-20 grid min-h-[78px] shrink-0 grid-cols-3 border-t-[1.5px] border-line bg-surface pb-[env(safe-area-inset-bottom)] pt-1.5">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === active ? "page" : undefined}
          className={cx(
            "flex h-[60px] w-20 flex-col items-center justify-center gap-1.5 justify-self-center rounded-button text-12 font-bold",
            tab.id === active ? "bg-raised text-accent" : "text-muted",
          )}
        >
          {tab.icon}
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
