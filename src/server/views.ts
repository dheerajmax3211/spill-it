import "server-only";
import type {
  Birthdays,
  CurrentRound,
  GroupHeader,
  GuessResult,
  PlayerRef,
  RoundResult,
  Story,
  StoryItem,
  TodayView,
} from "@/contract/api";
import { daysUntilBirthday, inBirthdayWindow } from "@/core/birthdays";
import { localDate } from "@/core/time";
import { now } from "./clock";
import { audibleClip, isRemoved } from "./clips";
import { db, type Sql } from "./db";
import { env } from "./env";
import { ApiError } from "./errors";
import {
  answerOf,
  members,
  memberView,
  openRound,
  playerRef,
  playerRefs,
  questionById,
  questionView,
  requireMember,
  teaserOf,
  type Group,
  type MemberRow,
  type Round,
} from "./model";
import type { Player } from "./session";
import { expectedIn, settle } from "./settle";

/** Settles, then checks membership: the first two steps of every group read. */
export async function readGroup(player: Player, groupId: string): Promise<Group> {
  await requireMember(db(), groupId, player.id);
  await settle(groupId);
  return requireMember(db(), groupId, player.id);
}

export function header(group: Group, viewerId: string): GroupHeader {
  return {
    id: group.id,
    name: group.name,
    token: group.inviteToken,
    streak: group.streak,
    bestStreak: group.bestStreak,
    isHost: group.hostId === viewerId,
    revealHour: group.revealHour,
    timezone: group.timezone,
  };
}

async function isHidden(sql: Sql, roundId: string, viewerId: string): Promise<boolean> {
  return (await sql`select 1 from reports where round_id = ${roundId} and reporter_id = ${viewerId}`).length > 0;
}

/** What a finished round shows. Skipped rounds reveal no answer. */
export async function roundResult(
  sql: Sql,
  round: Round,
  viewerId: string,
  nextSpotlight: PlayerRef | null,
): Promise<RoundResult> {
  const revealed = round.outcome === "revealed";
  const answer = revealed ? await answerOf(sql, round.id) : null;
  const removed = answer ? await isRemoved(sql, answer) : false;
  const hidden = revealed && (await isHidden(sql, round.id, viewerId));
  const playable = answer && !removed && !hidden;

  const rows = await sql<{ playerId: string; choice: number; total: number }[]>`
    select g.player_id, g.choice, (
      select count(*)::int from guesses x
      join rounds r on r.id = x.round_id and r.kind = 'daily' and r.outcome = 'revealed'
      join answers a on a.round_id = r.id and a.choice = x.choice
      where x.player_id = g.player_id and r.group_id = ${round.groupId}) as total
    from guesses g where g.round_id = ${round.id} order by g.created_at, g.player_id`;
  const people = await playerRefs(sql, [round.spotlightId, round.postedBy, ...rows.map((r) => r.playerId)]);
  const spotlight = people.get(round.spotlightId)!;
  const guesses: GuessResult[] = rows.map((r) => ({
    player: people.get(r.playerId)!,
    choice: r.choice,
    correct: answer?.choice === r.choice,
    total: r.total,
  }));
  return {
    roundId: round.id,
    day: round.day!,
    outcome: round.outcome!,
    spotlight,
    question: questionView(await questionById(sql, round.questionId), spotlight.name),
    answer: answer?.choice ?? null,
    text: playable ? answer.text : null,
    audio: playable ? await audibleClip(sql, answer) : null,
    removed,
    hidden,
    guesses,
    postedBy: round.postedBy ? people.get(round.postedBy)! : null,
    nextSpotlight,
  };
}

async function currentRound(sql: Sql, group: Group, current: MemberRow[], viewerId: string): Promise<CurrentRound | null> {
  const round = await openRound(sql, group.id);
  if (!round) return null;
  const answer = await answerOf(sql, round.id);
  const guesses = await sql<{ playerId: string; choice: number }[]>`
    select player_id, choice from guesses where round_id = ${round.id} order by created_at, player_id`;
  const guessed = guesses.map((g) => g.playerId);
  const expected = await expectedIn(sql, group, round);
  const spotlight = (await playerRefs(sql, [round.spotlightId])).get(round.spotlightId)!;
  const mine = round.spotlightId === viewerId;
  return {
    roundId: round.id,
    day: round.day!,
    spotlight,
    question: questionView(await questionById(sql, round.questionId), spotlight.name),
    opensAt: round.opensAt.toISOString(),
    revealsAt: round.revealsAt!.toISOString(),
    isOpen: now() >= round.opensAt,
    spotlightAnswered: answer !== null,
    guessedPlayerIds: guessed,
    waitingOnIds: expected.filter((p) => p !== round.spotlightId && !guessed.includes(p)),
    myGuess: guesses.find((g) => g.playerId === viewerId)?.choice ?? null,
    // Nobody but the spotlight ever receives a pick before the reveal (X4).
    myAnswer:
      mine && answer
        ? { choice: answer.choice, text: answer.text, audio: await audibleClip(sql, answer) }
        : null,
    canSwap: mine && !answer && !round.swapped && guesses.length === 0,
  };
}

/** Friends' birthdays with days to go, soonest first. The viewer's own is never included (B5). */
function upcoming(current: MemberRow[], viewerId: string, today: string) {
  return current
    .filter((m) => m.playerId !== viewerId && m.birthDay !== null && m.birthMonth !== null)
    .map((m) => ({
      player: playerRef(m),
      day: m.birthDay!,
      month: m.birthMonth!,
      daysAway: daysUntilBirthday(today, m.birthDay!, m.birthMonth!),
    }))
    .sort((a, b) => a.daysAway - b.daysAway || a.player.name.localeCompare(b.player.name));
}

export async function todayView(player: Player, groupId: string): Promise<TodayView> {
  const group = await readGroup(player, groupId);
  const sql = db();
  const current = await members(sql, groupId);
  const round = await currentRound(sql, group, current, player.id);

  const [lastRound] = await sql<Round[]>`
    select * from rounds where group_id = ${groupId} and kind = 'daily' and finished_at is not null
    order by finished_at desc, day desc limit 1`;

  const teaser = await teaserOf(sql, groupId);
  const pending =
    teaser && teaser.spotlightId === player.id && group.hostId === player.id && !(await answerOf(sql, teaser.id));

  const soon = upcoming(current, player.id, localDate(now(), group.timezone)).find((b) => inBirthdayWindow(b.daysAway));
  return {
    group: header(group, player.id),
    me: playerRef({ ...player }),
    members: current.map((m) => memberView(m, group)),
    current: round,
    last: lastRound ? await roundResult(sql, lastRound, player.id, round?.spotlight ?? null) : null,
    teaserPending: pending
      ? { roundId: teaser.id, question: questionView(await questionById(sql, teaser.questionId), player.displayName) }
      : null,
    birthdayBanner: soon ? { player: soon.player, daysAway: soon.daysAway } : null,
  };
}

const STORY_PAGE = 20;

function readCursor(cursor: string): { at: Date; id: string } {
  const [at, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const when = new Date(at ?? "");
  if (Number.isNaN(when.getTime()) || !/^[0-9a-f-]{36}$/.test(id ?? "")) throw new ApiError("VALIDATION", "Bad cursor.");
  return { at: when, id: id! };
}

/** Past answers, newest first: finished daily rounds, and the first answer once it exists. */
export async function story(player: Player, groupId: string, cursor: string | null): Promise<Story> {
  const group = await readGroup(player, groupId);
  const sql = db();
  const after = cursor ? readCursor(cursor) : null;
  const isHost = group.hostId === player.id;

  const rows = await sql<(Round & { sortAt: Date })[]>`
    select r.*, coalesce(r.finished_at, r.created_at) as sort_at from rounds r
    where r.group_id = ${groupId}
      and (r.finished_at is not null or (r.kind = 'teaser' and exists (select 1 from answers a where a.round_id = r.id)))
      ${after ? sql`and (coalesce(r.finished_at, r.created_at), r.id) < (${after.at}, ${after.id})` : sql``}
    order by sort_at desc, r.id desc limit ${STORY_PAGE + 1}`;
  const page = rows.slice(0, STORY_PAGE);

  const people = await playerRefs(sql, page.map((r) => r.spotlightId));
  const items: StoryItem[] = [];
  for (const round of page) {
    const skipped = round.outcome === "skipped";
    const answer = skipped ? null : await answerOf(sql, round.id);
    const removed = answer ? await isRemoved(sql, answer) : false;
    const hidden = !skipped && (await isHidden(sql, round.id, player.id));
    const playable = answer && !removed && !hidden;
    const spotlight = people.get(round.spotlightId)!;
    const reported =
      isHost && (await sql`select 1 from reports where round_id = ${round.id} and resolved_at is null limit 1`).length > 0;
    items.push({
      roundId: round.id,
      day: round.day ?? localDate(round.createdAt, group.timezone),
      spotlight,
      question: questionView(await questionById(sql, round.questionId), spotlight.name),
      outcome: skipped ? "skipped" : "revealed",
      answer: answer?.choice ?? null,
      text: playable ? answer.text : null,
      audio: playable ? await audibleClip(sql, answer) : null,
      removed,
      hidden,
      mine: round.spotlightId === player.id,
      reported,
    });
  }

  const [totals] = await sql<{ clips: number; since: Date | null }[]>`
    select count(*) filter (where m.id is not null and m.deleted_at is null and a.removed_at is null)::int as clips,
           min(coalesce(r.finished_at, r.created_at)) as since
    from rounds r join answers a on a.round_id = r.id
    left join media m on m.id = a.media_id
    where r.group_id = ${groupId} and (r.kind = 'teaser' or r.outcome = 'revealed')`;

  const last = page[page.length - 1];
  return {
    items,
    nextCursor:
      rows.length > STORY_PAGE && last ? Buffer.from(`${last.sortAt.toISOString()}|${last.id}`).toString("base64url") : null,
    totalClips: totals!.clips,
    since: totals!.since ? localDate(totals!.since, group.timezone) : null,
    isHost,
  };
}

export async function birthdays(player: Player, groupId: string): Promise<Birthdays> {
  const group = await readGroup(player, groupId);
  const current = await members(db(), groupId);
  const giftsOn = env.giftRequestsEnabled && env.ownerWhatsapp !== "";
  return {
    items: upcoming(current, player.id, localDate(now(), group.timezone)).map((b) => ({
      ...b,
      canGift: giftsOn && inBirthdayWindow(b.daysAway),
    })),
    mine:
      player.birthDay !== null && player.birthMonth !== null ? { day: player.birthDay, month: player.birthMonth } : null,
  };
}
