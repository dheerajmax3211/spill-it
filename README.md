# spotlight

**One question a day. One friend on the spot. Guess before you hear them say it.**

[![A 22 second tour of spotlight](docs/video/spotlight.gif)](docs/video/spotlight.mp4)

[Watch it with sound](docs/video/spotlight.mp4) (22 s)

Spotlight is a daily voice guessing game for friend groups, played in the phone's browser from one link in the group chat. Each day one friend is on the spot: they pick one of four answers and say why in a voice note. Everyone else guesses the pick first, then hears it.

## How a day goes

1. Someone starts a group, records a first answer and pins the link in the chat.
2. Friends open the link and guess without signing up. They join by picking a name and a character.
3. Daily rounds start once there are three people (up to twenty).
4. The person on the spot picks an answer and records up to 20 seconds, or types instead.
5. The others guess. The reveal comes at the reveal time (9 pm unless the host changes it), or sooner once everyone expected has guessed and the answer is in.
6. Right guesses score, the group's streak grows, and the voice note joins the group's story.

## Screens

![Landing page, guessing from a link, being on the spot, guessing, and the reveal](docs/screenshots/play.png)

![Recording, inviting, the group's story and birthdays](docs/screenshots/more.png)

## What is in it

- One link per group, no app to install, guessing before signing up.
- Voice or typed answers, one question swap, early and timed reveal, scores and streaks.
- Share posts and a result card for WhatsApp.
- The group's story of past voice notes, with report and delete.
- Birthdays with calendar reminders, and an optional gift request button (off by default).
- Accounts by email code or Google, or a seat link from the host.
- 240 original questions.

## Status

Version one runs locally and is **not deployed**. It has not been tried on real phones, inside real WhatsApp, with real email delivery or against real Google. See [REPORT.md](REPORT.md).

## Run it

You need Node 22 or newer (built with 24.22), pnpm 11 (11.25) and a running Docker (Docker Desktop or `colima start`).
With Colima, keep this folder inside your home folder. Colima cannot see files elsewhere, so the sign-in code email template arrives as an empty folder and emails go out in Supabase's default form (and `tests/server/email.test.ts` fails).

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts the local Supabase stack, writes `.env.local`, applies the migrations, seeds the question bank and a demo group if the database is empty, and starts the app on http://localhost:3000. The first run downloads the Supabase images, so it takes a while. The demo group's link is printed when it is created.

| Local service | Address |
|---|---|
| App | http://localhost:3000 |
| Email inbox (sign-in codes land here) | http://127.0.0.1:54324 |
| Supabase Studio | http://127.0.0.1:54323 |

For about ten seconds after Supabase starts, its auth service sends its stock emails instead of ours. Ask for a new code if you get a link.

## Google sign-in

Off until you give it your own keys. It sits under **Save my account**, beside the email code, and is hidden inside chat apps' built-in browsers, where Google refuses to sign people in.

1. In [Google Cloud Console](https://console.cloud.google.com/auth/clients), create an OAuth client of type **Web application**. Set the authorised JavaScript origin to `http://localhost:3000` and the authorised redirect URI to `http://127.0.0.1:54321/auth/v1/callback`.
2. Add the two values to `.env.local` (never commit them):

   ```
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET=...
   ```

3. In `supabase/config.jsonc`, under `"google"`, set `"enabled": true`.
4. Restart: `pnpm db:stop`, then `pnpm dev`.

While the Google app is in testing mode, add the Google addresses you will try under **Audience → Test users**. For a public site see [DEPLOY.md](DEPLOY.md).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Everything above |
| `pnpm test` | Unit and server tests |
| `pnpm typecheck` | Generate route types, then `tsc` |
| `pnpm lint` | ESLint |
| `pnpm build`, `pnpm start` | Production build and server (reads `.env.local`) |
| `pnpm test:e2e` | Playwright end-to-end tests |
| `pnpm verify` | Typecheck, lint, test, build and end-to-end, in that order |
| `pnpm db:start`, `pnpm db:stop` | Start or stop local Supabase |
| `pnpm db:reset` | Delete the local database and re-apply migrations. Run `pnpm db:seed` afterwards |
| `pnpm db:seed` | Load the question bank and demo group. Safe to repeat |

### On shared networks

The local setup is for your own machine, but by default it listens on every network interface: the database (with its well-known local password) and Supabase on ports 54321–54324, and Next on its port. A development server also lets anyone who can reach it move the test clock. Do not run it on public or shared Wi-Fi without a firewall that blocks those ports. `pnpm dev -H 127.0.0.1` keeps Next to this machine; Supabase CLI 3.7 has no such option for its ports.

Rate limits are counted per caller address, taken from `x-real-ip` or `x-forwarded-for`. They hold only behind something that sets those headers itself (see `DEPLOY.md`, "On another host").

## Tests

The tests need the local stack and `.env.local`:

```bash
node scripts/dev.mjs --setup-only   # once
pnpm test
```

- **Unit** (`src/**/*.test.ts`): the game rules in `src/core` and pure server pieces.
- **Server** (`tests/server`): start their own `next dev` on port 3100 (build folder `.next-core`, so your dev server can stay up) and call the real routes against the real local database, storage and test inbox. Port 3100 must be free, and 3199 for the stand-in provider that plays Google. They add groups and players to your local database.

Run one set with `pnpm vitest run --project unit` or `--project server`.

The attack tests in `tests/security` need a production build on port 3300 and are not part of `pnpm test`; the commands are at the top of `tests/security/attacks.test.ts`.

`tests/server/setup.test.ts` creates and drops a throwaway database inside the local Postgres container to prove that the migrations apply to an empty one.

### Test clock

Outside production, time can be moved so that several days can be played in a minute:

```bash
curl -X POST localhost:3000/api/test/clock -H 'Content-Type: application/json' -d '{"now":"2027-01-05T20:59:00+05:30"}'
curl -X POST localhost:3000/api/test/clock -H 'Content-Type: application/json' -d '{"advanceMs":120000}'
curl -X POST localhost:3000/api/test/clock -H 'Content-Type: application/json' -d '{"reset":true}'
```

`{"resetLimits":true}` clears the rate limit counters. `GET` returns the current time. In a production build the route answers 404 and the clock cannot be moved.

## Settings

`.env.example` lists every variable. `pnpm dev` fills `.env.local` with local values and keeps anything you added. Gift requests stay hidden unless `GIFT_REQUEST_ENABLED=true` and `OWNER_WHATSAPP` is set.

## Layout

| Path | Contents |
|---|---|
| `src/core` | Game rules as pure functions |
| `src/contract` | The HTTP contract between the screens and the server |
| `src/server` | Database, sessions, settling rounds, audio, images |
| `src/app/api` | Route handlers |
| `src/proxy.ts` | Origin checks, security headers, session refresh |
| `src/app`, `src/ui`, `src/client` | Pages, components and browser code |
| `supabase` | Local config, migrations, email template, question bank, `queries/funnel.sql` |
| `scripts` | `dev.mjs`, `seed.mjs` |

Every browser request for data goes through `src/app/api`. The database gives the browser's Supabase keys no access at all; the browser uses them only to sign in.

## Main versions

Next.js 16.5.3, React 19.3.1, TypeScript 6.0.3, Tailwind CSS 4.3.5, Supabase CLI 3.7.0 (Postgres 17), `@supabase/ssr` 0.12.7, `postgres` 4.3.0, Zod 4.6.7, FFmpeg 6.0 (`ffmpeg-static` 5.3.0), Vitest 5.1.2, Playwright 1.66.1. `pnpm-lock.yaml` has the exact set.

## Documents

| Document | What it holds |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | The rules of the game, the screens and the words |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the system is put together |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Every requirement and its proof |
| [DECISIONS.md](DECISIONS.md) | Choices made while building, and why |
| [DEPLOY.md](DEPLOY.md) | How to put it online |
| [SECURITY-REVIEW.md](SECURITY-REVIEW.md) | Attacks tried, what was fixed, what is left open |
| [REPORT.md](REPORT.md) | State of version one and what to do before launch |

## Credits

- Video made with [HyperFrames](https://hyperframes.heygen.com) from the app's own screens. Names shown are sample data.
- Music in the video: "Happy Beats & Business Moves Vol. 10" by Sascha Ende, [ende.app](https://ende.app), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Sound effects: [Kenney](https://kenney.nl) (CC0).
- Typefaces: Baloo 2 and Nunito Sans (SIL Open Font License).
