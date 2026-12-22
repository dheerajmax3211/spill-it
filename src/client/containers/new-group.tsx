"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CreateGroupBody, CreateGroupResult, Me, MeResult, Ok, PatchGroupBody, PatchMeBody, TodayView } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { store } from "@/client/store";
import { ensureSession } from "@/client/supabase";
import { useResource } from "@/client/use-resource";
import { LoadingScreen } from "@/ui/components/states";
import { checkCreateGroup, CreateGroupScreen, type CreateGroupErrors, type CreateGroupValues } from "@/ui/screens/create-group";
import { couldNotTell, Gate } from "./gate";

export function NewGroup() {
  // Someone who already plays keeps their name and face unless they change them here.
  const me = useResource("me", () => api<MeResult>("/api/me"));
  if (me.loading) return <LoadingScreen />;
  if (couldNotTell(me)) return <Gate resource={me}>{() => null}</Gate>;
  return <CreateForm player={me.data?.player ?? null} />;
}

function CreateForm({ player }: { player: Me | null }) {
  const router = useRouter();
  return (
    <GroupForm
      initial={{
        name: player?.name ?? "",
        groupName: "",
        look: { colour: player?.colour ?? "accent", accessory: player?.accessory ?? "tuft" },
        adult: false,
      }}
      onSend={async (values) => {
        await ensureSession();
        const body: CreateGroupBody = {
          name: values.name.trim(),
          groupName: values.groupName.trim(),
          ...values.look,
          adult: true,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
        };
        const made = await api<CreateGroupResult>("/api/groups", { method: "POST", body });
        store.set("group", made.groupId);
        // Replaced, so the phone's back button does not return to an empty form that would make a second group.
        router.replace(`/groups/${made.groupId}?setup=answer`);
        // There is a seat now, so the front page cached from before (the signed-out one) is out of date.
        router.refresh();
      }}
    />
  );
}

/** 02 again, from Back on 03: the group exists now, so Continue saves changes to it. */
export function EditNewGroup({ view, onSaved }: { view: TodayView; onSaved: () => Promise<void> }) {
  const { group, me } = view;
  return (
    <GroupForm
      initial={{ name: me.name, groupName: group.name, look: { colour: me.colour, accessory: me.accessory }, adult: true }}
      onSend={async (values) => {
        const player: PatchMeBody = { name: values.name.trim(), ...values.look };
        if (player.name !== me.name || player.colour !== me.colour || player.accessory !== me.accessory) {
          await api<MeResult>("/api/me", { method: "PATCH", body: player });
        }
        const renamed: PatchGroupBody = { name: values.groupName.trim() };
        if (renamed.name !== group.name) await api<Ok>(`/api/groups/${group.id}`, { method: "PATCH", body: renamed });
        await onSaved();
      }}
    />
  );
}

/** The form of 02. `onSend` stores what was typed and moves on; what it throws is shown. */
function GroupForm({ initial, onSend }: { initial: CreateGroupValues; onSend: (values: CreateGroupValues) => Promise<void> }) {
  const [values, setValues] = useState<CreateGroupValues>(initial);
  const [errors, setErrors] = useState<CreateGroupErrors>({});
  const [busy, setBusy] = useState(false);

  async function submit() {
    const found = checkCreateGroup(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await onSend(values);
    } catch (cause) {
      setErrors({ form: toApiError(cause).message });
      setBusy(false);
    }
  }

  return (
    <CreateGroupScreen
      values={values}
      errors={errors}
      busy={busy}
      onChange={(next) => {
        setValues(next);
        setErrors({});
      }}
      onSubmit={() => void submit()}
    />
  );
}
