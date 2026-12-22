import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions } from "./cookies";
import { db, transaction } from "./db";
import { env } from "./env";
import { removeIfSeatless } from "./logins";
import { getSession, playerFor, type Player } from "./session";

/** What the account screen is told happened at the provider. */
type Outcome = "done" | "none" | "taken" | "cancelled" | "failed";

/** Always our own account screen: nothing in the request chooses where the browser goes. */
function back(outcome: Outcome): NextResponse {
  return NextResponse.redirect(`${env.appUrl}/me/account?google=${outcome}`);
}

/** Adds a login that has no seat to the seat this browser holds. False if that seat has moved. */
async function attach(userId: string, seat: Player): Promise<boolean> {
  return transaction(async (tx) => {
    // A seat claim takes the player's row too (S15): wait for it, then look at what is left (S19).
    await tx`select 1 from players where id = ${seat.id} for no key update`;
    // Held, so that it cannot be removed under us; gone already, there is nothing to add (S25).
    const [login] = await tx`select 1 from auth.users where id = ${userId} for key share`;
    if (!login) return false;
    // The old `created_at` goes with the seat (S13, S17).
    const added = await tx`
      insert into identities (auth_user_id, player_id, created_at)
      select ${userId}, player_id, created_at from identities
      where auth_user_id = ${seat.authUserId} and player_id = ${seat.id}
      on conflict (auth_user_id) do nothing returning 1`;
    if (added.length === 0) return false;
    // The anonymous login this browser had would be a key that nobody holds. One with an email stays.
    await tx`delete from auth.users where id = ${seat.authUserId} and coalesce(email, '') = ''`;
    return true;
  });
}

/**
 * The return from "Continue with Google". Auth gives a code that only works in the browser that
 * started. The new session is handed over only when it has a seat, so a trip that leads nowhere
 * leaves the browser exactly as it was.
 */
export async function finishSignIn(request: NextRequest): Promise<NextResponse> {
  const query = request.nextUrl.searchParams;
  if (query.get("error")) return back(query.get("error") === "access_denied" ? "cancelled" : "failed");
  const code = query.get("code");
  if (!code) return back("failed");

  const before = await getSession();
  const store = await cookies();
  const pending: { name: string; value: string; options: object }[] = [];
  const supabase = createServerClient(env.supabaseUrl, env.publishableKey, {
    cookieOptions: cookieOptions(),
    cookies: { getAll: () => store.getAll(), setAll: (all) => void pending.push(...all) },
  });
  // Needs the verifier cookie set when this browser started, so another browser's code is useless.
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return back("failed");

  const keep = (outcome: Outcome) => {
    const response = back(outcome);
    for (const { name, value, options } of pending) response.cookies.set(name, value, options);
    return response;
  };
  // Saving unless this browser asked to switch, so a lost cookie can never cost anyone a seat (S6).
  const saving = !store.get("google_switch") && before ? await playerFor(db(), before.authUserId) : null;
  const settle = (theirs: Player) => (saving && saving.id !== theirs.id ? back("taken") : keep("done"));

  const theirs = await playerFor(db(), data.user.id);
  if (theirs) return settle(theirs);
  if (saving && (await attach(data.user.id, saving))) return keep("done");
  if (await removeIfSeatless(data.user.id)) return back(saving ? "failed" : "none");
  // It got a seat while we looked: a join, or another browser saving with the same account (S22).
  const arrived = await playerFor(db(), data.user.id);
  return arrived ? settle(arrived) : back("failed");
}
