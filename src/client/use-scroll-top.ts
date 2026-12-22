import { useEffect } from "react";

/**
 * One route shows several screens in turn (guess, then waiting; pick, then recording). Each
 * starts at its top, not wherever the thumb had scrolled the last one.
 */
export function useScrollTop(screen: string) {
  // Braces matter: newer Chrome returns a Promise from scrollTo, and whatever an effect
  // returns React later calls as its cleanup.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);
}
