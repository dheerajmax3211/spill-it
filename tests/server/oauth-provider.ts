// A stand-in for Google. Local Auth is told it is a GitLab server (supabase/config.jsonc), so
// saving and sign-in run through the real Auth server without any real keys.
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { testEnv } from "./config";
import { Browser } from "./helpers";

const PORT = 3199;
const AUTH = testEnv.NEXT_PUBLIC_SUPABASE_URL!;

export interface Account {
  id: number;
  email: string;
}

let accounts = 0;
/** A person with an account at the provider, never seen before. */
export function newAccount(email?: string): Account {
  accounts += 1;
  const id = (Date.now() % 1_000_000_000) * 10 + accounts;
  return { id, email: email ?? `oauth-${id}@example.com` };
}

// Codes carry a secret of this test run, so nothing else can sign in through the stand-in.
const RUN = randomUUID();
const pack = (account: Account) => Buffer.from(JSON.stringify({ ...account, run: RUN })).toString("base64url");
function unpack(code: string): Account | null {
  try {
    const { run, ...account } = JSON.parse(Buffer.from(code, "base64url").toString()) as Account & { run: string };
    return run === RUN ? account : null;
  } catch {
    return null;
  }
}

export async function startProvider(): Promise<Server> {
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const path = new URL(request.url!, "http://provider").pathname;
      const json = (body: unknown) => {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify(body));
      };
      if (path === "/oauth/token") {
        const code = new URLSearchParams(Buffer.concat(chunks).toString()).get("code")!;
        return json({ access_token: code, token_type: "bearer", expires_in: 3600 });
      }
      const bearer = request.headers.authorization?.replace(/^bearer /i, "") ?? "";
      if (path === "/api/v4/user") {
        const account = unpack(bearer);
        if (!account) return void response.writeHead(401).end();
        return json({ ...account, name: "Test Person", confirmed_at: "2020-01-01T00:00:00Z" });
      }
      if (path === "/api/v4/user/emails") return json([]);
      response.writeHead(404);
      response.end();
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, "127.0.0.1", resolve);
  });
  return server;
}

/**
 * The person says yes at the provider. Returns the address Auth sends the browser back to,
 * which is our /auth/callback with either a code or an error.
 */
export async function approve(providerUrl: string, account: Account): Promise<string> {
  let url = new URL(providerUrl);
  if (url.pathname.startsWith("/auth/v1/authorize")) {
    const hop = await fetch(url, { redirect: "manual" });
    url = new URL(hop.headers.get("location")!);
  }
  const back = await fetch(`${AUTH}/auth/v1/callback?code=${pack(account)}&state=${encodeURIComponent(url.searchParams.get("state")!)}`, {
    redirect: "manual",
  });
  const location = back.headers.get("location");
  if (!location) throw new Error(`Auth did not redirect: ${back.status} ${await back.text()}`);
  return location;
}

/** As `startGoogle` does: "save" keeps the seat here, "sign-in" opens the account's own. */
export type Mode = "save" | "sign-in";

/** Starts a trip in this browser and gives the address it is sent to. */
export async function begin(browser: Browser, mode: Mode, redirectTo = `${testEnv.APP_URL}/auth/callback`): Promise<string> {
  browser.setCookie("google_switch", mode === "sign-in" ? "1" : "");
  const { data, error } = await browser.supabase.auth.signInWithOAuth({ provider: "gitlab", options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  return data.url!;
}

/** The whole trip: start in this browser, say yes at the provider, land back on the app. */
export async function trip(browser: Browser, mode: Mode, account: Account) {
  const reply = await browser.get(await approve(await begin(browser, mode), account));
  return { status: reply.status, to: new URL(reply.headers.get("location") ?? "/", testEnv.APP_URL) };
}
