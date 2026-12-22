import { useEffect, useEffectEvent } from "react";

/** After "Copy", long enough to read "Copied" before the screen moves on. */
const PAUSE_MS = 900;

export function useMoveOn(done: boolean, go: () => void) {
  const move = useEffectEvent(go);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(move, PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [done]);
}
