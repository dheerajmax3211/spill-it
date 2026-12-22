import "server-only";
import type { Accessory, Colour, Member, PlayerRef, QuestionView } from "@/contract/api";
import type { Sql } from "./db";
import { ApiError } from "./errors";

const TOKEN = /^[A-Za-z0-9_-]{1,64}$/;

export interface Group {
  id: string;
  name: string;
  hostId: string;
  timezone: string;
  revealHour: number;
  streak: number;
  bestStreak: number;
  inviteToken: string;
  createdAt: Date;
}

export interface Round {
  id: string;
  groupId: string;
  kind: "teaser" | "daily";
  day: string | null;
  questionId: string;
  spotlightId: string;
  opensAt: Date;
  revealsAt: Date | null;
  finishedAt: Date | null;
  outcome: "revealed" | "skipped" | null;
  swapped: boolean;
  postedBy: string | null;
  createdAt: Date;
}

export interface Answer {
  roundId: string;
  choice: number;
  text: string | null;
  mediaId: string | null;
  createdAt: Date;
  removedAt: Date | null;
}

export interface MemberRow {
  playerId: string;
  displayName: string;
  colour: Colour;
  accessory: Accessory;
  birthDay: number | null;
  birthMonth: number | null;
  joinedAt: Date;
  lastTurnAt: Date | null;
}

export async function groupById(sql: Sql, groupId: string): Promise<Group | null> {
  const [row] = await sql<Group[]>`select * from groups where id = ${groupId}`;
  return row ?? null;
}

/** The group behind a link, if it is one. Anything that could not be a token is not looked up. */
export async function findByToken(sql: Sql, token: string): Promise<Group | null> {
  if (!TOKEN.test(token)) return null;
  const [row] = await sql<Group[]>`select * from groups where invite_token = ${token}`;
  return row ?? null;
}

export async function groupByToken(sql: Sql, token: string): Promise<Group> {
  const row = await findByToken(sql, token);
  if (!row) throw new ApiError("NOT_FOUND", "This group link no longer works.");
  return row;
}

/** Current members, in joining order. */
export async function members(sql: Sql, groupId: string): Promise<MemberRow[]> {
  return sql<MemberRow[]>`
    select p.id as player_id, p.display_name, p.colour, p.accessory, p.birth_day, p.birth_month,
           m.joined_at, m.last_turn_at
    from memberships m join players p on p.id = m.player_id
    where m.group_id = ${groupId} and m.left_at is null
    order by m.joined_at, p.id`;
}

export async function isMember(sql: Sql, groupId: string, playerId: string): Promise<boolean> {
  const rows = await sql`
    select 1 from memberships where group_id = ${groupId} and player_id = ${playerId} and left_at is null`;
  return rows.length > 0;
}

/** Membership is checked on every group route. Outsiders are told the group does not exist. */
export async function requireMember(sql: Sql, groupId: string, playerId: string): Promise<Group> {
  const group = await groupById(sql, groupId);
  if (!group || !(await isMember(sql, groupId, playerId))) throw new ApiError("NOT_FOUND");
  return group;
}

export function requireHost(group: Group, playerId: string): void {
  if (group.hostId !== playerId) throw new ApiError("FORBIDDEN", "Only the host can do that.");
}

export async function roundById(sql: Sql, roundId: string): Promise<Round | null> {
  const [row] = await sql<Round[]>`select * from rounds where id = ${roundId}`;
  return row ?? null;
}

export async function teaserOf(sql: Sql, groupId: string): Promise<Round | null> {
  const [row] = await sql<Round[]>`select * from rounds where group_id = ${groupId} and kind = 'teaser'`;
  return row ?? null;
}

/** The unfinished daily round, if the group has one. */
export async function openRound(sql: Sql, groupId: string): Promise<Round | null> {
  const [row] = await sql<Round[]>`
    select * from rounds where group_id = ${groupId} and kind = 'daily' and finished_at is null`;
  return row ?? null;
}

export async function questionsByIds(sql: Sql, ids: string[]): Promise<Question[]> {
  return sql<Question[]>`select id, text_second, text_third, options from questions where id in ${sql(ids)}`;
}

export async function answerOf(sql: Sql, roundId: string): Promise<Answer | null> {
  const [row] = await sql<Answer[]>`select * from answers where round_id = ${roundId}`;
  return row ?? null;
}

export function playerRef(p: { playerId?: string; id?: string; displayName: string; colour: Colour; accessory: Accessory }): PlayerRef {
  return { id: (p.playerId ?? p.id)!, name: p.displayName, colour: p.colour, accessory: p.accessory };
}

export function memberView(m: MemberRow, group: Group): Member {
  return { ...playerRef(m), isHost: group.hostId === m.playerId, joinedAt: m.joinedAt.toISOString() };
}

/** Players by id, including ones who have since left or deleted their account. */
export async function playerRefs(sql: Sql, ids: readonly (string | null)[]): Promise<Map<string, PlayerRef>> {
  const wanted = [...new Set(ids.filter((i): i is string => i !== null))];
  if (wanted.length === 0) return new Map();
  const rows = await sql<{ id: string; displayName: string; colour: Colour; accessory: Accessory }[]>`
    select id, display_name, colour, accessory from players where id in ${sql(wanted)}`;
  return new Map(rows.map((r) => [r.id, playerRef(r)]));
}

export interface Question {
  id: string;
  textSecond: string;
  textThird: string;
  options: string[];
}

export function questionView(q: Question, spotlightName: string): QuestionView {
  return { id: q.id, you: q.textSecond, them: q.textThird.replaceAll("{name}", () => spotlightName), options: q.options };
}

export async function questionById(sql: Sql, questionId: string): Promise<Question> {
  const [row] = await sql<Question[]>`select id, text_second, text_third, options from questions where id = ${questionId}`;
  return row!;
}
