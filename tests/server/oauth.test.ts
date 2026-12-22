// Google sign-in (DESIGN §6): save a seat with it, come back with it, and never lose or swap a
// seat without being asked. The provider is a stand-in; Auth and the app are the real ones.
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { MeResult } from "@/contract/api";
import { Browser, groupOf, ist, ok, resetClock, setNow, sql } from "./helpers";
import { approve, begin, newAccount, startProvider, trip, type Account } from "./oauth-provider";

let provider: Server;
beforeAll(async () => {
  provider = await startProvider();
  await setNow(ist("2039-02-07T10:00:00"));
});
afterAll(async () => {
  provider.close();
  await resetClock();
});

const me = async (browser: Browser) => ok(await browser.get<MeResult>("/api/me")).player;
const logins = async (email: string) => (await sql`select id from auth.users where email = ${email}`).length;
const landed = (result: { status: number; to: URL }) => [result.status, result.to.pathname, result.to.searchParams.get("google")];

/** Two seats in one group, the second one saved under a fresh provider account. */
async function savedSeat() {
  const game = await groupOf(3);
  const player = game.players[1]!;
  const account = newAccount();
  expect(landed(await trip(player, "save", account))).toEqual([307, "/me/account", "done"]);
  return { game, player, account };
}

describe("Google sign-in", () => {
  it("saves this seat under the account and shows the address", async () => {
    const game = await groupOf(3);
    const player = game.players[1]!;
    const account = newAccount();
    const spare = await player.authUserId();
    const [before] = await sql`select created_at from identities where auth_user_id = ${spare}`;

    expect(landed(await trip(player, "save", account))).toEqual([307, "/me/account", "done"]);
    expect(await me(player)).toMatchObject({ id: player.playerId, email: account.email });
    // The seat's age moves with it (S13, S17), and the anonymous login is gone.
    const [after] = await sql`select created_at from identities where auth_user_id = ${await player.authUserId()}`;
    expect(after!.createdAt).toEqual(before!.createdAt);
    expect(await sql`select 1 from auth.users where id = ${spare}`).toHaveLength(0);
  });

  it("keeps an emailed login working when the seat is also saved under Google", async () => {
    const game = await groupOf(3);
    const player = game.players[1]!;
    const emailed = await player.authUserId();
    await sql`update auth.users set email = ${`first-${Date.now()}@example.com`}, email_confirmed_at = now(), is_anonymous = false
              where id = ${emailed}`;

    expect(landed(await trip(player, "save", newAccount()))).toEqual([307, "/me/account", "done"]);
    expect(await sql`select 1 from identities where auth_user_id = ${emailed} and player_id = ${player.playerId}`).toHaveLength(1);
  });

  it("brings the same seat back on another browser", async () => {
    const { player, account } = await savedSeat();
    const laptop = new Browser();

    expect(landed(await trip(laptop, "sign-in", account))).toEqual([307, "/me/account", "done"]);
    expect(await me(laptop)).toMatchObject({ id: player.playerId });
  });

  it("says there is no seat, signs nobody in, and keeps the account free to use later", async () => {
    const stranger = new Browser();
    const account = newAccount();

    expect(landed(await trip(stranger, "sign-in", account))).toEqual([307, "/me/account", "none"]);
    expect(await me(stranger)).toBeNull();
    expect(await logins(account.email)).toBe(0);

    // The same person joins afterwards and saves their new seat with it.
    const game = await groupOf(3);
    expect(landed(await trip(game.players[2]!, "save", account))).toEqual([307, "/me/account", "done"]);
  });

  it("does not move a browser to another seat when saving finds the account taken", async () => {
    const { game, player, account } = await savedSeat();
    const other = game.players[2]!;
    const before = await other.authUserId();

    expect(landed(await trip(other, "save", account))).toEqual([307, "/me/account", "taken"]);
    expect(await other.authUserId()).toBe(before);
    expect(await me(other)).toMatchObject({ id: other.playerId, email: null });
    expect(await me(player)).toMatchObject({ id: player.playerId, email: account.email });
  });

  it("switches to the saved seat when the player asks to", async () => {
    const { game, player, account } = await savedSeat();
    const other = game.players[2]!;

    expect(landed(await trip(other, "sign-in", account))).toEqual([307, "/me/account", "done"]);
    expect(await me(other)).toMatchObject({ id: player.playerId });
  });

  it("keeps the current seat when the account switched to has none", async () => {
    const game = await groupOf(3);
    const player = game.players[1]!;
    const before = await player.authUserId();

    expect(landed(await trip(player, "sign-in", newAccount()))).toEqual([307, "/me/account", "none"]);
    expect(await player.authUserId()).toBe(before);
    expect(await me(player)).toMatchObject({ id: player.playerId });
  });

  it("finds a seat saved with an email code under the same address", async () => {
    const game = await groupOf(3);
    const player = game.players[1]!;
    const email = `both-${Date.now()}@example.com`;
    // As after a confirmed email code (email.test.ts covers the code itself).
    await sql`update auth.users set email = ${email}, email_confirmed_at = now(), is_anonymous = false
              where id = ${await player.authUserId()}`;

    const seated = game.players[2]!;
    const seatedBefore = await seated.authUserId();
    expect(landed(await trip(seated, "save", newAccount(email)))).toEqual([307, "/me/account", "taken"]);
    expect(await seated.authUserId()).toBe(seatedBefore);

    const laptop = new Browser();
    expect(landed(await trip(laptop, "sign-in", newAccount(email)))).toEqual([307, "/me/account", "done"]);
    expect(await me(laptop)).toMatchObject({ id: player.playerId });
  });

  it("forgets the sign-in when the account is deleted", async () => {
    const { player, account } = await savedSeat();
    ok(await player.del("/api/me", { confirm: "DELETE" }));

    expect(landed(await trip(new Browser(), "sign-in", account))).toEqual([307, "/me/account", "none"]);
  });
});

describe("S20: an address sent to someone else gives the sender nothing", () => {
  it("has account linking switched off at Auth", async () => {
    const game = await groupOf(3);
    const { error } = await game.players[1]!.supabase.auth.linkIdentity({ provider: "gitlab", options: { skipBrowserRedirect: true } });
    expect(error?.code).toBe("manual_linking_disabled");
  });

  it("when the other person says yes to a saving address", async () => {
    const attacker = (await groupOf(3)).host;
    const victim = (await groupOf(3)).host;
    const account = newAccount();

    const back = await approve(await begin(attacker, "save"), account);
    const reply = await victim.get(back);
    expect(new URL(reply.headers.get("location")!, back).searchParams.get("google")).toBe("failed");
    expect(await me(attacker)).toMatchObject({ id: attacker.playerId, email: null });

    // The account is still the victim's to use.
    expect(landed(await trip(victim, "save", account))).toEqual([307, "/me/account", "done"]);
    expect(await me(victim)).toMatchObject({ id: victim.playerId, email: account.email });
  });
});

describe("S21: a login that has just got a seat is not deleted", () => {
  /** A login holding the account and no seat: the trip was never finished. */
  async function seatless(account: Account): Promise<string> {
    await approve(await begin(new Browser(), "sign-in"), account);
    const [user] = await sql`select id from auth.users where email = ${account.email}`;
    return user!.id as string;
  }

  it("waits for a join in flight, then keeps the login and its seat", async () => {
    const game = await groupOf(3);
    const account = newAccount();
    const userId = await seatless(account);
    const [seat] = await sql`select player_id from identities where auth_user_id = ${await game.players[2]!.authUserId()}`;

    const signing = new Browser();
    let result: Awaited<ReturnType<typeof trip>> | undefined;
    await sql.begin(async (tx) => {
      // The seat is written but not yet committed when the sign-in looks for it.
      await tx`insert into identities (auth_user_id, player_id, created_at) values (${userId}, ${seat!.playerId}, now())`;
      void trip(signing, "sign-in", account).then((r) => (result = r));
      await new Promise((r) => setTimeout(r, 1500));
    });
    await vi.waitFor(() => expect(result).toBeDefined(), { timeout: 20_000 });

    expect(landed(result!)).toEqual([307, "/me/account", "done"]);
    expect(await sql`select 1 from identities where auth_user_id = ${userId}`).toHaveLength(1);
  });
});

describe("S6, S22: saving never moves a browser to another seat", () => {
  it("treats a trip that does not say it is switching as saving", async () => {
    const { game, player, account } = await savedSeat();
    const other = game.players[2]!;
    const url = await begin(other, "save");
    other.setCookie("google_switch", "");

    const back = await approve(url, account);
    expect(new URL((await other.get(back)).headers.get("location")!, back).searchParams.get("google")).toBe("taken");
    expect(await me(other)).toMatchObject({ id: other.playerId });
    expect(await me(player)).toMatchObject({ id: player.playerId });
  });

  it("when another browser saves the same account at the same moment", async () => {
    const game = await groupOf(3);
    const [first, second] = [game.players[1]!, game.players[2]!];
    const account = newAccount();
    await approve(await begin(new Browser(), "sign-in"), account);
    const [user] = await sql`select id from auth.users where email = ${account.email}`;

    let result: Awaited<ReturnType<typeof trip>> | undefined;
    await sql.begin(async (tx) => {
      // The other browser's save is written but not yet committed when this one looks.
      await tx`insert into identities (auth_user_id, player_id, created_at) values (${user!.id}, ${second.playerId}, now())`;
      void trip(first, "save", account).then((r) => (result = r));
      await new Promise((r) => setTimeout(r, 1500));
    });
    await vi.waitFor(() => expect(result).toBeDefined(), { timeout: 20_000 });

    expect(landed(result!)).toEqual([307, "/me/account", "taken"]);
    expect(await me(first)).toMatchObject({ id: first.playerId });
  });
});

describe("S24: deleting an account takes a login that is being saved to it", () => {
  it("waits for the save, then removes that login too", async () => {
    const game = await groupOf(3);
    const player = game.players[1]!;
    const account = newAccount();
    await approve(await begin(new Browser(), "sign-in"), account);
    const [user] = await sql`select id from auth.users where email = ${account.email}`;

    let status: number | undefined;
    await sql.begin(async (tx) => {
      // As `attach` does it: the player's row first, then the login.
      await tx`select 1 from players where id = ${player.playerId} for no key update`;
      await tx`insert into identities (auth_user_id, player_id, created_at) values (${user!.id}, ${player.playerId}, now())`;
      void player.del("/api/me", { confirm: "DELETE" }).then((r) => (status = r.status));
      await new Promise((r) => setTimeout(r, 1500));
    });
    await vi.waitFor(() => expect(status).toBe(200), { timeout: 20_000 });

    expect(await logins(account.email)).toBe(0);
  });
});

describe("S21: a join that loses to the removal of its login", () => {
  it("is told to sign in again, not that the server failed", async () => {
    const game = await groupOf(3);
    const late = await Browser.signedIn();
    const userId = await late.authUserId();

    let reply: Awaited<ReturnType<Browser["post"]>> | undefined;
    await sql.begin(async (tx) => {
      await tx`select 1 from auth.users where id = ${userId} for update`;
      void late.post(`/api/g/${game.token}/join`, { name: "Late", colour: "lime", accessory: "cap", adult: true }).then((r) => (reply = r));
      await new Promise((r) => setTimeout(r, 1500));
      await tx`delete from auth.users where id = ${userId}`;
    });
    await vi.waitFor(() => expect(reply).toBeDefined(), { timeout: 20_000 });

    expect(reply!.status).toBe(401);
  });
});

describe("S25: a login removed while it is being saved", () => {
  it("leaves the seat where it was, with no server error", async () => {
    const game = await groupOf(3);
    const player = game.players[1]!;
    const account = newAccount();

    let result: Awaited<ReturnType<typeof trip>> | undefined;
    await sql.begin(async (tx) => {
      await tx`select 1 from players where id = ${player.playerId} for no key update`;
      void trip(player, "save", account).then((r) => (result = r));
      await new Promise((r) => setTimeout(r, 2500));
      await tx`delete from auth.users where email = ${account.email}`;
    });
    await vi.waitFor(() => expect(result).toBeDefined(), { timeout: 20_000 });

    expect(landed(result!)).toEqual([307, "/me/account", "failed"]);
    expect(await me(player)).toMatchObject({ id: player.playerId, email: null });
  });
});

describe("the way back from the provider", () => {
  it("is refused in a browser that did not start it", async () => {
    const back = await approve(await begin(new Browser(), "sign-in"), newAccount());
    const victim = new Browser();

    const reply = await victim.get(back);
    expect(new URL(reply.headers.get("location")!, back).searchParams.get("google")).toBe("failed");
    expect(await me(victim)).toBeNull();
  });

  it.each([
    ["/auth/callback", "failed"],
    ["/auth/callback?code=nonsense", "failed"],
    ["/auth/callback?error=access_denied&error_code=access_denied", "cancelled"],
    ["/auth/callback?error=server_error&error_code=unexpected_failure", "failed"],
  ])("answers %s with %s and changes nothing", async (path, outcome) => {
    const game = await groupOf(3);
    const player = game.players[1]!;
    const before = await player.authUserId();

    const reply = await player.get(path);
    const to = new URL(reply.headers.get("location")!, "http://localhost:3100");
    expect([to.host, to.pathname, to.searchParams.get("google")]).toEqual(["localhost:3100", "/me/account", outcome]);
    expect(await player.authUserId()).toBe(before);
  });

  it("never sends the browser anywhere the address asks for", async () => {
    const reply = await new Browser().get("/auth/callback?next=https://evil.example/&redirect_to=https://evil.example/");
    expect(new URL(reply.headers.get("location")!, "http://localhost:3100").host).toBe("localhost:3100");
  });
});
