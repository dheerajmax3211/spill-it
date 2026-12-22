import type { EventBody } from "@/contract/api";
import { api } from "./api";
import { store } from "./store";

function visitorId(): string {
  const saved = store.get("visitor");
  if (saved) return saved;
  const id = crypto.randomUUID
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  store.set("visitor", id);
  return id;
}

/** Fire and forget: measuring must never get in the way of playing. */
export function track(name: EventBody["name"], where: { token?: string; groupId?: string }): void {
  const body: EventBody = { name, visitorId: visitorId(), ...where };
  void api("/api/events", { method: "POST", body, keepalive: true }).catch(() => undefined);
}
