"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { GroupList } from "@/contract/api";
import { api } from "@/client/api";
import { store } from "@/client/store";
import { useResource } from "@/client/use-resource";
import { LoadingScreen } from "@/ui/components/states";
import { LandingScreen } from "@/ui/screens/landing";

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
  return <LandingScreen />;
}
