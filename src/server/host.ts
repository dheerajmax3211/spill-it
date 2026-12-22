import "server-only";
import type { NewLinkResult, Ok, PatchGroupBody, RemoveMemberResult, SeatLinkResult } from "@/contract/api";
import { now } from "./clock";
import { db, type Sql } from "./db";
import { ApiError } from "./errors";
import { env } from "./env";
import { removeMember } from "./membership";
import { isMember, requireHost, requireMember, type Group } from "./model";
import { requireStillSignedIn, type Player } from "./session";
import { changeGroup } from "./settle";
import { newToken, sha256 } from "./tokens";

const SEAT_LINK_HOURS = 24;

/** A change only the host may make. Outsiders get 404, other members 403. */
async function asHost<T>(player: Player, groupId: string, work: (tx: Sql, group: Group) => Promise<T>): Promise<T> {
  await requireMember(db(), groupId, player.id);
  return changeGroup(groupId, async (tx) => {
    await requireStillSignedIn(tx, player);
    const group = await requireMember(tx, groupId, player.id);
    requireHost(group, player.id);
    return work(tx, group);
  });
}

export async function updateGroup(player: Player, groupId: string, input: PatchGroupBody): Promise<Ok> {
  return asHost(player, groupId, async (tx) => {
    if (input.name !== undefined) await tx`update groups set name = ${input.name} where id = ${groupId}`;
    // The current round keeps its reveal time; the new hour applies from the next one (R19).
    if (input.revealHour !== undefined) {
      await tx`update groups set reveal_hour = ${input.revealHour} where id = ${groupId}`;
    }
    return { ok: true as const };
  });
}

export async function replaceLink(player: Player, groupId: string): Promise<NewLinkResult> {
  return asHost(player, groupId, async (tx) => {
    const token = newToken();
    await tx`update groups set invite_token = ${token} where id = ${groupId}`;
    return { token };
  });
}

/** The link they hold stops working too, or removing someone would not keep them out (S3, R21). */
export async function removeFromGroup(player: Player, groupId: string, targetId: string): Promise<RemoveMemberResult> {
  return asHost(player, groupId, async (tx, group) => {
    if (targetId === player.id) throw new ApiError("VALIDATION", "Use Leave group for yourself.");
    if (!(await isMember(tx, groupId, targetId))) throw new ApiError("NOT_FOUND");
    await removeMember(tx, group, targetId);
    const token = newToken();
    await tx`update groups set invite_token = ${token} where id = ${groupId}`;
    return { ok: true as const, token };
  });
}

export async function createSeatLink(player: Player, groupId: string, targetId: string): Promise<SeatLinkResult> {
  return asHost(player, groupId, async (tx) => {
    if (targetId === player.id) throw new ApiError("VALIDATION", "Add an email to keep your own seat.");
    if (!(await isMember(tx, groupId, targetId))) throw new ApiError("NOT_FOUND");
    const token = newToken();
    // A new link replaces any unused one for the same seat.
    await tx`delete from seat_links where group_id = ${groupId} and player_id = ${targetId} and used_at is null`;
    await tx`
      insert into seat_links (token_hash, group_id, player_id, expires_at)
      values (${sha256(token)}, ${groupId}, ${targetId}, ${new Date(now().getTime() + SEAT_LINK_HOURS * 3_600_000)})`;
    return { url: `${env.appUrl}/seat/${token}` };
  });
}
