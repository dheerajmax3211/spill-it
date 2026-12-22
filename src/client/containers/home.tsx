"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { GroupList } from "@/contract/api";
import { api } from "@/client/api";
import { store } from "@/client/store";
import { useResource } from "@/client/use-resource";
import { LoadingScreen } from "@/ui/components/states";
import { LandingScreen } from "@/ui/screens/landing";
import { couldNotTell, Gate } from "./gate";

/** A returning player goes straight to today. Everyone else gets the front door. */
export function Home() {
  const router = useRouter();
  const groups = useResource("groups", () => api<GroupList>("/api/groups"));
  const list = groups.data?.groups;
  const last = list?.find((g) => g.id === store.get("group")) ?? list?.[0];
  const target = last?.id;

  useEffect(() => {
    if (target) router.replace(`/groups/${target}`);
  }, [router, target]);

  if (groups.loading || target) return <LoadingScreen />;
  // Offline or broken, with "Try again".
  if (couldNotTell(groups)) return <Gate resource={groups}>{() => null}</Gate>;
  return <LandingScreen />;
}
