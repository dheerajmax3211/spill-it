import type { ReactNode } from "react";
import type { Look, Mood } from "@/contract/api";
import { Button, ButtonLink, TextLink } from "./button";
import { Screen } from "./screen";
import { Stage } from "./stage";

const HOUSE: Look = { colour: "accent", accessory: "tuft" };

/** A full screen with one friend in the beam: loading, offline, errors and dead ends. */
export function StateScreen({
  mood,
  look = HOUSE,
  title,
  children,
  actions,
  header,
  footer,
  live,
}: {
  mood: Mood;
  look?: Look;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  live?: "status" | "alert";
}) {
  return (
    <Screen footer={footer}>
      {header}
      <div className="flex flex-1 flex-col justify-center px-6 py-6 text-center" role={live}>
        <Stage look={look} mood={mood} size={130} top={170} />
        <h1 className="mt-9 text-30">{title}</h1>
        {children && <div className="mx-auto mt-3 max-w-[310px] text-15 font-semibold text-muted">{children}</div>}
      </div>
      {actions && <div className="flex flex-col gap-[11px] px-6 pb-7">{actions}</div>}
    </Screen>
  );
}

export function LoadingScreen({ header, footer }: { header?: ReactNode; footer?: ReactNode }) {
  return <StateScreen mood="think" title="Warming up the lights…" header={header} footer={footer} live="status" />;
}

export function OfflineScreen({ onRetry, header, footer }: { onRetry: () => void; header?: ReactNode; footer?: ReactNode }) {
  return (
    <StateScreen mood="sleep" title="You're offline" header={header} footer={footer} live="alert" actions={<Button onClick={onRetry}>Try again</Button>}>
      <p>We can&rsquo;t reach the show from here. Check your connection.</p>
    </StateScreen>
  );
}

export function ErrorScreen({ message, onRetry, header, footer }: { message: string; onRetry: () => void; header?: ReactNode; footer?: ReactNode }) {
  return (
    <StateScreen mood="sad" title="That fell flat" header={header} footer={footer} live="alert" actions={<Button onClick={onRetry}>Try again</Button>}>
      <p>{message}</p>
    </StateScreen>
  );
}

export function NotFoundScreen({ title = "Nobody's on this stage", message = "That page doesn't exist." }: { title?: string; message?: string }) {
  return (
    <StateScreen mood="shock" title={title} actions={<ButtonLink href="/">Back to the start</ButtonLink>}>
      <p>{message}</p>
    </StateScreen>
  );
}

export function SignedOutScreen() {
  return (
    <StateScreen
      mood="think"
      title="We don't know you here"
      actions={
        <>
          <ButtonLink href="/me/account">Sign in with your email</ButtonLink>
          <TextLink href="/">Start over</TextLink>
        </>
      }
    >
      <p>This browser has no seat. Sign in with the email you saved, or ask your host for your seat link.</p>
    </StateScreen>
  );
}

/** A short problem shown beside the thing that failed. */
export function Notice({ tone = "error", children }: { tone?: "error" | "good" | "muted"; children: ReactNode }) {
  const colour = tone === "error" ? "text-record" : tone === "good" ? "text-good" : "text-muted";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`text-center text-14 font-bold ${colour}`}>
      {children}
    </p>
  );
}
