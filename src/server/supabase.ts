import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

const state = globalThis as unknown as { spotlightAdmin?: SupabaseClient };

/** The secret-key client: storage and auth administration. Never sent anywhere near the browser. */
export function admin(): SupabaseClient {
  return (state.spotlightAdmin ??= createClient(env.supabaseUrl, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }));
}
