"use client";

import { useState } from "react";
import type { SeatClaimResult } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { store } from "@/client/store";
import { ensureSession } from "@/client/supabase";
import { SeatScreen, type SeatState } from "@/ui/screens/account";

/** A tap, not a page load, claims the seat: link previewers must not use it up. */
export function ClaimSeat({ token }: { token: string }) {
  const [state, setState] = useState<SeatState>("ready");
  const [error, setError] = useState<string | null>(null);

  async function claim() {
    setState("claiming");
    setError(null);
    try {
      await ensureSession();
      const { groupId } = await api<SeatClaimResult>(`/api/seat/${encodeURIComponent(token)}`, { method: "POST" });
      store.set("group", groupId);
      // A full load, so the new seat is what every screen reads.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      location.assign(`/groups/${groupId}`);
    } catch (cause) {
      const failure = toApiError(cause);
      if (failure.code === "SEAT_LINK_INVALID" || failure.code === "NOT_FOUND") return setState("invalid");
      setError(failure.message);
      setState("ready");
    }
  }

  return <SeatScreen state={state} error={error} onClaim={() => void claim()} />;
}
