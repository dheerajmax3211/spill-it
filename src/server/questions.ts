import "server-only";
import type { Sql } from "./db";

export const NO_REPEAT_DAYS = 180;

/** A question the group has not been asked for 180 days, including ones it swapped away. */
export async function pickQuestion(sql: Sql, groupId: string, at: Date): Promise<string> {
  const since = new Date(at.getTime() - NO_REPEAT_DAYS * 86_400_000);
  const [fresh] = await sql<{ id: string }[]>`
    select q.id from questions q
    where q.active and not exists (
      select 1 from rounds r
      where r.group_id = ${groupId} and r.created_at > ${since} and q.id in (r.question_id, r.swapped_from))
    order by random() limit 1`;
  if (fresh) return fresh.id;
  // Only reachable if the bank is smaller than 180 days of rounds: take the one asked longest ago.
  const [oldest] = await sql<{ id: string }[]>`
    select q.id from questions q
    left join rounds r on r.group_id = ${groupId} and q.id in (r.question_id, r.swapped_from)
    where q.active
    group by q.id order by max(r.created_at) asc nulls first limit 1`;
  if (!oldest) throw new Error("The question bank is empty. Run `node scripts/seed.mjs`.");
  return oldest.id;
}
