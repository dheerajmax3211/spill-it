import "server-only";
import { db, transaction } from "./db";

/** Removes a login that has no seat. False, and nothing removed, when it has one after all. */
export async function removeIfSeatless(userId: string): Promise<boolean> {
  return transaction(async (tx) => {
    // Locked first and looked at afresh: a join in flight holds a key on this row (S21).
    await tx`select 1 from auth.users where id = ${userId} for update`;
    const [held] = await tx`select 1 from identities where auth_user_id = ${userId}`;
    if (held) return false;
    await tx`delete from auth.users where id = ${userId}`;
    return true;
  });
}

/**
 * Makes way for saving a seat under this address. A login with no seat (someone else signed up
 * with it, or a trip to Google was never finished) would otherwise take the player in (S23).
 */
export async function releaseEmail(email: string): Promise<void> {
  const held = await db()<{ id: string }[]>`select id from auth.users where email = ${email.toLowerCase()}`;
  for (const { id } of held) await removeIfSeatless(id);
}
