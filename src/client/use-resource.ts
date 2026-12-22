"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, toApiError } from "./api";

export interface Resource<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** Fetches again, keeping what is on screen meanwhile. */
  reload: () => Promise<void>;
  setData: (data: T) => void;
}

/**
 * Loads one thing from the API. It fetches again when the tab comes back or the network
 * returns, because friends act while you are in WhatsApp and signed audio links expire.
 */
export function useResource<T>(key: string | null, load: () => Promise<T>): Resource<T> {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: ApiError | null }>({ key, data: null, error: null });
  const loader = useRef(load);
  const current = useRef(key);
  useEffect(() => {
    loader.current = load;
    current.current = key;
  });

  const reload = useCallback(async () => {
    const asked = current.current;
    if (asked === null) return;
    try {
      const data = await loader.current();
      if (current.current === asked) setState({ key: asked, data, error: null });
    } catch (cause) {
      const error = toApiError(cause);
      if (current.current !== asked) return;
      setState((previous) => ({ key: asked, data: previous.key === asked ? previous.data : null, error }));
    }
  }, []);

  useEffect(() => {
    if (key === null) return;
    const first = window.setTimeout(reload, 0);
    const wake = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      window.clearTimeout(first);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [key, reload]);

  const mine = state.key === key;
  return {
    data: mine ? state.data : null,
    error: mine ? state.error : null,
    loading: key !== null && (!mine || (state.data === null && state.error === null)),
    reload,
    setData: useCallback((data: T) => setState({ key: current.current, data, error: null }), []),
  };
}
