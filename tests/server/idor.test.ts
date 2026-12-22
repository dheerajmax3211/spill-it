// X6: every route, tried with another group's ids. The table below must name every route file.
import { readdirSync, readFileSync } from "node:fs";
import { join as path } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ROOT } from "./config";
import {
  Browser, type Game, type Reply, groupOf, guess, ist, ok, resetClock, round, setNow, sql, today, uploadAudio,
} from "./helpers";
import { tone } from "./tone";

let victim: Game;
let other: Game;
let ids: { group: string; member: string; host: string; finished: string; open: string; question: string; media: string; author: string };

beforeAll(async () => {
  await setNow(ist("2032-02-02T10:00:00"));
  victim = await groupOf(3);
  other = await groupOf(3);
  // One finished round with a recording, and one open round.
  const first = await round(victim);
  const media = ok((await uploadAudio(first.spotlight, tone(2), "audio/webm")).complete).mediaId;
  ok(await guess(victim, first.others[0]!, 0));
  ok(await guess(victim, first.others[1]!, 0));
  ok(await first.spotlight.post(`/api/rounds/${first.current.roundId}/answer`, { questionId: first.current.question.id, choice: 0, mediaId: media }));
  await setNow(ist("2032-02-03T09:00:00"));
  const open = (await today(victim)).current!;
  ids = {
    group: victim.groupId,
    member: victim.players[1]!.playerId,
    host: victim.host.playerId,
    finished: first.current.roundId,
    author: first.spotlight.playerId,
    open: open.roundId,
    question: open.question.id,
    media,
  };
  for (const player of victim.players.slice(1)) {
    ok(await player.patch("/api/me", { birthDay: 10, birthMonth: 2 }));
  }
});

afterAll(resetClock);

/** Route file → method → an attempt by an outsider on the victim's ids, and the statuses allowed. */
type Attempt = [method: string, file: string, url: () => string, body: (() => unknown) | null, allowed: number[]];

const ATTEMPTS: Attempt[] = [
  ["GET", "groups/[id]/today", () => `/api/groups/${ids.group}/today`, null, [404]],
  ["GET", "groups/[id]/story", () => `/api/groups/${ids.group}/story`, null, [404]],
  ["GET", "groups/[id]/birthdays", () => `/api/groups/${ids.group}/birthdays`, null, [404]],
  ["GET", "groups/[id]/birthdays/[playerId]/reminder.ics", () => `/api/groups/${ids.group}/birthdays/${ids.member}/reminder.ics`, null, [404]],
  ["GET", "groups/[id]/birthdays/[playerId]/reminder.ics", () => `/api/groups/${other.groupId}/birthdays/${ids.member}/reminder.ics`, null, [404]],
  ["PATCH", "groups/[id]", () => `/api/groups/${ids.group}`, () => ({ name: "Taken over", revealHour: 18 }), [404]],
  ["POST", "groups/[id]/leave", () => `/api/groups/${ids.group}/leave`, null, [404]],
  ["POST", "groups/[id]/gift-requests", () => `/api/groups/${ids.group}/gift-requests`, () => ({ forPlayerId: ids.member }), [404]],
  ["POST", "groups/[id]/gift-requests", () => `/api/groups/${other.groupId}/gift-requests`, () => ({ forPlayerId: ids.member }), [404]],
  ["POST", "groups/[id]/new-link", () => `/api/groups/${ids.group}/new-link`, null, [404]],
  ["DELETE", "groups/[id]/members/[playerId]", () => `/api/groups/${ids.group}/members/${ids.member}`, null, [404]],
  ["DELETE", "groups/[id]/members/[playerId]", () => `/api/groups/${other.groupId}/members/${ids.member}`, null, [404]],
  ["POST", "groups/[id]/members/[playerId]/seat-link", () => `/api/groups/${ids.group}/members/${ids.member}/seat-link`, null, [404]],
  ["POST", "groups/[id]/members/[playerId]/seat-link", () => `/api/groups/${other.groupId}/members/${ids.member}/seat-link`, null, [404]],
  ["DELETE", "media/[id]", () => `/api/media/${ids.media}`, null, [404]],
  ["POST", "media/[id]/complete", () => `/api/media/${ids.media}/complete`, null, [404]],
  ["POST", "rounds/[id]/swap", () => `/api/rounds/${ids.open}/swap`, null, [404]],
  ["POST", "rounds/[id]/answer", () => `/api/rounds/${ids.open}/answer`, () => ({ questionId: ids.question, choice: 0, text: "not mine" }), [404]],
  ["POST", "rounds/[id]/guess", () => `/api/rounds/${ids.open}/guess`, () => ({ questionId: ids.question, choice: 0 }), [404]],
  ["POST", "rounds/[id]/posted", () => `/api/rounds/${ids.finished}/posted`, () => ({ kind: "reveal" }), [404]],
  ["GET", "rounds/[id]/card.png", () => `/api/rounds/${ids.finished}/card.png`, null, [404]],
  ["POST", "rounds/[id]/report", () => `/api/rounds/${ids.finished}/report`, null, [404]],
  ["DELETE", "rounds/[id]/clip", () => `/api/rounds/${ids.finished}/clip`, null, [404]],
];

/** Routes that take no id of anyone's: what guards each, and where that is tested. */
const NOT_ID_BASED: Record<string, string> = {
  "g/[token]": "the token is the permission (access.test.ts, limits.test.ts)",
  "g/[token]/teaser-guess": "the token is the permission",
  "g/[token]/join": "the token is the permission; forged receipts below",
  "og/[token]": "the token is the permission",
  "seat/[token]": "the token is the permission (seats.test.ts)",
  events: "tested below",
  groups: "acts on the session only",
  me: "acts on the session only",
  "me/recordings": "acts on the session only",
  "me/email": "takes an address and only removes a login that has no seat (email.test.ts)",
  media: "acts on the session only",
  "test/clock": "development only (security.test.ts)",
};

function routeFiles(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? routeFiles(path(dir, entry.name), prefix ? `${prefix}/${entry.name}` : entry.name)
      : entry.name === "route.ts"
        ? [prefix]
        : [],
  );
}

/** A picture of the victim group, to show nothing changed. */
async function snapshot() {
  const groupId = ids.group;
  return {
    group: await sql`select * from groups where id = ${groupId}`,
    members: await sql`select * from memberships where group_id = ${groupId} order by player_id`,
    rounds: await sql`select * from rounds where group_id = ${groupId} order by id`,
    answers: await sql`select a.* from answers a join rounds r on r.id = a.round_id where r.group_id = ${groupId} order by 1`,
    guesses: await sql`select g.* from guesses g join rounds r on r.id = g.round_id where r.group_id = ${groupId} order by 1, 2`,
    media: await sql`select * from media where id = ${ids.media}`,
    gifts: await sql`select * from gift_requests where group_id = ${groupId}`,
    seats: await sql`select * from seat_links where group_id = ${groupId}`,
    reports: await sql`select * from reports where round_id in (select id from rounds where group_id = ${groupId})`,
  };
}

describe("X6: another group's ids", () => {
  it("covers every route and method the app has", () => {
    const api = path(ROOT, "src/app/api");
    const files = routeFiles(api).sort();
    const covered = new Set([...ATTEMPTS.map((a) => a[1]), ...Object.keys(NOT_ID_BASED)]);
    expect(files.filter((f) => !covered.has(f))).toEqual([]);
    for (const file of files.filter((f) => !(f in NOT_ID_BASED))) {
      const methods = [...readFileSync(path(api, file, "route.ts"), "utf8").matchAll(/export const (GET|POST|PATCH|DELETE|PUT)\b/g)];
      for (const [, method] of methods) {
        expect(ATTEMPTS.some((a) => a[0] === method && a[1] === file), `${method} ${file}`).toBe(true);
      }
    }
  });

  it("another group's host is refused everywhere and changes nothing", async () => {
    const before = await snapshot();
    for (const [method, file, url, body, allowed] of ATTEMPTS) {
      const reply: Reply = await other.host.request(method, url(), body?.());
      expect(allowed, `${method} ${file} → ${reply.status}`).toContain(reply.status);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("a signed-in stranger with no player, and no session at all, are refused too", async () => {
    const before = await snapshot();
    const stranger = await Browser.signedIn();
    for (const who of [stranger, new Browser()]) {
      for (const [method, file, url, body] of ATTEMPTS) {
        const reply = await who.request(method, url(), body?.());
        expect(reply.status, `${method} ${file}`).toBe(401);
      }
    }
    expect(await snapshot()).toEqual(before);
  });

  it("a member who is not the host cannot use host actions (403)", async () => {
    // Not the host, and not the author of the finished round, who may remove their own answer.
    const [member, another] = victim.players.slice(1).filter((p) => p.playerId !== ids.author);
    const target = another?.playerId ?? ids.author;
    const before = await snapshot();
    for (const [method, url, body] of [
      ["PATCH", `/api/groups/${ids.group}`, { name: "Mine now" }],
      ["POST", `/api/groups/${ids.group}/new-link`, undefined],
      ["DELETE", `/api/groups/${ids.group}/members/${target}`, undefined],
      ["POST", `/api/groups/${ids.group}/members/${target}/seat-link`, undefined],
      ["DELETE", `/api/rounds/${ids.finished}/clip`, undefined],
    ] as const) {
      expect((await member!.request(method, url, body)).status, `${method} ${url}`).toBe(403);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("a player id in the body is ignored: the player is the session", async () => {
    const attacker = other.players[1]!;
    ok(await attacker.patch("/api/me", { name: "Attacker", playerId: ids.host, id: ids.host }));
    expect((await sql`select display_name from players where id = ${ids.host}`)[0]!.displayName).toBe("Priya");
    const theirs = (await today(other)).current!;
    if (theirs.spotlight.id !== attacker.playerId) {
      ok(await attacker.post(`/api/rounds/${theirs.roundId}/guess`, { questionId: theirs.question.id, choice: 1, playerId: ids.host }));
      const rows = await sql`select player_id from guesses where round_id = ${theirs.roundId}`;
      expect(rows.map((r) => r.playerId)).toEqual([attacker.playerId]);
    }
  });

  it("another group's recording cannot be attached to an answer", async () => {
    const theirs = await round(other);
    const reply = await theirs.spotlight.post(`/api/rounds/${theirs.current.roundId}/answer`, {
      questionId: theirs.current.question.id, choice: 0, mediaId: ids.media,
    });
    expect(reply.status).toBe(400);
    expect(reply.body.error.code).toBe("BAD_AUDIO");
  });

  it("garbage ids are 404, not errors", async () => {
    for (const bad of ["not-a-uuid", "1' or '1'='1", "00000000-0000-0000-0000-000000000000"]) {
      expect((await other.host.get(`/api/groups/${encodeURIComponent(bad)}/today`)).status).toBe(404);
      expect((await other.host.post(`/api/rounds/${encodeURIComponent(bad)}/report`)).status).toBe(404);
    }
  });

  it("an outsider's event cannot be counted against a group by its id", async () => {
    const visitorId = `idor-${Date.now()}`;
    ok(await other.host.post("/api/events", { name: "poke_tapped", groupId: ids.group, visitorId }));
    const [event] = await sql`select group_id from events where props->>'visitorId' = ${visitorId}`;
    expect(event!.groupId).toBeNull();
  });
});

describe("O9: teaser receipts", () => {
  it("refuses a forged, altered or borrowed receipt and joins nobody", async () => {
    const visitor = new Browser();
    const real = ok(await visitor.post(`/api/g/${victim.token}/teaser-guess`, { choice: 2 })).receipt as string;
    const borrowed = ok(await visitor.post(`/api/g/${other.token}/teaser-guess`, { choice: 2 })).receipt as string;
    const [payload, signature] = real.split(".") as [string, string];
    const altered = Buffer.from(Buffer.from(payload, "base64url").toString().replace(",2,", ",1,")).toString("base64url");
    const forged = [
      "nonsense",
      `${payload}.`,
      `${altered}.${signature}`,
      `${payload}.${signature.slice(0, -2)}AA`,
      borrowed,
    ];
    const joiner = await Browser.signedIn();
    const before = await snapshot();
    for (const receipt of forged) {
      const reply = await joiner.post(`/api/g/${victim.token}/join`, { name: "Sam", colour: "lime", accessory: "cap", adult: true, receipt });
      expect([reply.status, reply.body.error.code], receipt).toEqual([400, "INVALID_RECEIPT"]);
    }
    expect(await snapshot()).toEqual(before);

    // The real one keeps the guess.
    const joined = ok(await joiner.post(`/api/g/${victim.token}/join`, { name: "Sam", colour: "lime", accessory: "cap", adult: true, receipt: real }));
    const [kept] = await sql`
      select g.choice from guesses g join rounds r on r.id = g.round_id
      where r.group_id = ${ids.group} and r.kind = 'teaser' and g.player_id = ${joined.player.id}`;
    expect(kept!.choice).toBe(2);
  });
});
