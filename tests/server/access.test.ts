// X1, X2, X4, X5: what a real signed-in user's own token and requests can reach.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LinkInfo, Story, TodayView } from "@/contract/api";
import { testEnv } from "./config";
import {
  Browser, type Game, createGroup, errorOf, groupOf, guess, ist, join, ok, resetClock, round, setNow, sql, today, uploadAudio,
} from "./helpers";
import { tone } from "./tone";

const url = testEnv.NEXT_PUBLIC_SUPABASE_URL!;
const key = testEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

let game: Game;
let mediaId: string;
let storagePath: string;
const SECRET = "the-secret-typed-answer";

/** A client holding one member's own access token, as a hostile script in their browser would. */
async function clientFor(browser: Browser): Promise<SupabaseClient> {
  const token = await browser.token();
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function tables(): Promise<string[]> {
  const rows = await sql<{ tablename: string }[]>`select tablename from pg_tables where schemaname = 'public'`;
  return rows.map((r) => r.tablename);
}

beforeAll(async () => {
  await setNow(ist("2032-01-05T10:00:00"));
  game = await groupOf(3);
  const { current, spotlight } = await round(game);
  const uploaded = await uploadAudio(spotlight, tone(2), "audio/webm;codecs=opus");
  mediaId = ok(uploaded.complete).mediaId;
  ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice: 3, mediaId }));
  storagePath = (await sql`select storage_path from media where id = ${mediaId}`)[0]!.storagePath;
});

afterAll(resetClock);

describe("X1: row level security", () => {
  it("is on for every table, with no policies and no grants for browser roles", async () => {
    const names = await tables();
    expect(names.length).toBeGreaterThanOrEqual(14);
    const unprotected = await sql`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`;
    expect(unprotected).toHaveLength(0);
    expect(await sql`select policyname from pg_policies where schemaname in ('public', 'storage')`).toHaveLength(0);
    const grants = await sql`
      select table_name, grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')`;
    expect(grants).toHaveLength(0);
  });

  it("a real member's token reads and writes nothing in any table", async () => {
    const client = await clientFor(game.host);
    const anonymous = createClient(url, key, { auth: { persistSession: false } });
    for (const table of await tables()) {
      for (const who of [client, anonymous]) {
        const read = await who.from(table).select("*");
        expect(read.data ?? [], `read ${table}`).toHaveLength(0);
        expect(read.error?.code, `read ${table}`).toBe("42501");
        const inserted = await who.from(table).insert({} as never).select();
        expect(inserted.error?.code, `insert ${table}`).toBe("42501");
      }
    }
    // Updates and deletes too, on the tables that matter most.
    for (const [table, patch] of [["rounds", { outcome: "revealed" }], ["groups", { streak: 99 }], ["players", { display_name: "x" }]] as const) {
      expect((await client.from(table).update(patch as never).not("id", "is", null)).error?.code).toBe("42501");
      expect((await client.from(table).delete().not("id", "is", null)).error?.code).toBe("42501");
    }
    expect((await sql`select streak from groups where id = ${game.groupId}`)[0]!.streak).toBe(0);
  });
});

describe("X2: storage is private", () => {
  it("a member's token cannot list, download, sign, overwrite or delete recordings", async () => {
    const { spotlight } = await round(game);
    for (const who of [spotlight, game.host]) {
      const bucket = (await clientFor(who)).storage.from("audio");
      for (const folder of ["", "clips", "raw"]) expect((await bucket.list(folder)).data ?? []).toHaveLength(0);
      expect((await bucket.download(storagePath)).error).toBeTruthy();
      expect((await bucket.createSignedUrl(storagePath, 60)).error).toBeTruthy();
      expect((await bucket.upload("clips/mine.m4a", new Blob(["x"], { type: "audio/mp4" }))).error).toBeTruthy();
      expect((await bucket.upload(storagePath, new Blob(["x"], { type: "audio/mp4" }), { upsert: true })).error).toBeTruthy();
      await bucket.remove([storagePath]);
    }
    const [object] = await sql`select 1 from storage.objects where bucket_id = 'audio' and name = ${storagePath}`;
    expect(object).toBeTruthy();
    expect((await fetch(`${url}/storage/v1/object/public/audio/${storagePath}`)).status).not.toBe(200);
  });

  it("audio is reached only by a signed URL that lasts 10 minutes", async () => {
    const { spotlight } = await round(game);
    const mine = (await today(game, spotlight)).current!.myAnswer!.audio!;
    const signed = new URL(mine.url);
    const claims = JSON.parse(Buffer.from(signed.searchParams.get("token")!.split(".")[1]!, "base64url").toString());
    expect(claims.exp - claims.iat).toBe(600);
    expect((await fetch(mine.url)).status).toBe(200);
    signed.searchParams.set("token", `${signed.searchParams.get("token")}x`);
    expect((await fetch(signed)).status).not.toBe(200);
  });
});

describe("X4: before the reveal only the spotlight gets their pick", () => {
  it("API: nobody else receives the pick, text or recording, or anyone's guess", async () => {
    const { current, spotlight, others } = await round(game);
    ok(await guess(game, others[0]!, 2));

    const owner = await today(game, spotlight);
    expect(owner.current!.myAnswer).toMatchObject({ choice: 3 });

    for (const other of others) {
      const bodies = await Promise.all(
        [
          `/api/groups/${game.groupId}/today`,
          `/api/groups/${game.groupId}/story`,
          `/api/groups/${game.groupId}/birthdays`,
          "/api/groups",
          "/api/me",
          "/api/me/recordings",
          `/api/g/${game.token}`,
        ].map(async (path) => ok(await other.get(path))),
      );
      const all = JSON.stringify(bodies);
      expect(all).not.toContain(mediaId);
      expect(all).not.toContain(storagePath);
      expect(all).not.toContain("/clips/");
      const view = bodies[0] as TodayView;
      expect(view.current!.myAnswer).toBeNull();
      expect(view.current!.guessedPlayerIds).toEqual([others[0]!.playerId]);
      if (other !== others[0]) expect(view.current!.myGuess).toBeNull();
      expect((bodies[1] as Story).items.map((i) => i.roundId)).not.toContain(current.roundId);
      // The result card does not exist before the reveal, and the round cannot be reported or altered.
      expect((await other.get(`/api/rounds/${current.roundId}/card.png`)).status).toBe(404);
      expect(errorOf(await other.post(`/api/rounds/${current.roundId}/report`))).toEqual([404, "NOT_FOUND"]);
    }

    // The link preview and its picture carry no answer either.
    const info = ok(await new Browser().get<LinkInfo>(`/api/g/${game.token}`));
    expect(JSON.stringify(info)).not.toContain(mediaId);
  });

  it("API: someone else's recording cannot be fetched, finished or deleted by id", async () => {
    const { others } = await round(game);
    expect(errorOf(await others[0]!.post(`/api/media/${mediaId}/complete`))).toEqual([404, "NOT_FOUND"]);
    expect(errorOf(await others[0]!.del(`/api/media/${mediaId}`))).toEqual([404, "NOT_FOUND"]);
  });
});

describe("X5: the teaser answer", () => {
  it("is only given to a member, or in reply to that caller's own teaser guess", async () => {
    const fresh = await createGroup({ answerTeaser: false });
    const spoken = await uploadAudio(fresh.host, tone(2), "audio/webm");
    const clipId = ok(spoken.complete).mediaId;
    const view = await today(fresh);
    ok(await fresh.host.post(`/api/rounds/${fresh.teaserId}/answer`, { questionId: view.teaserPending!.question.id, choice: 1, mediaId: clipId }));

    const outsider = await Browser.signedIn();
    for (const who of [new Browser(), outsider, game.host]) {
      const info = JSON.stringify(ok(await who.get(`/api/g/${fresh.token}`)));
      expect(info).not.toContain("/clips/");
      expect(info).not.toContain(clipId);
      expect(info).not.toContain('"answer"');
      expect(errorOf(await who.get(`/api/groups/${fresh.groupId}/story`))[0]).toBeGreaterThanOrEqual(401);
    }
    const reveal = ok(await outsider.post(`/api/g/${fresh.token}/teaser-guess`, { choice: 0 }));
    expect(reveal).toMatchObject({ answer: 1, correct: false });
    expect((await fetch(reveal.audio.url)).status).toBe(200);

    const member = await join(fresh);
    const story = ok(await member.get<Story>(`/api/groups/${fresh.groupId}/story`));
    expect(story.items[0]).toMatchObject({ answer: 1, mine: false });
    expect(story.items[0]!.audio!.url).toContain("/clips/");
    expect(story.totalClips).toBe(1);
  });
});
