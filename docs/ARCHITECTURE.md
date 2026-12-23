# Spotlight: Architecture (version one)

Rules of the game live in `DESIGN.md`. This file says how to build them.

## 1. Shape

```
Browser ──> Next.js (pages + API routes, ffmpeg) ──> Supabase (Postgres, Auth, private Storage)
   │
   └── share sheet ──> WhatsApp (the only way messages are sent)
```

One web app and one Supabase project. **No background worker, job queue, cron, push service or payment provider.** Nothing happens while nobody visits, and nothing needs to.

## 2. Stack
| Part | Choice | Why |
|---|---|---|
| Web and API | Next.js App Router, React, TypeScript strict, Tailwind | link previews and API in one deploy |
| Database | Supabase Postgres, queried server-side with `postgres` (or Drizzle) through the pooler | real transactions for reveals |
| Sign-in | Supabase Auth: anonymous, plus an optional email code or Google | no signup wall |
| Files | Supabase Storage, one private bucket | |
| Audio | `ffmpeg-static` and `ffprobe-static` in a Node route | one playable format for every phone |
| Share card and link preview | `next/og` | |
| Tests | Vitest, Playwright (Chromium and WebKit) | |
| Package manager | pnpm | |

Use current stable versions and record them in `README.md`. Check current docs before using a library API.

## 3. Layout
```
app/
  src/app/            pages and route handlers
  src/core/           pure rules, no I/O: round days, rotation, expected players, reveal, streak
  src/server/         database, storage, sessions, settle
  src/ui/             components, characters, tokens
  supabase/migrations/
  supabase/seed/      question bank, demo group
  supabase/queries/funnel.sql
  e2e/
```
Keep `src/core` free of browser and server APIs so a later mobile app can reuse it.

## 4. Data model
A **player** is a person; an auth user is one browser or login belonging to them. This is what lets a seat link or email restore a seat.
```
players(id, display_name, colour, accessory, birth_day null, birth_month null,
        adult_confirmed_at, created_at, deleted_at)
identities(auth_user_id pk, player_id)
groups(id, name, host_id, timezone, reveal_hour default 21, streak, best_streak,
       invite_token unique, created_at)
memberships(group_id, player_id, joined_at, left_at, last_turn_at)   unique(group_id, player_id)
questions(id, text_second, text_third, options text[4], category, active)
rounds(id, group_id, kind teaser|daily, day date null, question_id, spotlight_id,
       opens_at, reveals_at null, finished_at null, outcome null|revealed|skipped,
       swapped bool, posted_by null, posted_at null)
       unique(group_id, day) where kind='daily'
       unique(group_id) where kind='daily' and finished_at is null
answers(round_id pk, choice 0..3, text null, media_id null, created_at)
guesses(round_id, player_id, choice 0..3, created_at)                 unique(round_id, player_id)
media(id, owner_id, storage_path null, mime, bytes, duration_ms,
      status uploading|ready|failed, deleted_at)
seat_links(token_hash pk, group_id, player_id, expires_at, used_at)
reports(id, reporter_id, round_id, created_at, resolved_at)           unique(reporter_id, round_id)
gift_requests(id, group_id, requester_id, for_player_id, created_at)
rate_limits(key, window_start, count)                                 pk(key, window_start)
events(id, name, player_id null, group_id null, props jsonb, created_at)
```
Times are `timestamptz` in UTC; `day` is a date in the group's timezone. Points are counted from guesses, not stored.

## 5. Access rules (most important section)
- **The browser never reads tables or storage directly.** Row level security is on for every table with **no policies** for the `anon` and `authenticated` roles, so a user's own token returns nothing. The bucket is private with no client policies. Only server code reads data, and every route checks who is asking.
- No service key, database URL or signing secret reaches the browser.
- Until a round finishes, only the spotlight may receive their own pick, text or recording. Nobody receives another member's pick.
- Teaser answer: returned only to a member, or in the reply to that caller's own teaser guess.
- Nothing about a member's upcoming birthday, or any gift request, is ever returned to that member.
- Audio is served by signed URL (10 minutes) issued after the same checks.
- Link and seat tokens: at least 128 random bits. Seat tokens are stored hashed.

Test each rule with a real token against the API, the database and storage.

## 6. API
JSON routes, validated input, errors as `{ error: { code, message } }`. The player always comes from the session, never from the request body.

```
No session needed
  GET  /api/g/:token                  group name, spotlight, question, teaser options. Never an answer
  POST /api/events                    link_opened and poke_tapped only, rate limited
  POST /api/g/:token/teaser-guess     returns the teaser reveal and a signed receipt of the choice

Session
  POST /api/g/:token/join             name, colour, accessory, adult, receipt?
  POST /api/groups                    group (with the browser's timezone), host seat, teaser round
  GET  /api/groups                    my groups
  GET  /api/groups/:id/today
  GET  /api/groups/:id/story?cursor=   the host also gets a "reported" flag
  GET  /api/groups/:id/birthdays
  GET  /api/groups/:id/birthdays/:playerId/reminder.ics
  POST /api/groups/:id/leave
  POST /api/groups/:id/gift-requests  records it, returns the WhatsApp link
  GET  /api/me          PATCH /api/me          DELETE /api/me
  GET  /api/me/recordings
  POST /api/media                     returns a signed upload URL
  POST /api/media/:id/complete        checks and converts the upload
  DELETE /api/media/:id               owner only
  POST /api/rounds/:id/swap           refused once anyone has guessed
  POST /api/rounds/:id/answer         also used for the teaser
  POST /api/rounds/:id/guess          sends the question id; 409 QUESTION_CHANGED if it was swapped
  POST /api/rounds/:id/posted         {kind: question|reveal}; reveal sets posted_by and posted_at
  GET  /api/rounds/:id/card.png       members, finished rounds
  POST /api/rounds/:id/report
  POST /api/seat/:token               claim a seat
  POST /api/me/email                  before an email code: removes a login on that address that has no seat
  GET  /auth/callback                 the return from Google

Host
  PATCH  /api/groups/:id              name, reveal hour
  POST   /api/groups/:id/new-link
  DELETE /api/groups/:id/members/:playerId
  POST   /api/groups/:id/members/:playerId/seat-link
  DELETE /api/rounds/:id/clip         remove a recording from the group's story
```
Email save and email sign-in use the Supabase Auth client. After an email sign-in the auth user maps to the same player.

## 7. Finishing rounds without a scheduler
One function, `settle(groupId)`, runs at the start of every route that reads or changes group data, and again after a guess, answer, leave or removal. It runs in one transaction holding a lock on the group row.

1. If the unfinished round has reached `reveals_at`: finish it as `revealed` if answered, else `skipped`, with `finished_at = reveals_at`.
2. Else if the early-reveal condition holds: finish it as `revealed`, `finished_at = now`.
3. After finishing: if it finished before its `day`, set `day` to that date. Update the streak, pick the next spotlight and question, create the next round. If the new `day` is not the day after the last one, set the streak to 0.
4. Repeat step 1 once for the new round only if it is already due. Never back-fill days.

When the host leaves or deletes their account, `host_id` moves to the earliest-joined remaining member in the same transaction.

It must be safe to call any number of times: two final guesses arriving together reveal once. A guess or answer at or after `reveals_at` is refused (409 `ROUND_CLOSED`).

The decisions themselves are pure functions in `src/core`, each taking `now` as an argument: `roundDay`, `nextSpotlight`, `expectedPlayers`, `shouldRevealEarly`, `streakAfter`. Tests can set the clock; production cannot.

## 8. Audio
- Record with `MediaRecorder`, preferring `audio/mp4`, then `audio/webm;codecs=opus`.
- Ask for the mic only on tap; stop the tracks afterwards.
- Upload to the signed URL, then call `complete`. The server checks real length (1–20 s) and size (2 MB or less) with ffprobe, converts to m4a (AAC mono 64 kbps, loudness normalised, metadata stripped), and deletes the original.
- Keep the unsent recording in IndexedDB until `complete` succeeds.
- Detect in-app browsers and denied permission; show screen 11 and keep the draft.

## 9. Sharing
- Use the Web Share API. Fetch the result card **when the reveal screen loads**, because Safari only allows a share straight from a tap. Where files cannot be shared, open `https://wa.me/?text=` with the text and link.
- Link preview: group name, spotlight name, question. **Never an answer.** Add `?d=YYYY-MM-DD` to shared links so WhatsApp refreshes the preview.
- The result card is not a public URL; a member's device downloads it and shares the file.

## 10. Sessions
- Opening a link and hearing the teaser need no account.
- Sign in anonymously **from the browser**, only when someone joins or creates. Supabase limits anonymous sign-ins to 30 an hour per IP address, so signing in from the server would make all users share that limit.
- Email sign-in uses a 6-digit code (Supabase email OTP), typed into the same browser.
- Google uses Supabase OAuth sign-in with PKCE, never identity linking (which stays off: linking is finished by Auth for whoever opens the address). `/auth/callback` adds the new login to the seat in this browser when saving, hands over a new session only if that login has a seat, and deletes a login that has none.
- Refresh the session cookie from the server (middleware), so Safari does not drop it after a week.
- Anonymous users are not deleted automatically by Supabase; document a clean-up query for ones that never joined a group.
- Supabase recommends a CAPTCHA on anonymous sign-in. Support Cloudflare Turnstile behind an environment flag, off locally.

## 11. Security and privacy
- Rate limits are stored in the database (server instances do not share memory): create, link lookup, teaser guess, join, upload, report, seat claim, gift request, events.
- CSP, secure cookies, origin checks on every change.
- Deleting a recording removes the file. Deleting an account removes name, birthday and recordings, and anonymises guesses.
- Privacy and terms pages are drafts marked "needs legal review".

## 12. Hosting and running cost
Prices checked 2026-12-22. Check them again before relying on them.

| Part | Testing with friends | Once you ask anyone for money |
|---|---|---|
| Web: [Vercel](https://vercel.com/docs/plans/hobby) | Hobby, free, personal and non-commercial use only | Pro, $20 per user a month |
| Database, sign-in, files: [Supabase](https://supabase.com/pricing) | Free: 500 MB database, 1 GB files, 5 GB downloads, paused after 1 week idle, 2 projects | Pro from $25 a month |
| Domain | optional | yearly fee, varies |

- **Real users need your own email sender before launch.** Supabase's built-in one only delivers to your project team, at 2 messages an hour ([docs](https://supabase.com/docs/guides/auth/auth-smtp)). Choose an SMTP provider and set it in Supabase. Locally, the CLI's test inbox is enough.
- **Do not switch on gift requests while on Vercel Hobby.** Upgrade first, or move to a host whose free plan allows commercial use.
- Estimate (not measured): a 20-second clip is about 160 KB. A group of 6 adds about 5 MB of files a month and downloads about 30 MB. Twenty test groups fit the free tier for months.

## 13. Environments
- `local`: Supabase in Docker. This build needs nothing else.
- Do not deploy, buy domains or create accounts. Write `DEPLOY.md` with exact steps, including the email sender.
- Variables (all in `.env.example`): Supabase URL and keys, `DATABASE_URL`, `APP_URL`, `TOKEN_SECRET`, `OWNER_WHATSAPP` (empty), `GIFT_REQUEST_ENABLED=false`, Turnstile keys (empty).

## 14. Measuring
Events: group_created, link_opened, teaser_guessed, member_joined, answer_saved, guess_saved, round_revealed, round_skipped, question_posted, reveal_posted, poke_tapped, birthday_saved, reminder_added, gift_requested. No third-party trackers. `link_opened` is sent by the browser after the page loads, so WhatsApp's preview fetch is not counted; visitor events carry a random visitor id kept in the browser. `supabase/queries/funnel.sql` answers DESIGN §1 and is run from the Supabase dashboard.
