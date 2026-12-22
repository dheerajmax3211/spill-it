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
import { daysUntilBirthday, inBirthdayWindow, inGiftWindow } from "@/core/birthdays";
import { localDate } from "@/core/time";
import { now } from "./clock";
import { audibleClip, isRemoved, pageClips } from "./clips";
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
  questionsByIds,
  questionView,
  requireMember,
  teaserOf,
  type Answer,
  type Group,
  type MemberRow,
  type Round,
} from "./model";
import type { Player } from "./session";
import { expectedIn, settle } from "./settle";
import { uuid } from "./validation";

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

async function currentRound(sql: Sql, group: Group, current: MemberRow[], viewer: Player): Promise<CurrentRound | null> {
  const viewerId = viewer.id;
  const round = await openRound(sql, group.id);
  if (!round) return null;
  const answer = await answerOf(sql, round.id);
  const guesses = await sql<{ playerId: string; choice: number; createdAt: Date }[]>`
    select player_id, choice, created_at from guesses where round_id = ${round.id} order by created_at, player_id`;
  const guessed = guesses.map((g) => g.playerId);
  const expected = await expectedIn(sql, group, round);
  const spotlight = (await playerRefs(sql, [round.spotlightId])).get(round.spotlightId)!;
  const mine = round.spotlightId === viewerId;
  // A login attached to this player after an answer or a guess was saved, by a seat link say,
  // waits for the reveal like everyone else (S1, S13). `guessedPlayerIds` still lists the player.
  const showMine = mine && answer && viewer.since <= answer.createdAt;
  const myGuess = guesses.find((g) => g.playerId === viewerId && viewer.since <= g.createdAt);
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
    myGuess: myGuess?.choice ?? null,
    // Nobody but the spotlight ever receives a pick before the reveal (X4).
    myAnswer: showMine ? { choice: answer.choice, text: answer.text, audio: await audibleClip(sql, answer) } : null,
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
  const round = await currentRound(sql, group, current, player);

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
  // Four-digit years only: JavaScript accepts dates the database cannot hold.
  const when = new Date(/^[1-9]\d{3}-\d\d-\d\dT[\d:.]+Z$/.test(at ?? "") ? at! : NaN);
  if (Number.isNaN(when.getTime()) || !uuid.safeParse(id).success) throw new ApiError("VALIDATION", "Bad cursor.");
  return { at: when, id: id! };
}

/** The page's entries. Everything is read in batches, so a long page costs no more calls (M7). */
async function storyItems(sql: Sql, page: Round[], viewerId: string, group: Group): Promise<StoryItem[]> {
  if (page.length === 0) return [];
  const roundIds = page.map((r) => r.id);
  const people = await playerRefs(sql, page.map((r) => r.spotlightId));
  const questions = new Map((await questionsByIds(sql, page.map((r) => r.questionId))).map((q) => [q.id, q]));
  const answerRows = await sql<Answer[]>`select * from answers where round_id in ${sql(roundIds)}`;
  const answers = new Map(answerRows.map((a) => [a.roundId, a]));
  const flags = await sql<{ roundId: string; mine: boolean; open: boolean }[]>`
    select round_id, bool_or(reporter_id = ${viewerId}) as mine, bool_or(resolved_at is null) as open
    from reports where round_id in ${sql(roundIds)} group by round_id`;
  const hidden = new Set(flags.filter((f) => f.mine).map((f) => f.roundId));
  const reported = new Set(group.hostId === viewerId ? flags.filter((f) => f.open).map((f) => f.roundId) : []);
  const skipped = new Set(page.filter((r) => r.outcome === "skipped").map((r) => r.id));
  const { removed, clips } = await pageClips(
    sql,
    answerRows.filter((a) => !skipped.has(a.roundId)),
    (a) => !hidden.has(a.roundId),
  );

  return page.map((round) => {
    const out = skipped.has(round.id);
    const answer = out ? undefined : answers.get(round.id);
    const gone = removed.has(round.id);
    const veiled = !out && hidden.has(round.id);
    const spotlight = people.get(round.spotlightId)!;
    const mine = round.spotlightId === viewerId;
    return {
      roundId: round.id,
      day: round.day ?? localDate(round.createdAt, group.timezone),
      spotlight,
      question: questionView(questions.get(round.questionId)!, spotlight.name),
      outcome: out ? "skipped" : "revealed",
      answer: answer?.choice ?? null,
      text: answer && !gone && !veiled ? answer.text : null,
      audio: clips.get(round.id) ?? null,
      removed: gone,
      hidden: veiled,
      mine,
      reported: reported.has(round.id),
      mediaId: mine && !gone ? (answer?.mediaId ?? null) : null,
    };
  });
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

  const items = await storyItems(sql, page, player.id, group);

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
  return {
    items: upcoming(current, player.id, localDate(now(), group.timezone)).map((b) => ({
      ...b,
      canGift: env.giftsAvailable && inGiftWindow(b.daysAway),
    })),
    mine:
      player.birthDay !== null && player.birthMonth !== null ? { day: player.birthDay, month: player.birthMonth } : null,
  };
}
