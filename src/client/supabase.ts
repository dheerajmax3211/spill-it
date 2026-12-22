"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./api";
import { captchaToken } from "./turnstile";

let client: SupabaseClient | null = null;

/** Sign-in only. The browser never reads tables or storage with this client. */
export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new ApiError("SERVER", "Sign-in is not set up on this server.");
  client = createBrowserClient(url, key, location.protocol === "https:" ? { cookieOptions: { secure: true } } : undefined);
  return client;
}

export async function hasSession(): Promise<boolean> {
  try {
    const { data } = await supabase().auth.getSession();
    return data.session !== null;
  } catch {
    return false;
  }
}

const offline = () => new ApiError("OFFLINE", "You’re offline. Check your connection and try again.");

function authError(error: { code?: string; status?: number; message: string; name?: string }): ApiError {
  if (error.name === "AuthRetryableFetchError" || error.status === 0) return offline();
  if (error.status === 429 || error.code?.includes("rate_limit"))
    return new ApiError("RATE_LIMITED", "Too many tries for now. Give it a few minutes.");
  if (error.code === "otp_expired") return new ApiError("VALIDATION", "That code is wrong or has expired. Send yourself a new one.");
  if (error.code === "validation_failed" || error.code === "email_address_invalid")
    return new ApiError("VALIDATION", "That doesn’t look like an email address.");
  return new ApiError("SERVER", "Couldn’t do that just now. Try again.");
}

/** Anonymous sign-in happens here, in the browser, and only when someone joins or creates. */
export async function ensureSession(): Promise<void> {
  const auth = supabase().auth;
  const { data } = await auth.getSession();
  if (data.session) return;
  const token = await captchaToken();
  const { error } = await auth.signInAnonymously(token ? { options: { captchaToken: token } } : undefined);
  if (error) throw authError(error);
}

export type CodeKind = "email_change" | "email";

// The address the person has been told already has a seat; asking for it again is their yes.
let toldAbout: string | null = null;

/**
 * Sends a 6-digit code. With a seat in this browser the email is added to it; if the email
 * already belongs to someone (or there is no seat here) the code signs that account back in.
 */
export async function sendEmailCode(email: string): Promise<CodeKind> {
  const auth = supabase().auth;
  const { data } = await auth.getSession();
  if (data.session) {
    const { error } = await auth.updateUser({ email });
    if (!error) return "email_change";
    if (error.code !== "email_exists" && !/already (been )?registered/i.test(error.message)) throw authError(error);
    // Signing in would swap this browser's seat for another one: never without asking (S6).
    if (toldAbout !== email) {
      toldAbout = email;
      const lost = data.session.user.email ? "" : " The seat here has no email, so you could lose it.";
      throw new ApiError("VALIDATION", `That email already has a seat. Send the code again to switch to it.${lost}`);
    }
  }
  const token = await captchaToken();
  const { error } = await auth.signInWithOtp({ email, options: { shouldCreateUser: false, ...(token ? { captchaToken: token } : {}) } });
  if (error) {
    if (error.code === "otp_disabled" || /signups not allowed/i.test(error.message))
      throw new ApiError("NOT_FOUND", "No seat is saved under that email.");
    throw authError(error);
  }
  return "email";
}

export async function verifyEmailCode(email: string, code: string, type: CodeKind): Promise<void> {
  const auth = supabase().auth;
  const before = type === "email_change" ? (await auth.getSession()).data.session : null;
  const { error } = await auth.verifyOtp({ email, token: code, type });
  if (error) throw authError(error);
  if (!before) return;
  // Adding an email keeps the same account. If the code turns out to belong to someone else's
  // request for this address, stay who we were.
  const after = (await auth.getSession()).data.session;
  if (after && after.user.id !== before.user.id) {
    await auth.setSession({ access_token: before.access_token, refresh_token: before.refresh_token });
    throw new ApiError("VALIDATION", "That code is from a different request. Send yourself a new one.");
  }
}

/** After an account is deleted the browser forgets the session. */
export async function forgetSession(): Promise<void> {
  await supabase().auth.signOut({ scope: "local" });
}
