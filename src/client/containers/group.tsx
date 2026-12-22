"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { GroupList, TodayView } from "@/contract/api";
import { api } from "@/client/api";
import { store } from "@/client/store";
import { useResource, type Resource } from "@/client/use-resource";
import type { Frame } from "@/ui/components/group-frame";
import { GroupSwitcherSheet } from "@/ui/screens/group-settings";

export const NOT_YOUR_GROUP = { title: "Not your stage", message: "You’re not in that group, or it doesn’t exist." };

export const useToday = (groupId: string): Resource<TodayView> =>
  useResource(`today:${groupId}`, () => api<TodayView>(`/api/groups/${groupId}/today`));

/** The top bar's details, and the sheet that switches between groups. */
export function useGroupFrame(view: TodayView) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const groups = useResource(open ? "groups" : null, () => api<GroupList>("/api/groups"));
  const { id, name, streak } = view.group;

  useEffect(() => {
    store.set("group", id);
  }, [id]);

  const frame: Frame = { groupId: id, groupName: name, streak, settingsHref: `/me?group=${id}`, onSwitch: () => setOpen(true) };
  const switcher = (
    <GroupSwitcherSheet
      open={open}
      groups={groups.data?.groups ?? []}
      currentId={id}
      loading={groups.loading}
      error={groups.data ? null : groups.error?.message}
      onPick={(group) => {
        setOpen(false);
        if (group.id !== id) router.push(`/groups/${group.id}`);
      }}
      onClose={() => setOpen(false)}
    />
  );
  return { frame, switcher };
}
