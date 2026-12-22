/** localStorage that never throws (private windows, blocked storage). */
export const store = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(`spotlight.${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      window.localStorage.setItem(`spotlight.${key}`, value);
    } catch {
      /* Storage is a convenience here; the app works without it. */
    }
  },
  remove(key: string): void {
    try {
      window.localStorage.removeItem(`spotlight.${key}`);
    } catch {
      /* As above. */
    }
  },
};
