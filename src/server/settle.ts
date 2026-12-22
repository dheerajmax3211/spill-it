import "server-only";
import { LIMITS } from "@/contract/api";
import { expectedPlayers, type FinishedRound } from "@/core/players";
import { shouldRevealEarly } from "@/core/reveal";
import { nextSpotlight } from "@/core/rotation";
import { roundDay, roundTimes } from "@/core/rounds";
import { streakAfter, streakOnNewRound } from "@/core/streak";
import { localDate } from "@/core/time";
import { now } from "./clock";
import { transaction, type Sql } from "./db";
import { ApiError } from "./errors";
import { track } from "./events";
import { answerOf, members, openRound, type Group, type Round } from "./model";
import { pickQuestion } from "./questions";

/**
 * Finishing rounds without a scheduler (ARCHITECTURE §7). `settle` runs at the start of every
 * route that reads or changes group data, and is safe to call any number of times.
 */
export async function settle(groupId: string): Promise<void> {
  await transaction(async (tx) => {
    const group = await lockGroup(tx, groupId);
    if (group) await settleLocked(tx, group);
  });
}

async function lockGroup(tx: Sql, groupId: string): Promise<Group | null> {
  const [group] = await tx<Group[]>`select * from groups where id = ${groupId} for update`;
  return group ?? null;
}

/**
 * A change to a group. Due rounds are finished (and that is committed) first, then `work` runs
 * under the group's row lock, then the group is settled again in the same transaction.
 */
export async function changeGroup<T>(groupId: string, work: (tx: Sql, group: Group) => Promise<T>): Promise<T> {
  await settle(groupId);
  return transaction(async (tx) => {
    const group = await lockGroup(tx, groupId);
    if (!group) throw new ApiError("NOT_FOUND");
    await settleLocked(tx, group);
    const result = await work(tx, group);
    await settleLocked(tx, (await lockGroup(tx, groupId))!);
    return result;
  });
}

/** The caller must hold the group's row lock. */
export async function settleLocked(tx: Sql, group: Group): Promise<void> {
  // One finish and one new round is all that can ever be due: missed days are not filled in.
  for (let step = 0; step < 3; step++) {
    const round = await openRound(tx, group.id);
    if (round) {
      const answered = (await answerOf(tx, round.id)) !== null;
      const at = now();
      if (at >= round.revealsAt!) {
        await finishRound(tx, group, round, answered ? "revealed" : "skipped", round.revealsAt!);
      } else if (answered && (await isEveryoneIn(tx, group, round))) {
        await finishRound(tx, group, round, "revealed", at);
      } else {
        return;
      }
    } else if (!(await createDailyRound(tx, group))) {
      return;
    }
  }
}

/** Finished daily rounds, newest first, with who played each. */
async function recentRounds(tx: Sql, groupId: string, excluding: string): Promise<FinishedRound[]> {
  return tx<FinishedRound[]>`
    select r.created_at, array(
      select g.player_id::text from guesses g where g.round_id = r.id
      union select r.spotlight_id::text from answers a where a.round_id = r.id) as played_ids
    from rounds r
    where r.group_id = ${groupId} and r.kind = 'daily' and r.finished_at is not null and r.id <> ${excluding}
    order by r.created_at desc limit 3`;
}

export async function expectedIn(tx: Sql, group: Group, round: Round): Promise<string[]> {
  return expectedPlayers({
    members: await members(tx, group.id),
    spotlightId: round.spotlightId,
    opensAt: round.opensAt,
    finished: await recentRounds(tx, group.id, round.id),
  });
}

async function guesserIds(tx: Sql, roundId: string): Promise<string[]> {
  const rows = await tx<{ playerId: string }[]>`select player_id from guesses where round_id = ${roundId}`;
  return rows.map((r) => r.playerId);
}

async function isEveryoneIn(tx: Sql, group: Group, round: Round): Promise<boolean> {
  const expected = await expectedIn(tx, group, round);
  return shouldRevealEarly({
    answered: true,
    expectedGuesserIds: expected.filter((p) => p !== round.spotlightId),
    guesserIds: await guesserIds(tx, round.id),
  });
}

/** The day of the latest finished daily round, other than `excluding`. */
async function previousDay(tx: Sql, groupId: string, excluding: string | null = null): Promise<string | null> {
  const [row] = await tx<{ day: string }[]>`
    select day from rounds
    where group_id = ${groupId} and kind = 'daily' and finished_at is not null
      and id <> coalesce(${excluding}::uuid, '00000000-0000-0000-0000-000000000000')
    order by day desc limit 1`;
  return row?.day ?? null;
}

export async function finishRound(
  tx: Sql,
  group: Group,
  round: Round,
  outcome: "revealed" | "skipped",
  finishedAt: Date,
): Promise<void> {
  const answered = (await answerOf(tx, round.id)) !== null;
  const played = new Set(await guesserIds(tx, round.id));
  if (answered) played.add(round.spotlightId);
  const expected = await expectedIn(tx, group, round);

  // A round that reveals before its day takes the date it revealed, so the next day is not left empty.
  // A round skipped before its day keeps it, so the next one cannot land on a day already used.
  const finishedOn = localDate(finishedAt, group.timezone);
  const day = outcome === "revealed" && finishedOn < round.day! ? finishedOn : round.day!;

  const streak = streakAfter({
    previousStreak: group.streak,
    previousDay: await previousDay(tx, group.id, round.id),
    day,
    played: played.size,
    expected: expected.length,
  });
  await tx`update rounds set finished_at = ${finishedAt}, outcome = ${outcome}, day = ${day} where id = ${round.id}`;
  await tx`
    update groups set streak = ${streak}, best_streak = greatest(best_streak, ${streak}) where id = ${group.id}`;
  group.streak = streak;
  group.bestStreak = Math.max(group.bestStreak, streak);
  await track(tx, outcome === "revealed" ? "round_revealed" : "round_skipped", {
    groupId: group.id,
    props: { roundId: round.id, day, played: played.size, expected: expected.length, streak },
  });
}

/** Creates the next daily round if the group has enough members. False if it does not. */
async function createDailyRound(tx: Sql, group: Group): Promise<boolean> {
  const current = await members(tx, group.id);
  if (current.length < LIMITS.minMembers) return false;

  const at = now();
  const previous = await previousDay(tx, group.id);
  const day = roundDay({ now: at, timezone: group.timezone, revealHour: group.revealHour, previousDay: previous });
  const times = roundTimes({ day, first: previous === null, now: at, timezone: group.timezone, revealHour: group.revealHour });
  const spotlightId = nextSpotlight(current)!;
  const questionId = await pickQuestion(tx, group.id, at);

  await tx`
    insert into rounds (group_id, kind, day, question_id, spotlight_id, opens_at, reveals_at, created_at)
    values (${group.id}, 'daily', ${day}, ${questionId}, ${spotlightId}, ${times.opensAt}, ${times.revealsAt}, ${at})`;
  await tx`
    update memberships set last_turn_at = ${at} where group_id = ${group.id} and player_id = ${spotlightId}`;
  group.streak = streakOnNewRound(group.streak, previous, day);
  await tx`update groups set streak = ${group.streak} where id = ${group.id}`;
  return true;
}
