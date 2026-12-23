// Read-only checks of a deployed site (DEPLOY.md §6): pnpm check:live <https-address>
// Exit code: 0 all passed, 1 a check failed, 2 bad input.

const USAGE = "Usage: pnpm check:live <https-address>   (for example https://your-app.vercel.app)";

/** The site's origin, or null if the input is not a bare HTTPS address. */
function siteOrigin(args) {
  if (args.length !== 1) return null;
  let url;
  try {
    url = new URL(args[0]);
  } catch {
    return null;
  }
  // Plain HTTP is only for a server on this machine.
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) return null;
  return url.origin;
}

function report(passed, label) {
  console.log(`${passed ? "PASS" : "FAIL"}  ${label}`);
  if (!passed) process.exitCode = 1;
}

/** A GET that does not follow redirects. Reports a failure and returns null if nothing answers. */
async function get(address) {
  try {
    const response = await fetch(address, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
    return { status: response.status, headers: response.headers, body: await response.text() };
  } catch (error) {
    report(false, `${address} did not answer (${error.cause?.code ?? error.cause?.message ?? error.message})`);
    return null;
  }
}

async function check(origin) {
  const home = await get(`${origin}/`);
  if (home) {
    const title = /<title[^>]*>([^<]*)<\/title>/i.exec(home.body)?.[1] ?? "";
    report(
      home.status === 200 && title.includes("Spill It"),
      `home page is 200 with "Spill It" in the title (status ${home.status}, title "${title}")`,
    );
  }

  const clock = await get(`${origin}/api/test/clock`);
  if (clock) report(clock.status === 404, `/api/test/clock returns 404 (status ${clock.status})`);

  if (home) {
    for (const name of ["Content-Security-Policy", "Strict-Transport-Security"]) {
      report(home.headers.has(name), `${name} header is present`);
    }
  }
}

const origin = siteOrigin(process.argv.slice(2));
if (origin) {
  await check(origin);
} else {
  console.error(USAGE);
  process.exitCode = 2;
}
