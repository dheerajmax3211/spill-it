"use client";

import { useState } from "react";
import type { SeatClaimBody, SeatClaimResult, SeatPreview } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { store } from "@/client/store";
import { ensureSession } from "@/client/supabase";
import { useResource } from "@/client/use-resource";
import { ErrorScreen, LoadingScreen, OfflineScreen } from "@/ui/components/states";
import { SeatScreen } from "@/ui/screens/account";

const spent = (code: string) => code === "SEAT_LINK_INVALID" || code === "NOT_FOUND";

/** A tap, not a page load, claims the seat: link previewers must not use it up. */
export function ClaimSeat({ token }: { token: string }) {
  const path = `/api/seat/${encodeURIComponent(token)}`;
  const preview = useResource(`seat:${token}`, () => api<SeatPreview>(path));
  const [claiming, setClaiming] = useState(false);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seat = preview.data;

  async function claim(seat: SeatPreview) {
    setClaiming(true);
    setError(null);
    try {
      await ensureSession();
      const body: SeatClaimBody = seat.replaces ? { confirmReplace: true } : {};
      const { groupId } = await api<SeatClaimResult>(path, { method: "POST", body });
      store.set("group", groupId);
      // A full load, so the new seat is what every screen reads.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      location.assign(`/groups/${groupId}`);
    } catch (cause) {
      const failure = toApiError(cause);
      if (spent(failure.code)) return setGone(true);
      setError(failure.message);
      setClaiming(false);
      // Who this browser is may have changed since the question was asked.
      if (failure.code === "ALREADY_MEMBER") await preview.reload();
    }
  }

  if (gone || (preview.error && spent(preview.error.code))) return <SeatScreen state="invalid" onClaim={() => undefined} />;
  if (!seat) {
    if (!preview.error) return <LoadingScreen />;
    if (preview.error.code === "OFFLINE") return <OfflineScreen onRetry={preview.reload} />;
    return <ErrorScreen message={preview.error.message} onRetry={preview.reload} />;
  }
  return <SeatScreen state={claiming ? "claiming" : "ready"} seat={seat} error={error} onClaim={() => void claim(seat)} />;
}
