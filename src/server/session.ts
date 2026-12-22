import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { db, type Sql } from "./db";
import { env } from "./env";
import { ApiError } from "./errors";
import { cookieOptions } from "./cookies";

export interface Player {
  id: string;
  displayName: string;
  colour: import("@/contract/api").Colour;
  accessory: import("@/contract/api").Accessory;
  birthDay: number | null;
  birthMonth: number | null;
  /** The login this request came with. */
  authUserId: string;
  /** When this browser's login was attached to the player (see views: the unrevealed answer). */
  since: Date;
}

export interface Session {
  authUserId: string;
  email: string | null;
}

/** Who the request's cookie says it is, checked against Supabase. */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  if (!store.getAll().some((c) => c.name.startsWith("sb-"))) return null;
  const supabase = createServerClient(env.supabaseUrl, env.publishableKey, {
    cookieOptions: cookieOptions(),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => {
        try {
          for (const { name, value, options } of all) store.set(name, value, options);
        } catch {
          // Server components cannot set cookies; the proxy refreshes them instead.
        }
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return null;
  return { authUserId: data.claims.sub, email: data.claims.email || null };
}

export async function playerFor(sql: Sql, authUserId: string): Promise<Player | null> {
  const [row] = await sql<Player[]>`
    select p.id, p.display_name, p.colour, p.accessory, p.birth_day, p.birth_month, i.auth_user_id, i.created_at as since
    from identities i join players p on p.id = i.player_id
    where i.auth_user_id = ${authUserId} and p.deleted_at is null`;
  return row ?? null;
}

/**
 * Call once a group's lock is held, before writing for this player. The login was checked when the
 * request arrived; a seat claim that held the lock first may have moved it since (S19).
 */
export async function requireStillSignedIn(tx: Sql, player: Player): Promise<void> {
  const held = await tx`select 1 from identities where auth_user_id = ${player.authUserId} and player_id = ${player.id}`;
  if (held.length === 0) throw new ApiError("UNAUTHENTICATED");
}

export async function getViewer(): Promise<{ session: Session | null; player: Player | null }> {
  const session = await getSession();
  return { session, player: session ? await playerFor(db(), session.authUserId) : null };
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new ApiError("UNAUTHENTICATED");
  return session;
}

/** The player behind the session. It never comes from the request body (X6). */
export async function requirePlayer(): Promise<Player> {
  const { player } = await getViewer();
  if (!player) throw new ApiError("UNAUTHENTICATED");
  return player;
}
