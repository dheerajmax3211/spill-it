"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { GroupList, GroupSummary, Look, Me, MeResult, Ok, PatchMeBody, Recording, Recordings } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { store } from "@/client/store";
import { forgetSession, googleOffered, sendEmailCode, startGoogle, verifyEmailCode, type CodeKind } from "@/client/supabase";
import { useResource, type Resource } from "@/client/use-resource";
import { ConfirmSheet } from "@/ui/components/confirm-sheet";
import { LoadingScreen, SignedOutScreen } from "@/ui/components/states";
import { birthdayDate } from "@/ui/format";
import { RecordingsScreen, SaveAccountScreen, type AccountStep } from "@/ui/screens/account";
import { BirthdayScreen } from "@/ui/screens/birthday";
import { CharacterScreen, SettingsScreen } from "@/ui/screens/settings";
import { couldNotTell, Gate } from "./gate";

const useMe = () => useResource("me", () => api<MeResult>("/api/me"));

/** For the pages that only make sense with a seat. */
function Player({ me, children }: { me: Resource<MeResult>; children: (player: Me) => ReactNode }) {
  return <Gate resource={me}>{({ player }) => (player ? children(player) : <SignedOutScreen />)}</Gate>;
}

const patchMe = (body: PatchMeBody) => api<MeResult>("/api/me", { method: "PATCH", body });

export function Settings({ groupId }: { groupId: string | null }) {
  const me = useMe();
  const groups = useResource("groups", () => api<GroupList>("/api/groups"));
  return (
    <Player me={me}>
      {(player) => (
        <Gate resource={groups}>
          {(list) => (
            <SettingsFor
              player={player}
              group={list.groups.find((g) => g.id === (groupId ?? store.get("group"))) ?? list.groups[0] ?? null}
            />
          )}
        </Gate>
      )}
    </Player>
  );
}

function SettingsFor({ player, group }: { player: Me; group: GroupSummary | null }) {
  const [ask, setAsk] = useState<"leave" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(what: "leave" | "delete") {
    setBusy(true);
    setError(null);
    try {
      if (what === "leave") {
        await api<Ok>(`/api/groups/${group!.id}/leave`, { method: "POST" });
      } else {
        await api<Ok>("/api/me", { method: "DELETE", body: { confirm: "DELETE" } });
        await forgetSession().catch(() => undefined);
        store.remove("visitor");
      }
      store.remove("group");
      // A full load, so nothing from the old seat stays in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load on purpose
      location.assign("/");
    } catch (cause) {
      setError(toApiError(cause).message);
      setBusy(false);
    }
  }

  const open = (what: "leave" | "delete") => {
    setError(null);
    setAsk(what);
  };

  return (
    <>
      <SettingsScreen
        data={{
          name: player.name,
          look: player,
          birthday: player.birthDay && player.birthMonth ? birthdayDate(player.birthDay, player.birthMonth) : null,
          email: player.email,
          recordingCount: player.recordingCount,
          group: group && { id: group.id, name: group.name, isHost: group.isHost },
        }}
        backHref={group ? `/groups/${group.id}` : "/"}
        onLeave={() => open("leave")}
        onDelete={() => open("delete")}
      />
      {ask === "leave" && group && (
        <ConfirmSheet
          open
          look={player}
          title={`Leave ${group.name}?`}
          body="Your past answers stay in the group’s story. You can delete your own from there first."
          confirmLabel="Leave"
          keepLabel="Stay"
          busy={busy}
          error={error}
          onConfirm={() => void run("leave")}
          onClose={() => setAsk(null)}
        />
      )}
      {ask === "delete" && (
        <ConfirmSheet
          open
          look={player}
          title="Delete your account?"
          body="Your name, birthday and recordings are removed. This can’t be undone."
          confirmLabel="Delete"
          keepLabel="Keep my account"
          typeWord="DELETE"
          busy={busy}
          error={error}
          onConfirm={() => void run("delete")}
          onClose={() => setAsk(null)}
        />
      )}
    </>
  );
}

export function EditCharacter({ from }: { from: string }) {
  const me = useMe();
  return <Player me={me}>{(player) => <CharacterFor player={player} from={from} />}</Player>;
}

function CharacterFor({ player, from }: { player: Me; from: string }) {
  const router = useRouter();
  const [look, setLook] = useState<Look>({ colour: player.colour, accessory: player.accessory });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await patchMe({ colour: look.colour, accessory: look.accessory });
      router.push(from);
    } catch (cause) {
      setError(toApiError(cause).message);
      setBusy(false);
    }
  }

  return (
    <CharacterScreen
      look={look}
      busy={busy}
      error={error}
      onBack={() => router.push(from)}
      onChange={setLook}
      onSave={() => void save()}
    />
  );
}

export function EditBirthday({ next }: { next: string }) {
  const me = useMe();
  return <Player me={me}>{(player) => <BirthdayFor player={player} next={next} />}</Player>;
}

function BirthdayFor({ player, next }: { player: Me; next: string }) {
  const router = useRouter();
  const has = player.birthDay !== null && player.birthMonth !== null;
  const [date, setDate] = useState({ day: player.birthDay ?? 1, month: player.birthMonth ?? 1 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(body: PatchMeBody) {
    setBusy(true);
    setError(null);
    try {
      await patchMe(body);
      router.push(next);
    } catch (cause) {
      setError(toApiError(cause).message);
      setBusy(false);
    }
  }

  return (
    <BirthdayScreen
      look={player}
      day={date.day}
      month={date.month}
      busy={busy}
      error={error}
      onBack={() => router.push(next)}
      onChange={(day, month) => {
        setDate({ day, month });
        setError(null);
      }}
      onSave={() => void save({ birthDay: date.day, birthMonth: date.month })}
      onSkip={() => router.push(next)}
      onRemove={has ? () => void save({ birthDay: null, birthMonth: null }) : undefined}
    />
  );
}

export function MyRecordings({ groupId }: { groupId: string | null }) {
  const list = useResource("recordings", () => api<Recordings>("/api/me/recordings"));
  const [ask, setAsk] = useState<Recording | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const me = useMe();

  async function remove(item: Recording) {
    setBusy(true);
    setError(null);
    try {
      await api<Ok>(`/api/media/${item.mediaId}`, { method: "DELETE" });
      await list.reload();
      setAsk(null);
    } catch (cause) {
      setError(toApiError(cause).message);
    }
    setBusy(false);
  }

  return (
    <Gate resource={list}>
      {({ items }) => (
        <>
          <RecordingsScreen
            items={items}
            backHref={groupId ? `/me?group=${groupId}` : "/me"}
            onDelete={(item) => {
              setError(null);
              setAsk(item);
            }}
            onStale={() => void list.reload()}
          />
          {ask && me.data?.player && (
            <ConfirmSheet
              open
              look={me.data.player}
              title="Delete this recording?"
              body="It disappears from the story for everyone. This can’t be undone."
              confirmLabel="Delete it"
              keepLabel="Keep it"
              busy={busy}
              error={error}
              onConfirm={() => void remove(ask)}
              onClose={() => setAsk(null)}
            />
          )}
        </>
      )}
    </Gate>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What /auth/callback says happened at Google. */
export type GoogleReturn = "done" | "none" | "taken" | "cancelled" | "failed";

function googleNote(returned: GoogleReturn | null, player: Me | null): string | null {
  if (returned === "none") return "No seat is saved under that Google account.";
  if (returned === "failed") return "Couldn’t sign in with Google. Try again, or use your email.";
  if (returned !== "taken") return null;
  const lost = player && !player.email ? " The seat here has no email, so you could lose it." : "";
  return `That Google account already has a seat. Continue with Google again to switch to it.${lost}`;
}

// The group this screen was opened from has to outlast the trip to Google.
const LEFT_FROM = "spotlight.account-group";

/** 26. Adds an email or Google to this seat, or signs back into a seat that has one. */
export function SaveAccount({ groupId: opened, returned = null }: { groupId: string | null; returned?: GoogleReturn | null }) {
  const me = useMe();
  const [google, setGoogle] = useState(false);
  const [noted, setNoted] = useState(true);
  useEffect(() => {
    let live = true;
    void googleOffered().then((offered) => live && setGoogle(offered));
    return () => {
      live = false;
    };
  }, []);
  const [step, setStep] = useState<AccountStep>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<CodeKind>("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (me.loading) return <LoadingScreen />;
  if (couldNotTell(me)) return <Gate resource={me}>{() => null}</Gate>;
  const player = me.data?.player ?? null;
  // Only reached in the browser: until then the screen is still loading.
  const groupId = opened ?? (returned ? sessionStorage.getItem(LEFT_FROM) : null);
  const note = noted ? googleNote(returned, player) : null;

  async function withGoogle() {
    setError(null);
    if (groupId) sessionStorage.setItem(LEFT_FROM, groupId);
    try {
      // Saving keeps the seat that is here. Switching away from it is only ever asked for (S6).
      await startGoogle(player && returned !== "taken" ? "save" : "sign-in");
    } catch (cause) {
      setNoted(false);
      setError(toApiError(cause).message);
    }
  }

  async function send() {
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) return setError("That doesn’t look like an email address.");
    setBusy(true);
    setError(null);
    setNoted(false);
    try {
      setKind(await sendEmailCode(address));
      setCode("");
      setStep("code");
    } catch (cause) {
      setError(toApiError(cause).message);
    }
    setBusy(false);
  }

  async function verify() {
    if (code.length !== 6) return setError("The code is 6 digits.");
    setBusy(true);
    setError(null);
    try {
      await verifyEmailCode(email.trim().toLowerCase(), code, kind);
      setStep("done");
      await me.reload();
    } catch (cause) {
      setError(toApiError(cause).message);
    }
    setBusy(false);
  }

  return (
    <SaveAccountScreen
      step={returned === "done" && step === "email" && player?.email ? "done" : step}
      look={player ?? { colour: "accent", accessory: "tuft" }}
      email={email}
      code={code}
      busy={busy}
      error={error ?? note}
      onGoogle={google ? () => void withGoogle() : undefined}
      backHref={player ? (groupId ? `/me?group=${groupId}` : "/me") : "/"}
      savedEmail={player ? player.email : null}
      doneHref={groupId ? `/groups/${groupId}` : "/"}
      onEmail={(next) => {
        setEmail(next);
        setError(null);
        setNoted(false);
      }}
      onCode={(next) => {
        setCode(next.replace(/\D/g, "").slice(0, 6));
        setError(null);
      }}
      onSend={() => void send()}
      onVerify={() => void verify()}
      onChangeEmail={() => {
        setStep("email");
        setError(null);
      }}
    />
  );
}
