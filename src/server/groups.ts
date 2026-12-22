import "server-only";
import type {
  CreateGroupBody,
  CreateGroupResult,
  GroupList,
  GroupSummary,
  JoinBody,
  JoinResult,
  LinkInfo,
  TeaserReveal,
} from "@/contract/api";
import { suggestLook } from "@/core/looks";
import { now } from "./clock";
import { db, transaction, type Sql } from "./db";
import { ApiError } from "./errors";
import { track } from "./events";
import { addMember } from "./membership";
import {
  answerOf,
  groupByToken,
  members,
  openRound,
  playerRef,
  playerRefs,
  questionById,
  questionView,
  teaserOf,
  type Answer,
  type Group,
  type Round,
} from "./model";
import { pickQuestion } from "./questions";
import { playerFor, type Player, type Session } from "./session";
import { changeGroup, settle } from "./settle";
import { audibleClip } from "./clips";
import { newToken, readReceipt, signReceipt } from "./tokens";

type Profile = Pick<JoinBody, "name" | "colour" | "accessory">;

/** The session's player, created on first join or group. One at a time per login. */
async function upsertPlayer(tx: Sql, session: Session, profile: Profile): Promise<Player> {
  await tx`select pg_advisory_xact_lock(hashtextextended(${session.authUserId}, 0))`;
  let existing = await playerFor(tx, session.authUserId);
  if (existing) {
    // A seat claim may be deciding what this player has (S15): wait for it, then look again.
    await tx`select 1 from players where id = ${existing.id} for no key update`;
    existing = await playerFor(tx, session.authUserId);
  }
  if (existing) {
    await tx`
      update players set name_copied = name_copied and display_name = ${profile.name},
        display_name = ${profile.name}, colour = ${profile.colour}, accessory = ${profile.accessory}
      where id = ${existing.id}`;
    return { ...existing, displayName: profile.name, colour: profile.colour, accessory: profile.accessory };
  }
  // Locked, so that the login cannot be removed between this look and the insert below (S21).
  const [user] = await tx`select 1 from auth.users where id = ${session.authUserId} for key share`;
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const [player] = await tx<Omit<Player, "since" | "authUserId">[]>`
    insert into players (display_name, colour, accessory, adult_confirmed_at, created_at)
    values (${profile.name}, ${profile.colour}, ${profile.accessory}, ${now()}, ${now()})
    returning id, display_name, colour, accessory, birth_day, birth_month`;
  const since = now();
  await tx`
    insert into identities (auth_user_id, player_id, created_at) values (${session.authUserId}, ${player!.id}, ${since})
    on conflict (auth_user_id) do update set player_id = excluded.player_id, created_at = excluded.created_at`;
  return { ...player!, since, authUserId: session.authUserId };
}

export async function createGroup(session: Session, input: CreateGroupBody): Promise<CreateGroupResult> {
  return transaction(async (tx) => {
    const player = await upsertPlayer(tx, session, input);
    const at = now();
    const token = newToken();
    const [group] = await tx<{ id: string }[]>`
      insert into groups (name, host_id, timezone, invite_token, created_at)
      values (${input.groupName}, ${player.id}, ${input.timezone}, ${token}, ${at}) returning id`;
    const groupId = group!.id;
    // The teaser counts as the host's first turn, so the first daily spotlight is the second member.
    await tx`
      insert into memberships (group_id, player_id, joined_at, last_turn_at) values (${groupId}, ${player.id}, ${at}, ${at})`;
    const question = await questionById(tx, await pickQuestion(tx, groupId, at));
    const [teaser] = await tx<{ id: string }[]>`
      insert into rounds (group_id, kind, question_id, spotlight_id, opens_at, created_at)
      values (${groupId}, 'teaser', ${question.id}, ${player.id}, ${at}, ${at}) returning id`;
    await track(tx, "group_created", { playerId: player.id, groupId });
    return { groupId, token, teaser: { roundId: teaser!.id, question: questionView(question, player.displayName) } };
  });
}

/**
 * The teaser anyone with the link may guess: answered, still playable, and by the current host.
 * A host who has left or deleted their account is not played to strangers.
 */
export async function playableTeaser(sql: Sql, group: Group): Promise<{ round: Round; answer: Answer } | null> {
  const round = await teaserOf(sql, group.id);
  if (!round || round.spotlightId !== group.hostId) return null;
  const answer = await answerOf(sql, round.id);
  if (!answer || answer.removedAt) return null;
  if (answer.mediaId) {
    const [media] = await sql`select 1 from media where id = ${answer.mediaId} and deleted_at is null`;
    if (!media) return null;
  }
  return { round, answer };
}

export async function linkInfo(token: string, player: Player | null): Promise<LinkInfo> {
  const sql = db();
  const found = await groupByToken(sql, token);
  await settle(found.id);
  const group = await groupByToken(sql, token);
  const current = await members(sql, group.id);
  const host = (await playerRefs(sql, [group.hostId])).get(group.hostId)!;
  const teaser = await playableTeaser(sql, group);
  return {
    groupId: group.id,
    groupName: group.name,
    memberCount: current.length,
    full: current.length >= 20,
    viewer: player && current.some((m) => m.playerId === player.id) ? "member" : "visitor",
    host,
    teaser: teaser && {
      roundId: teaser.round.id,
      question: questionView(await questionById(sql, teaser.round.questionId), host.name),
    },
    suggestedLook: suggestLook(current),
  };
}

export async function guessTeaser(token: string, guess: number, visitorId: string | null): Promise<TeaserReveal> {
  const sql = db();
  const group = await groupByToken(sql, token);
  const teaser = await playableTeaser(sql, group);
  if (!teaser) throw new ApiError("NOT_FOUND", "There is no first answer to guess yet.");
  const { round, answer } = teaser;
  await track(sql, "teaser_guessed", {
    groupId: group.id,
    props: { visitorId, correct: guess === answer.choice },
  });
  return {
    correct: guess === answer.choice,
    answer: answer.choice,
    text: answer.text,
    audio: await audibleClip(sql, answer),
    receipt: signReceipt({ groupId: group.id, roundId: round.id, choice: guess }, now()),
  };
}

export async function joinGroup(
  token: string,
  session: Session,
  input: JoinBody,
  visitorId: string | null,
): Promise<JoinResult> {
  const found = await groupByToken(db(), token);
  return changeGroup(found.id, async (tx, group) => {
    // The link may have been replaced while we waited for the lock.
    if (group.inviteToken !== token) throw new ApiError("NOT_FOUND", "This group link no longer works.");
    const receipt = input.receipt === undefined ? null : readReceipt(input.receipt, now());
    if (input.receipt !== undefined) {
      const teaser = await teaserOf(tx, group.id);
      if (!receipt || receipt.groupId !== group.id || receipt.roundId !== teaser?.id) {
        throw new ApiError("INVALID_RECEIPT");
      }
    }
    const player = await upsertPlayer(tx, session, input);
    await addMember(tx, group, player.id);
    if (receipt) {
      await tx`
        insert into guesses (round_id, player_id, choice, created_at)
        values (${receipt.roundId}, ${player.id}, ${receipt.choice}, ${now()})
        on conflict do nothing`;
    }
    await track(tx, "member_joined", { playerId: player.id, groupId: group.id, props: { visitorId } });
    return { groupId: group.id, player: playerRef({ ...player }) };
  });
}

export async function myGroups(player: Player): Promise<GroupList> {
  const sql = db();
  const mine = await sql<{ groupId: string }[]>`
    select group_id from memberships where player_id = ${player.id} and left_at is null order by joined_at, group_id`;
  const groups: GroupSummary[] = [];
  for (const { groupId } of mine) {
    await settle(groupId);
    const [group] = await sql<Group[]>`select * from groups where id = ${groupId}`;
    const current = await members(sql, groupId);
    const round = await openRound(sql, groupId);
    const spotlight = round ? current.find((m) => m.playerId === round.spotlightId) : undefined;
    groups.push({
      id: groupId,
      name: group!.name,
      streak: group!.streak,
      token: group!.inviteToken,
      isHost: group!.hostId === player.id,
      memberCount: current.length,
      spotlight: spotlight ? playerRef(spotlight) : null,
      youAreUp: !!round && round.spotlightId === player.id && (await answerOf(sql, round.id)) === null,
    });
  }
  return { groups };
}
