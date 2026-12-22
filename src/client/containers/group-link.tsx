"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LIMITS, type JoinBody, type JoinResult, type LinkInfo, type Look, type Me, type MeResult, type TeaserReveal } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { track } from "@/client/events";
import { isInAppBrowser } from "@/client/in-app";
import { copyText } from "@/client/share";
import { store } from "@/client/store";
import { ensureSession } from "@/client/supabase";
import { useResource } from "@/client/use-resource";
import { useScrollTop } from "@/client/use-scroll-top";
import { ErrorScreen, LoadingScreen, OfflineScreen } from "@/ui/components/states";
import { BirthdayScreen } from "@/ui/screens/birthday";
import { checkJoin, LinkClosedScreen, LinkGuessScreen, LinkJoinScreen, type JoinErrors, type JoinValues } from "@/ui/screens/link";
import { CharacterScreen } from "@/ui/screens/settings";
import { couldNotTell, Gate } from "./gate";

const opened = new Set<string>();

interface Joined {
  groupId: string;
  look: Look;
}

/** /g/[token]: a member goes to today, a visitor guesses, hears and joins. */
export function GroupLink({ token }: { token: string }) {
  const router = useRouter();
  const info = useResource(`link:${token}`, () => api<LinkInfo>(`/api/g/${token}`));
  const me = useResource("me", () => api<MeResult>("/api/me"));
  /** Set once this screen has done the joining, so the birthday step is not skipped. */
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState<Joined | null>(null);

  useEffect(() => {
    if (opened.has(token)) return;
    opened.add(token);
    track("link_opened", { token });
  }, [token]);

  const memberOf = !joining && !joined && info.data?.viewer === "member" ? info.data.groupId : null;
  useEffect(() => {
    if (memberOf) router.replace(`/groups/${memberOf}`);
  }, [memberOf, router]);

  if (joined) return <Birthday joined={joined} />;
  if (info.error?.code === "NOT_FOUND") return <LinkClosedScreen reason="replaced" />;
  if (!info.data) {
    if (!info.error) return <LoadingScreen />;
    if (info.error.code === "OFFLINE") return <OfflineScreen onRetry={info.reload} />;
    return <ErrorScreen message={info.error.message} onRetry={info.reload} />;
  }
  if (memberOf || me.loading) return <LoadingScreen />;
  if (info.data.full && info.data.viewer !== "member") return <LinkClosedScreen reason="full" groupName={info.data.groupName} />;
  // The join form is filled in from their seat, if they have one; a failed call does not say they have none.
  if (couldNotTell(me)) return <Gate resource={me}>{() => null}</Gate>;
  return (
    <Visitor
      token={token}
      info={info.data}
      player={me.data?.player ?? null}
      reload={info.reload}
      onJoining={setJoining}
      onJoined={(next, needsBirthday) => {
        store.set("group", next.groupId);
        if (needsBirthday) setJoined(next);
        else router.replace(`/groups/${next.groupId}`);
      }}
    />
  );
}

type Reveal = TeaserReveal & { picked: number };

function Visitor({
  token,
  info,
  player,
  reload,
  onJoining,
  onJoined,
}: {
  token: string;
  info: LinkInfo;
  player: Me | null;
  reload: () => Promise<void>;
  onJoining: (joining: boolean) => void;
  onJoined: (joined: Joined, needsBirthday: boolean) => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<JoinValues>(() => ({
    name: player?.name ?? "",
    adult: false,
    look: player ? { colour: player.colour, accessory: player.accessory } : info.suggestedLook,
  }));
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const [guessError, setGuessError] = useState<string | null>(null);
  const [errors, setErrors] = useState<JoinErrors>({});
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState<Look | null>(null);
  const restored = useRef(false);
  const inApp = isInAppBrowser(navigator.userAgent);
  const roundId = info.teaser?.roundId;
  const saveKey = `guess.${token}`;

  const guess = useCallback(
    async (choice: number) => {
      setPicking(choice);
      setGuessError(null);
      try {
        const result = await api<TeaserReveal>(`/api/g/${token}/teaser-guess`, { method: "POST", body: { choice } });
        setReveal({ ...result, picked: choice });
        store.set(saveKey, JSON.stringify({ roundId, choice }));
        return result;
      } catch (cause) {
        const failure = toApiError(cause);
        setGuessError(failure.message);
        setPicking(null);
        if (failure.code === "NOT_FOUND") await reload();
        return null;
      }
    },
    [token, roundId, saveKey, reload],
  );

  // A visitor who reloads keeps the guess they already made.
  useEffect(() => {
    if (restored.current || !roundId) return;
    let saved: { roundId?: string; choice?: number } | null = null;
    try {
      saved = JSON.parse(store.get(saveKey) ?? "null");
    } catch {
      store.remove(saveKey);
    }
    if (saved?.roundId !== roundId || typeof saved?.choice !== "number") return;
    const choice = saved.choice;
    const timer = window.setTimeout(() => {
      restored.current = true;
      void guess(choice);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [roundId, saveKey, guess]);

  async function join() {
    const found = checkJoin(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    onJoining(true);
    const send = (receipt: string | undefined) => {
      const body: JoinBody = { name: values.name.trim(), ...values.look, adult: true, ...(receipt ? { receipt } : {}) };
      return api<JoinResult>(`/api/g/${token}/join`, { method: "POST", body });
    };
    try {
      await ensureSession();
      let result: JoinResult;
      try {
        result = await send(info.teaser ? reveal?.receipt : undefined);
      } catch (cause) {
        if (toApiError(cause).code !== "INVALID_RECEIPT") throw cause;
        // The receipt expired, or the first answer changed. Get a fresh one if we can.
        const again = reveal ? await guess(reveal.picked) : null;
        result = await send(again?.receipt);
      }
      store.remove(saveKey);
      const after = await api<MeResult>("/api/me").catch(() => null);
      onJoined({ groupId: result.groupId, look: values.look }, after?.player?.birthDay === null);
    } catch (cause) {
      const failure = toApiError(cause);
      if (failure.code === "ALREADY_MEMBER") return router.replace(`/groups/${info.groupId}`);
      onJoining(false);
      setBusy(false);
      setErrors({ form: failure.message });
      if (failure.code === "GROUP_FULL" || failure.code === "NOT_FOUND") await reload();
    }
  }

  const copyLink = () => void copyText(`${location.origin}/g/${token}`).then(setCopied);
  useScrollTop(editing ? "character" : info.teaser && !reveal ? "guess" : "join");

  if (editing) {
    return (
      <CharacterScreen
        look={editing}
        onBack={() => setEditing(null)}
        onChange={setEditing}
        onSave={() => {
          setValues({ ...values, look: editing });
          setEditing(null);
        }}
      />
    );
  }
  if (info.teaser && !reveal) {
    return (
      <LinkGuessScreen
        groupName={info.groupName}
        host={info.host}
        question={info.teaser.question}
        choice={picking}
        busy={picking !== null}
        error={guessError}
        inApp={inApp}
        copied={copied}
        roundsRunning={info.memberCount >= LIMITS.minMembers}
        onGuess={(choice) => void guess(choice)}
        onCopy={copyLink}
      />
    );
  }
  return (
    <LinkJoinScreen
      groupName={info.groupName}
      host={info.host}
      question={info.teaser?.question}
      reveal={info.teaser ? reveal : null}
      values={values}
      errors={errors}
      busy={busy}
      talking={talking}
      inApp={inApp}
      copied={copied}
      onTalking={setTalking}
      onChange={(next) => {
        setValues(next);
        setErrors({});
      }}
      onChangeLook={() => setEditing(values.look)}
      onJoin={() => void join()}
      onCopy={copyLink}
      onStale={() => {
        if (reveal) void guess(reveal.picked);
      }}
    />
  );
}

/** Asked right after joining, and easy to skip. */
function Birthday({ joined }: { joined: Joined }) {
  const router = useRouter();
  const [date, setDate] = useState({ day: 1, month: 1 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = () => router.replace(`/groups/${joined.groupId}`);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api<MeResult>("/api/me", { method: "PATCH", body: { birthDay: date.day, birthMonth: date.month } });
      done();
    } catch (cause) {
      setError(toApiError(cause).message);
      setBusy(false);
    }
  }

  return (
    <BirthdayScreen
      look={joined.look}
      day={date.day}
      month={date.month}
      busy={busy}
      error={error}
      onBack={done}
      onChange={(day, month) => {
        setDate({ day, month });
        setError(null);
      }}
      onSave={() => void save()}
      onSkip={done}
    />
  );
}
