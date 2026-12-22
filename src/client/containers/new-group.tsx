"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CreateGroupBody, CreateGroupResult, Me, MeResult } from "@/contract/api";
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
  const [values, setValues] = useState<CreateGroupValues>({
    name: player?.name ?? "",
    groupName: "",
    look: { colour: player?.colour ?? "accent", accessory: player?.accessory ?? "tuft" },
    adult: false,
  });
  const [errors, setErrors] = useState<CreateGroupErrors>({});
  const [busy, setBusy] = useState(false);

  async function submit() {
    const found = checkCreateGroup(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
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
      router.push(`/groups/${made.groupId}?setup=answer`);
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
