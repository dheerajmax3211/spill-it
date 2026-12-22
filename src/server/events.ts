import "server-only";
import { now } from "./clock";
import type { Sql } from "./db";

export type EventName =
  | "group_created"
  | "link_opened"
  | "teaser_guessed"
  | "member_joined"
  | "answer_saved"
  | "guess_saved"
  | "round_revealed"
  | "round_skipped"
  | "question_posted"
  | "reveal_posted"
  | "poke_tapped"
  | "birthday_saved"
  | "reminder_added"
  | "gift_requested";

export async function track(
  sql: Sql,
  name: EventName,
  about: { playerId?: string | null; groupId?: string | null; props?: Record<string, string | number | boolean | null> } = {},
): Promise<void> {
  await sql`
    insert into events (name, player_id, group_id, props, created_at)
    values (${name}, ${about.playerId ?? null}, ${about.groupId ?? null}, ${sql.json(about.props ?? {})}, ${now()})`;
}
