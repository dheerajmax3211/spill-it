// Attacks on Google sign-in, against the build on port 3300 (see attacks.test.ts). The stand-in
// provider needs port 3199. `it.fails` marks an open finding in SECURITY-REVIEW.md.
import type { Server } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MeResult, SeatLinkResult } from "@/contract/api";
import { Browser, groupOf, guess, ok, round, sql, today } from "../server/helpers";
import { approve, begin, newAccount, startProvider, type Account, type Mode } from "../server/oauth-provider";
import { BASE } from "./config";

let provider: Server;
beforeAll(async () => {
  provider = await startProvider();
});
afterAll(() => void provider.close());

/** Auth allows port 3400 as the way back; `land` takes it to the build on 3300. */
const start = (browser: Browser, mode: Mode) => begin(browser, mode, "http://localhost:3400/auth/callback");

async function land(browser: Browser, location: string): Promise<string | null> {
  const { pathname, search } = new URL(location);
  const reply = await browser.get(`${BASE}${pathname}${search}`);
  return new URL(reply.headers.get("location")!, BASE).searchParams.get("google");
}

const trip = async (browser: Browser, mode: Mode, account: Account) => land(browser, await approve(await start(browser, mode), account));
const playerId = async (browser: Browser) => ok(await browser.get<MeResult>("/api/me")).player?.id;

describe("Google sign-in", () => {
  it("S20: a saving address opened by someone else does not tie their account to the sender's seat", async () => {
    const attacker = (await groupOf(1)).host;
    const victim = (await groupOf(1)).host;
    const account = newAccount();
    // Auth refuses to link at all, so the publishable key alone gets the attacker nowhere.
    expect((await attacker.supabase.auth.linkIdentity({ provider: "gitlab", options: { skipBrowserRedirect: true } })).error?.code).toBe(
      "manual_linking_disabled",
    );
    // The attacker sends the address; the victim says yes with their own account.
    expect(await land(victim, await approve(await start(attacker, "save"), account))).toBe("failed");
    expect(await trip(victim, "save", account)).toBe("done");
    expect(await playerId(victim)).toBe(victim.playerId);
  });

  it("a sign-in address opened by someone else signs nobody in", async () => {
    const victim = (await groupOf(1)).host;
    expect(await land(victim, await approve(await start(new Browser(), "sign-in"), newAccount()))).toBe("failed");
    expect(await playerId(victim)).toBe(victim.playerId);
  });

  it("an address signed up with a password first cannot be used to get into the seat", async () => {
    const account = newAccount();
    const password = "attacker-password";
    await new Browser().supabase.auth.signUp({ email: account.email, password });
    const victim = (await groupOf(1)).host;
    expect(await trip(victim, "save", account)).toBe("done");
    expect(await playerId(victim)).toBe(victim.playerId);
    expect((await new Browser().supabase.auth.signInWithPassword({ email: account.email, password })).error).not.toBeNull();
  });

  it("a trip still under way when the account is deleted leaves no way back in", async () => {
    const player = (await groupOf(1)).host;
    const account = newAccount();
    const url = await start(player, "save");
    ok(await player.del("/api/me", { confirm: "DELETE" }));
    // Deleting also clears what this browser needs to finish the trip.
    expect(await land(player, await approve(url, account))).toBe("failed");
    expect(await playerId(player)).toBeUndefined();
    expect(await trip(new Browser(), "sign-in", account)).toBe("none");
  });

  it("S13: saving a claimed seat does not reveal the pick the claim hid", async () => {
    const game = await groupOf(4);
    const guesser = (await round(game)).others.find((p) => p !== game.host)!;
    ok(await guess(game, guesser, 2));
    const link = ok(await game.host.post<SeatLinkResult>(`/api/groups/${game.groupId}/members/${guesser.playerId}/seat-link`));
    const sock = await Browser.signedIn();
    ok(await sock.post(`/api/seat/${link.url.split("/seat/")[1]}`));
    expect(await trip(sock, "save", newAccount())).toBe("done");
    expect((await today(game, sock)).current!.myGuess).toBeNull();
  });

  it("S22: two seats saved with one account at once: neither browser is moved to the other's seat", async () => {
    const [one, two] = [(await groupOf(1)).host, (await groupOf(1)).host];
    const account = newAccount();
    const ways = [await approve(await start(one, "save"), account), await approve(await start(two, "save"), account)];
    // Holding both players makes both trips wait at the same point.
    const calls = await sql.begin(async (tx) => {
      await tx`select 1 from players where id in ${tx([one.playerId, two.playerId])} for update`;
      const landing = [land(one, ways[0]!), land(two, ways[1]!)];
      await sleep(800);
      return { landing };
    });
    await Promise.all(calls.landing);
    expect([await playerId(one), await playerId(two)]).toEqual([one.playerId, two.playerId]);
  });
});
