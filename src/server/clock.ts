import "server-only";

// The one source of "now" for every rule. Outside production tests may shift it (V3);
// a production build ignores any offset and offers no way to set one.
const state = globalThis as unknown as { spotlightClockOffset?: number };

export function testClockAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

export function now(): Date {
  const offset = testClockAllowed() ? (state.spotlightClockOffset ?? 0) : 0;
  return new Date(Date.now() + offset);
}

export function setTestClock(change: { now?: Date; advanceMs?: number } | null): void {
  if (!testClockAllowed()) throw new Error("The clock cannot be set in production.");
  if (change === null) state.spotlightClockOffset = 0;
  else if (change.now) state.spotlightClockOffset = change.now.getTime() - Date.now();
  else state.spotlightClockOffset = (state.spotlightClockOffset ?? 0) + (change.advanceMs ?? 0);
}
