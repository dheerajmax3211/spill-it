// Loads the question bank and a demo group. Safe to run again.
//   node scripts/seed.mjs                  question bank and demo group
//   node scripts/seed.mjs --questions-only for a real deployment
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { readEnvFile } from "./env.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const url = process.env.DATABASE_URL ?? readEnvFile(`${root}.env.local`).DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Run `pnpm dev` once, or export it.");
  process.exit(1);
}

const questions = JSON.parse(readFileSync(`${root}supabase/seed/questions.json`, "utf8"));
// No prepared statements, so a hosted project's pooler address works too.
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

const DEMO_NAME = "Demo group";

try {
  await sql.begin(async (tx) => {
    for (const q of questions) {
      await tx`
        insert into questions (category, text_second, text_third, options)
        values (${q.category}, ${q.text_second}, ${q.text_third}, ${q.options})
        on conflict (text_second) do update
          set category = excluded.category, text_third = excluded.text_third, options = excluded.options,
              active = true`;
    }
    // A question dropped or reworded in the file is no longer asked. Past rounds keep theirs.
    await tx`update questions set active = false where not (text_second = any(${questions.map((q) => q.text_second)}))`;
  });
  const [{ count }] = await sql`select count(*)::int as count from questions where active`;
  console.log(`Questions: ${count}`);

  if (!process.argv.includes("--questions-only")) await seedDemoGroup();
} finally {
  await sql.end();
}

async function seedDemoGroup() {
  const [existing] = await sql`select invite_token from groups where name = ${DEMO_NAME}`;
  if (existing) {
    console.log(`Demo group already there: /g/${existing.invite_token}`);
    return;
  }
  const token = randomBytes(18).toString("base64url");
  const day = 86_400_000;
  const now = Date.now();
  const ago = (days, hours = 0) => new Date(now - days * day + hours * 3_600_000);
  const dayOf = (date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);

  await sql.begin(async (tx) => {
    const people = [
      ["Priya", "record", "bun"],
      ["Arjun", "good", "glasses"],
      ["Riya", "info", "curls"],
      ["Sam", "peach", "cap"],
    ];
    const players = [];
    for (const [name, colour, accessory] of people) {
      const [row] = await tx`
        insert into players (display_name, colour, accessory, adult_confirmed_at)
        values (${name}, ${colour}, ${accessory}, ${ago(5)}) returning id`;
      players.push(row.id);
    }
    const [group] = await tx`
      insert into groups (name, host_id, timezone, invite_token, streak, best_streak, created_at)
      values (${DEMO_NAME}, ${players[0]}, 'Asia/Kolkata', ${token}, 3, 3, ${ago(5)}) returning id`;
    for (const [i, id] of players.entries()) {
      await tx`
        insert into memberships (group_id, player_id, joined_at, last_turn_at)
        values (${group.id}, ${id}, ${ago(5, i)}, ${ago(4 - i)})`;
    }
    const picked = await tx`select id from questions where active order by text_second limit 4`;
    const answers = ["Definitely the first one", "Easy, I do this every week", "Ask anyone who knows me", "No contest"];
    // The host's teaser, then one finished round for each of the last three days.
    for (let i = 0; i < 4; i++) {
      const teaser = i === 0;
      const when = ago(4 - i);
      const [round] = await tx`
        insert into rounds (group_id, kind, day, question_id, spotlight_id, opens_at, reveals_at, finished_at, outcome, created_at)
        values (${group.id}, ${teaser ? "teaser" : "daily"}, ${teaser ? null : dayOf(when)}, ${picked[i].id}, ${players[i]},
                ${ago(5 - i)}, ${teaser ? null : when}, ${teaser ? null : when}, ${teaser ? null : "revealed"}, ${ago(5 - i)})
        returning id`;
      await tx`
        insert into answers (round_id, choice, text, created_at)
        values (${round.id}, ${i % 4}, ${answers[i]}, ${ago(5 - i)})`;
      if (teaser) continue;
      for (const [j, id] of players.entries()) {
        if (j === i) continue;
        await tx`
          insert into guesses (round_id, player_id, choice, created_at)
          values (${round.id}, ${id}, ${(i + j) % 4}, ${ago(4 - i, -1)})`;
      }
    }
  });
  console.log(`Demo group created: /g/${token}`);
}
