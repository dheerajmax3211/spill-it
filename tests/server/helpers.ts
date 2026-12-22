import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";
import type {
  CreateGroupResult,
  CreateMediaResult,
  JoinResult,
  TodayView,
} from "@/contract/api";
import { BASE, testEnv } from "./config";

export const sql = postgres(testEnv.DATABASE_URL!, {
  max: 4,
  onnotice: () => {},
  transform: { column: { from: postgres.toCamel } },
  types: { day: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } },
});

// A reply's body is whatever the route sent; tests assert on it directly.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export interface Reply<T = Json> {
  status: number;
  body: T;
  headers: Headers;
  bytes: Buffer;
}

let addresses = 0;
/** A fresh made-up address, so that one test's rate limits never touch another's. */
export function newAddress(): string {
  addresses += 1;
  return `10.${(Date.now() >> 8) % 250}.${Math.floor(addresses / 250) % 250}.${addresses % 250}-${randomUUID().slice(0, 8)}`;
}

/** One browser: its own cookies, its own login, its own address. */
export class Browser {
  private jar = new Map<string, string>();
  readonly ip = newAddress();
  readonly supabase: SupabaseClient;
  playerId = "";
  name = "";

  constructor() {
    this.supabase = this.client();
  }

  /** A client over this browser's cookies. */
  private client(): SupabaseClient {
    return createServerClient(testEnv.NEXT_PUBLIC_SUPABASE_URL!, testEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      cookies: {
        getAll: () => [...this.jar].map(([name, value]) => ({ name, value })),
        setAll: (all) => {
          for (const { name, value } of all) {
            if (value) this.jar.set(name, value);
            else this.jar.delete(name);
          }
        },
      },
    });
  }

  static async signedIn(): Promise<Browser> {
    const browser = new Browser();
    const { error } = await browser.supabase.auth.signInAnonymously();
    if (error) throw error;
    return browser;
  }

  cookie(name: string): string | undefined {
    return this.jar.get(name);
  }

  setCookie(name: string, value: string): void {
    if (value) this.jar.set(name, value);
    else this.jar.delete(name);
  }

  cookieNames(): string[] {
    return [...this.jar.keys()];
  }

  async token(): Promise<string> {
    return (await this.supabase.auth.getSession()).data.session!.access_token;
  }

  /** Who the cookies say this is now. A fresh client: `supabase` remembers what it last wrote itself. */
  async authUserId(): Promise<string> {
    return (await this.client().auth.getSession()).data.session!.user.id;
  }

  async request<T = Json>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply<T>> {
    const response = await fetch(path.startsWith("http") ? path : `${BASE}${path}`, {
      method,
      redirect: "manual",
      headers: {
        Origin: BASE,
        "X-Forwarded-For": this.ip,
        Cookie: [...this.jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; "),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair!.indexOf("=");
      const [name, value] = [pair!.slice(0, at), decodeURIComponent(pair!.slice(at + 1))];
      if (value) this.jar.set(name, value);
      else this.jar.delete(name);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    let parsed: unknown = null;
    if (response.headers.get("content-type")?.includes("json")) parsed = JSON.parse(bytes.toString());
    return { status: response.status, body: parsed as T, headers: response.headers, bytes };
  }

  get = <T = Json>(path: string) => this.request<T>("GET", path);
  post = <T = Json>(path: string, body?: unknown) => this.request<T>("POST", path, body);
  patch = <T = Json>(path: string, body?: unknown) => this.request<T>("PATCH", path, body);
  del = <T = Json>(path: string, body?: unknown) => this.request<T>("DELETE", path, body);
}

/** Fails loudly, with the server's message, when a call that should work does not. */
export function ok<T>(reply: Reply<T>): T {
  if (reply.status !== 200) throw new Error(`${reply.status} ${reply.bytes.toString().slice(0, 500)}`);
  return reply.body;
}

export const errorOf = (reply: Reply): [number, string] => [reply.status, reply.body?.error?.code];

// ---- the test clock ----

const control = new Browser();
export async function setNow(iso: string): Promise<void> {
  ok(await control.post("/api/test/clock", { now: iso }));
}
export async function advance(ms: number): Promise<void> {
  ok(await control.post("/api/test/clock", { advanceMs: ms }));
}
export async function resetClock(): Promise<void> {
  ok(await control.post("/api/test/clock", { reset: true }));
}
/** A wall-clock time in India, the timezone the test groups use. */
export const ist = (dayAndTime: string) => `${dayAndTime}+05:30`;
export const HOUR = 3_600_000;

// ---- building groups ----

export interface Game {
  groupId: string;
  token: string;
  teaserId: string;
  host: Browser;
  /** Everyone, host first, in joining order. */
  players: Browser[];
}

const COLOURS = ["accent", "record", "good", "info", "peach", "sky", "pink", "lime"] as const;
const ACCESSORIES = ["tuft", "bun", "glasses", "curls", "cap", "bow", "headphones", "beanie"] as const;
export const NAMES = ["Priya", "Arjun", "Riya", "Sam", "Meera", "Kabir", "Anya", "Dev"];

export const profile = (i: number) => ({
  name: NAMES[i % NAMES.length]! + (i >= NAMES.length ? ` ${i}` : ""),
  colour: COLOURS[i % 8]!,
  accessory: ACCESSORIES[(i + Math.floor(i / 8)) % 8]!,
  adult: true as const,
});

export async function createGroup(options: { answerTeaser?: boolean } = {}): Promise<Game> {
  const host = await Browser.signedIn();
  host.name = profile(0).name;
  const made = ok(
    await host.post<CreateGroupResult>("/api/groups", {
      ...profile(0),
      groupName: "College idiots",
      timezone: "Asia/Kolkata",
    }),
  );
  if (options.answerTeaser !== false) {
    ok(await host.post(`/api/rounds/${made.teaser.roundId}/answer`, {
      questionId: made.teaser.question.id,
      choice: 2,
      text: "Obviously the third one",
    }));
  }
  host.playerId = ok(await host.get("/api/me")).player.id;
  return { groupId: made.groupId, token: made.token, teaserId: made.teaser.roundId, host, players: [host] };
}

export async function join(game: Game, extra: { receipt?: string; browser?: Browser } = {}): Promise<Browser> {
  const browser = extra.browser ?? (await Browser.signedIn());
  const i = game.players.length;
  const joined = ok(
    await browser.post<JoinResult>(`/api/g/${game.token}/join`, { ...profile(i), receipt: extra.receipt }),
  );
  browser.playerId = joined.player.id;
  browser.name = joined.player.name;
  game.players.push(browser);
  return browser;
}

/** A group of `size`, so with three or more the first daily round is open. */
export async function groupOf(size: number): Promise<Game> {
  const game = await createGroup();
  while (game.players.length < size) await join(game);
  return game;
}

export async function today(game: Game, as: Browser = game.host): Promise<TodayView> {
  return ok(await as.get<TodayView>(`/api/groups/${game.groupId}/today`));
}

export function playerOf(game: Game, playerId: string): Browser {
  const found = game.players.find((p) => p.playerId === playerId);
  if (!found) throw new Error("No such player in this test game.");
  return found;
}

/** The current round with its spotlight's browser and everyone else's. */
export async function round(game: Game) {
  const view = await today(game);
  const current = view.current!;
  const spotlight = playerOf(game, current.spotlight.id);
  return { current, spotlight, others: game.players.filter((p) => p !== spotlight) };
}

export async function answer(game: Game, choice = 1, text = "I always do this"): Promise<void> {
  const { current, spotlight } = await round(game);
  ok(await spotlight.post(`/api/rounds/${current.roundId}/answer`, { questionId: current.question.id, choice, text }));
}

export async function guess(game: Game, who: Browser, choice = 1) {
  const view = await today(game, who);
  const current = view.current!;
  return who.post(`/api/rounds/${current.roundId}/guess`, { questionId: current.question.id, choice });
}

// ---- recordings ----

export async function uploadAudio(who: Browser, bytes: Buffer, contentType: string) {
  const created = ok(await who.post<CreateMediaResult>("/api/media", { contentType, bytes: bytes.length }));
  const put = await fetch(created.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: new Uint8Array(bytes),
  });
  if (!put.ok) throw new Error(`Upload failed: ${put.status} ${await put.text()}`);
  return { mediaId: created.mediaId, complete: await who.post(`/api/media/${created.mediaId}/complete`) };
}
