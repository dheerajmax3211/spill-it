# Spotlight, version one: report (23 December 2026)

The game is built and runs on this Mac. It has **not** been deployed, and nobody has played it on a real phone.

All 98 boxes in `docs/REQUIREMENTS.md` are ticked. You then asked for Google sign-in, which is built. Real phones, real WhatsApp, real email and real Google have not been tried (see "Untested").

## Run it

```bash
cd ~/Documents/"Claude Code Paid"/Spotlight/app
colima start
pnpm install
pnpm dev
```

The app is at http://localhost:3000. Sign-in codes arrive in the local inbox at http://127.0.0.1:54324. Keep the folder inside your home folder (see `README.md`). Stop the database afterwards with `pnpm db:stop`: while it runs, it listens on your whole network.

## Try it with 4 browser profiles

Use four separate Chrome profiles (private windows in one profile share a login). Use `localhost`, not your Mac's IP address, or the microphone is blocked.

1. **Profile 1, the host.** Open http://localhost:3000, start a group, record a first answer, copy the link on the invite screen.
2. **Profile 2.** Open the link, guess, hear the answer, then type a name and join.
3. **Profile 3.** The same. The third member starts the first daily round at once.
4. **Profile 4.** The same.
5. **Play the round.** The person on the spot picks and records. The others guess. It reveals early once everyone expected has guessed (at least two) and the answer is in.
6. **Next day.** Move the clock forward, then reload each profile:

```bash
curl -X POST localhost:3000/api/test/clock -H 'Content-Type: application/json' -d '{"advanceMs":86400000}'
```

7. **Put the clock back** when you are done:

```bash
curl -X POST localhost:3000/api/test/clock -H 'Content-Type: application/json' -d '{"reset":true}'
```

If you hit a rate limit while testing, send `{"resetLimits":true}` the same way. The clock route does not exist in a production build.

## What works

- Creating a group, one link per group, guessing without signing up, joining, characters, birthdays.
- The daily loop: spotlight, voice or typed answer, question swap, guesses, early and timed reveal, scores, streak, share posts and result card.
- Story, report and delete, settings, host controls, seat links, email sign-in codes, several groups per person.
- "Continue with Google" to save a seat or sign back in. It is hidden until you add your own Google keys (below).
- Birthday reminders and the gift request button (off by default).
- 240 original questions.

## Google sign-in

To turn it on here, follow "Google sign-in" in `README.md`: make an OAuth client in Google Cloud, put its ID and secret in `.env.local`, set `"enabled": true` for Google in `supabase/config.jsonc`, then run `pnpm db:stop` and `pnpm dev`. For a hosted site, follow "Google sign-in (optional)" in `DEPLOY.md`.

- It is tested against a stand-in provider on this Mac, never against Google itself.
- It is not offered inside WhatsApp's browser, because Google refuses to sign in there. Email codes still work.
- Phone and Apple sign-in are not built.

The security review of this work found problems S20 to S25 (`SECURITY-REVIEW.md`), two of them medium. Both medium ones are fixed. Two small cases are left open:

- A stranger who registers your email address in the split second before your code is sent, on both tries, can still cost you a seat that was not saved.
- An account that has an email but no seat, removed while its browser is open, is refused when joining a group for up to an hour.

## Checks on the final code (`b8b0a6d`)

| Check | Result | Proof |
|---|---|---|
| Clean clone: typecheck, lint, tests, build, end-to-end | Passed (1 lint warning) | `proof/v1-clean-clone.txt` |
| Unit and server tests | 323 of 323 | `proof/tests.txt` |
| End-to-end (Chromium and WebKit) | 80 of 80, no retries | `proof/e2e/results.txt` |
| Attack tests on a production build | 34 of 34 | `proof/attacks.txt` |
| Screens and states | 111, no layout or serious accessibility problem | `proof/screens/report.json` |
| Lighthouse, group link page, phone (not rerun since 22 December) | performance 95, accessibility 100 (median of 3) | `proof/screens/lighthouse/scores.txt` |

Separate agents that did not write the code reviewed it (`REVIEW.md`), attacked it (`SECURITY-REVIEW.md`) and tested it. Bugs and fixes are in `BUGS.md`. No high finding is open.

## Prototype links that differ (U9)

Every other link goes to the matching place. These five differ on purpose:

| Prototype link | What the app does | Why |
|---|---|---|
| 06 Back → 05 | goes to the waiting room | `DESIGN.md`: the pick is final once saved |
| 13 Back → 12 | goes to the waiting screen | the same |
| 07 Nudge → 14 | shares the nudge and stays | there is nothing to guess until the third person joins |
| 15 Poke → 16 | shares the poke and stays | the reveal comes at the last guess or the reveal time |
| 05 Back → 04 | goes back to the question | 04 is the recording screen, and a Back tap should not start the microphone |

You left this choice to me on 23 December and I kept all five (`DECISIONS.md` D41). The first four follow the game's rules. For the last, "Record again" already leads to 04, so Back is the way to return to the question and change your pick. It throws away that take.

## Open, for you to decide

1. **Removing the next person on the spot before their day opens ends the streak.** Nobody could play that round, so the rules give 0.
2. **A player with several groups and no email or Google account saved** can get back only one group per browser with seat links.

Decided on 23 December: people who stop playing **stay in the spotlight rotation** (reviewer's M4, `DECISIONS.md` D40). In the reviewer's test with 2 active and 2 idle members, 2 of every 4 days were skipped, so watch for that in real groups.

## Known small problems

- If the host leaves or deletes the first recording, new visitors have nothing to guess.
- The funnel counts a person twice if they switch from WhatsApp's browser to their own.

## Untested

- Real phones: iPhone Safari and Android Chrome, their microphones and permission prompts, and the on-screen keyboard.
- Real WhatsApp: link previews, its built-in browser, the share sheet and `wa.me` links. Tests used stand-ins; nothing was sent.
- Real email delivery (only the local inbox).
- Real Google sign-in.
- A hosted Supabase project and hosting. `DEPLOY.md` has never been run, and audio conversion (FFmpeg) has not been tried on Vercel.
- Screen readers.
- Load: many groups at once.

## Before you launch

1. **Follow `DEPLOY.md`** with your own Supabase project and hosting. It needs accounts that only you should create.
2. **Set up your own email sender.** Supabase's built-in one only reaches your project's team and allows about 2 emails an hour.
3. **Keep the secrets in the host's settings**, never in git, and set the Turnstile keys to slow abuse.
4. **Check rate limits on your host.** They rely on the host setting the caller's address itself (`DEPLOY.md`).
5. **Get Privacy and Terms reviewed.** Both pages are drafts marked "needs legal review".
6. **Test on real phones inside WhatsApp** before inviting anyone else.
7. **Run the two-week test with friends** before turning the gift button on.
8. **Before charging anyone**, move off Vercel's free Hobby plan, which is for non-commercial use.

## About making money

Version one takes no payments, by design. The only paid idea in it is the gift request: a member taps a button, you get a WhatsApp message, and you arrange and collect by hand. Whether groups keep playing, and whether anyone pays, is unproven. The numbers to watch are in `DESIGN.md` §1, and `supabase/queries/funnel.sql` reports them.
