"use client";

import { ApiError } from "./api";

interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const failed = () => new ApiError("SERVER", "Couldn’t check that you’re human. Try again.");

function loadScript(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(failed()));
    script.onerror = () => {
      script.remove();
      reject(failed());
    };
    document.head.appendChild(script);
  });
}

/** A Turnstile token when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set; nothing (off) otherwise. */
export async function captchaToken(): Promise<string | undefined> {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!sitekey) return undefined;
  const turnstile = await loadScript();
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60";
  // Inside an open sheet the widget has to live in the same top layer to be clickable.
  (document.querySelector("dialog[open]") ?? document.body).appendChild(holder);
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      id = turnstile.render(holder, {
        sitekey,
        appearance: "interaction-only",
        theme: "dark",
        callback: (token: string) => resolve(token),
        "error-callback": () => reject(failed()),
        "timeout-callback": () => reject(failed()),
      });
    });
  } finally {
    if (id) turnstile.remove(id);
    holder.remove();
  }
}
