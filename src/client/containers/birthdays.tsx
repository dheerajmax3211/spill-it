"use client";

import { useState } from "react";
import type { BirthdayEntry, Birthdays, GiftRequestResult, TodayView } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { useResource } from "@/client/use-resource";
import { TabBar } from "@/ui/components/bars";
import { BirthdaysScreen, GiftRequestScreen } from "@/ui/screens/birthdays";
import { Gate } from "./gate";
import { NOT_YOUR_GROUP, useGroupFrame, useToday } from "./group";

export function GroupBirthdays({ groupId }: { groupId: string }) {
  const today = useToday(groupId);
  return (
    <Gate resource={today} footer={<TabBar groupId={groupId} active="birthdays" />} notFound={NOT_YOUR_GROUP}>
      {(view) => <Loaded view={view} />}
    </Gate>
  );
}

function Loaded({ view }: { view: TodayView }) {
  const { frame, switcher } = useGroupFrame(view);
  const groupId = view.group.id;
  const list = useResource(`birthdays:${groupId}`, () => api<Birthdays>(`/api/groups/${groupId}/birthdays`));
  const [gift, setGift] = useState<BirthdayEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function message(entry: BirthdayEntry) {
    setBusy(true);
    setError(null);
    try {
      const { whatsappUrl } = await api<GiftRequestResult>(`/api/groups/${groupId}/gift-requests`, {
        method: "POST",
        body: { forPlayerId: entry.player.id },
      });
      location.assign(whatsappUrl);
    } catch (cause) {
      setError(toApiError(cause).message);
    }
    setBusy(false);
  }

  if (gift) {
    return (
      <GiftRequestScreen
        friend={gift.player}
        busy={busy}
        error={error}
        onBack={() => {
          setGift(null);
          setError(null);
        }}
        onMessage={() => void message(gift)}
      />
    );
  }
  return (
    <>
      <Gate resource={list} footer={<TabBar groupId={groupId} active="birthdays" />}>
        {(birthdays) => (
          <BirthdaysScreen
            frame={frame}
            items={birthdays.items}
            mine={birthdays.mine}
            reminderHref={(playerId) => `/api/groups/${groupId}/birthdays/${playerId}/reminder.ics`}
            onGift={setGift}
          />
        )}
      </Gate>
      {switcher}
    </>
  );
}
