# Spotlight: Requirement Checklist (version one)

Rules: tick a box only when its proof exists. Proof = a named passing test, a screenshot path, or command output, written after the line. No proof, no tick. Never delete or reword a requirement to make it pass.

The full rules are in `DESIGN.md` and `ARCHITECTURE.md`. A line here does not replace them.

## Setup (S)
- [x] S1 Required skills and MCP servers installed; list with sources in `SETUP_NOTES.md`
  - Proof: app/SETUP_NOTES.md (sources) and app/proof/s1-hermes.txt (`hermes mcp test figcraft` connected, 19 tools; skills listed). Added to Hermes after the build, which used Claude Code's skills
- [x] S2 `pnpm install && pnpm dev` runs the web app and local Supabase from a clean clone (no worker, no cron)
  - Proof: Clean clone, database stopped: `pnpm dev` applied 4 migrations, loaded 240 questions and the demo group, "Ready" (app/proof/v1-clean-clone.txt)
- [x] S3 `.env.example` lists every variable in ARCHITECTURE §13; no secrets committed
  - Proof: app/.env.example has every variable in §13; it is the only env file ever committed and no local secret value is in any commit (reviewer, app/REVIEW.md)
- [x] S4 Migrations apply to an empty database; seed loads 200+ questions (both forms) and a demo group
  - Proof: test "applies every migration and seeds, twice over"; cold start in app/proof/v1-clean-clone.txt (240 questions, demo group)
- [x] S5 `README.md` has versions and commands; `DEPLOY.md` has exact steps, including the email sender
  - Proof: app/README.md (versions, commands); app/DEPLOY.md §3 (email sender). The deploy steps have never been run on a hosted project

## Creating, joining and keeping a seat (O)
- [x] O1 Landing matches 01; a signed-in member goes straight to today
  - Proof: e2e "O1 O2 O3 O4 O5 O6 O17"; app/proof/e2e/01-landing--390.jpg
- [x] O2 Create group: name 1–24, group 1–32, 18+ and terms required, browser timezone saved
  - Proof: e2e "O1 O2 O3 O4 O5 O6 O17" and "O2: the group keeps the host's timezone"
- [x] O3 Character picker saves colour and accessory; a new joiner gets a combination nobody in the group has
  - Proof: test "never repeats a combination while a group of 20 fills up"; e2e "O3 B1 22 23 27"
- [x] O4 Host records or types a first answer; teaser round created; 03 says anyone with the link can hear it
  - Proof: e2e "O1 O2 O3 O4 O5 O6 O17"
- [x] O5 Review and record again before saving
  - Proof: e2e "O1 O2 O3 O4 O5 O6 O17" (records, reviews, records again)
- [x] O6 Invite screen: native share, WhatsApp fallback, copy, tip to pin the link
  - Proof: e2e "O6: without a share sheet the invite opens WhatsApp"; app/proof/e2e/06-invite--390.jpg (tip to pin)
- [x] O7 One link per group with a random token of 128 bits or more: a member sees today, a visitor sees the teaser
  - Proof: e2e "O3 O7 O8 O9 O12 O13 O16 R2"
- [x] O8 Visitor guesses with no account, hears the answer, then names themself
  - Proof: e2e "O3 O7 O8 O9 O12 O13 O16 R2"
- [x] O9 Joining keeps the teaser guess through a signed receipt; a forged receipt is refused
  - Proof: e2e "O9: a forged receipt is refused"; test "refuses a forged, altered or borrowed receipt and joins nobody"
- [x] O10 No teaser recording (deleted or never made): visitor names themself and goes to today
  - Proof: e2e "O10 O12: with no first answer" and "O10: a deleted first answer"
- [x] O11 Replaced link, full group (20), in-app browser notice and the "Already playing?" line all work
  - Proof: e2e "O11 R20: a replaced link", "O11: twenty is a full house", "O11: inside WhatsApp's own browser"; "Already playing?" asserted in app/e2e/04-group-link.spec.ts
- [x] O12 Waiting room with 1 and with 2 members
  - Proof: e2e "O3 O7 O8 O9 O12 O13 O16 R2" and "O10 O12"
- [x] O13 Birthday asked after joining and can be skipped
  - Proof: e2e "O13: a visitor can save a birthday" and "O3 O7 O8 O9 O12 O13 O16 R2" (skip)
- [x] O14 Seat link works once within 24 hours, moves the seat and removes a duplicate; used or expired is refused
  - Proof: e2e "O14: a seat link moves the seat once" and "O14: a seat link works for 24 hours"; test "refuses a second use, a replaced link, an expired one"
- [x] O15 Add email, then sign in on another browser with a 6-digit code and get the same seat; wrong and expired codes handled; host prompted once the third member joins
  - Proof: e2e "O15: an email and a 6-digit code"; test "keeps the seat across browsers, with wrong and expired codes refused"; app/proof/e2e/26-host-email-prompt--1440.jpg
- [x] O16 "Start my own group" offered after joining
  - Proof: e2e "O3 O7 O8 O9 O12 O13 O16 R2"
- [x] O17 Anonymous sign-in happens in the browser and only on join or create; the server refreshes the session; the Turnstile flag works
  - Proof: e2e "with a site key, making an account sends Turnstile's token" (Cloudflare test key); test "re-sets the cookie when the access token has run out"

## Rounds and rules (R)
- [x] R1 `roundDay`, `nextSpotlight`, `expectedPlayers`, `shouldRevealEarly`, `streakAfter` are pure functions in `src/core` with table-driven tests
  - Proof: five pure functions in app/src/core, each with table-driven tests (*.test.ts beside them); reviewer, app/REVIEW.md
- [x] R2 The third member joining creates the first daily round and opens guessing at once, at any time of day
  - Proof: e2e "R2 R3 R5" and "O3 O7 O8 O9 O12 O13 O16 R2"
- [x] R3 First round day is today if 2 hours or more remain before reveal time, otherwise tomorrow
  - Proof: e2e "R2 R3 R5"; test "gives the first round tomorrow when less than 2 hours remain"
- [x] R4 Later rounds: the day after the last one finished, or the next date that still has 2 hours; guessing opens 08:00; the spotlight can answer as soon as named
  - Proof: e2e "R4: the next round's guessing is closed until 8 am"; test "a later round opens at 08:00 on its day"
- [x] R5 A round revealed before its day takes the date it revealed, and no day is left empty
  - Proof: e2e "R2 R3 R5"; test "keeps the date it reveals on (R3, R5)"
- [x] R6 Spotlight rotation: oldest last turn, never-had-a-turn first in joining order
  - Proof: test "nextSpotlight" (app/src/core/rotation.test.ts); e2e "V2: four friends play three days"
- [x] R7 No question repeats in a group within 180 days
  - Proof: test "picks the only one the group has not been asked, even by swapping"; e2e "18 R7"
- [x] R8 Spotlight answers by voice (1–20 s) or text (200 characters); the pick is final
  - Proof: e2e "A3 R8" and "R8: a typed answer stops at 200 characters"; test "takes one final guess each and one final answer"
- [x] R9 One swap, only before answering and while nobody has guessed; a guess for a swapped question gets `QUESTION_CHANGED`
  - Proof: e2e "R9: one swap" and "R9: no swap once somebody has guessed"
- [x] R10 One guess each, final; members who join mid-round may guess
  - Proof: test "takes one final guess each and one final answer"; test "lets someone who joins mid-round guess"
- [x] R11 Early reveal only when the spotlight has answered, every expected guesser has guessed and there are 2 or more guesses
  - Proof: test "shouldRevealEarly" (app/src/core/reveal.test.ts); e2e "V2: four friends play three days"
- [x] R12 Reveal at reveal time; an unanswered round is skipped with no points
  - Proof: test "reveals at the reveal time when someone is missing"; e2e "V2: four friends play three days" (skipped day)
- [x] R13 A guess or answer at or after reveal time gets `ROUND_CLOSED`, even if nothing has settled yet
  - Proof: test "refuses a guess or an answer at the reveal time, before anything has settled"
- [x] R14 A spotlight who leaves or is removed skips the round at once
  - Proof: e2e "R14 R17" and "R14: removing the spotlight ends the round at once"
- [x] R15 A correct guess is 1 point; the reveal shows totals
  - Proof: e2e "V2: four friends play three days"; test "create, invite, guess without an account, join, three days of rounds"
- [x] R16 Streak: needs the larger of 2 and 60% of expected players; consecutive days only; drops to 0 after a missed day; a skipped round can keep it
  - Proof: test "streakAfter" (app/src/core/streak.test.ts); e2e "R16 R18"
- [x] R17 Below 3 members no new round; rounds resume at 3
  - Proof: e2e "R14 R17"; test "skips an open round at once, and starts again at three"
- [x] R18 `settle` is safe to repeat: two final guesses at once reveal once; after 5 idle days exactly one round finishes and one starts
  - Proof: e2e "R16 R18" and "R18: two last guesses at the same moment"; test "exactly one round finishes and one starts"
- [x] R19 Reveal time defaults to 21:00; host picks 18:00–23:00; applies from the next round
  - Proof: e2e "R19 R20"; test "renames, and a new reveal hour applies from the next round"
- [x] R20 Host can rename, remove a member and replace the link; when the host leaves or deletes their account the earliest-joined member takes over
  - Proof: e2e "R19 R20" and "X10 R20"; test "passes to the earliest-joined member when the host leaves"
- [x] R21 A member who left or was removed can read nothing from the group; their past answers stay unless deleted
  - Proof: e2e "R21: someone who left can read nothing"
- [x] R22 A member of several groups can switch between them (25)
  - Proof: e2e "R22: one person, two groups"

## WhatsApp posts and coming back (W)
- [x] W1 Question post has the exact text in DESIGN §5 and a `?d=YYYY-MM-DD` link
  - Proof: e2e "W1: the question post, word for word"
- [x] W2 Reveal post shares the card image and text naming the next spotlight; the card is fetched when the screen loads; `wa.me` fallback where files can't be shared
  - Proof: e2e "V2: four friends play three days" (card, text, next spotlight) and the two W2 fallback tests in app/e2e/02-three-days.spec.ts
- [x] W3 "Not posted yet. Be the one." changes to "{name} posted it" after the tap
  - Proof: e2e "V2: four friends play three days"; test "records who posted the reveal first"
- [x] W4 Poke works for a missing guesser and for a spotlight who hasn't answered
  - Proof: e2e "V2: four friends play three days" (pokes both)
- [x] W5 Link preview shows group, spotlight and question, never an answer (test the HTML and the image)
  - Proof: e2e "W5 W6 W7"; test "is the same page text and picture before and after the spotlight answers"
- [x] W6 The result card cannot be fetched without a member's session
  - Proof: e2e "W5 W6 W7"
- [x] W7 Nothing is sent without a tap; no birthday or gift appears in any shareable text or image
  - Proof: every share starts from a tap; e2e "B2 B3 B4 B5 B6" checks the sent texts. Images have no test: the drawing code takes no birthday or gift data (reviewer, app/REVIEW.md)

## Audio (A)
- [x] A1 Records in Chromium and WebKit
  - Proof: e2e "A1 A2: recorded in Safari's engine" and "A1 A2: recorded in Chrome's engine". WebKit used a generated tone, not a real microphone
- [x] A2 A clip recorded in Chromium plays in WebKit and the reverse
  - Proof: e2e "A1 A2: recorded in Safari's engine" and "A1 A2: recorded in Chrome's engine"
- [x] A3 1–20 s and 2 MB limits enforced in the browser and on the server (with ffprobe)
  - Proof: test "accepts exactly 1 and 20 seconds", "refuses a file over 2 MB"; e2e "A3 R8"; browser 2 MB: app/src/client/recording-limit.test.ts
- [x] A4 Stored file is AAC mono 64 kbps, loudness normalised, metadata stripped; original deleted (ffprobe output)
  - Proof: test "is AAC mono 64 kbps in m4a, without metadata, and the original is gone" (checks with ffprobe, three source formats)
- [x] A5 A failed upload retries; the recording stays in IndexedDB until it succeeds
  - Proof: e2e "A5: a failed upload keeps the recording" and "A5: offline when saving"
- [x] A6 Mic denied or in-app browser shows 11; the draft is kept; typing works instead
  - Proof: e2e "A6: a blocked microphone shows screen 11" and "A6: in a chat app's browser"
- [x] A7 Mic asked only on tap and released afterwards; nothing autoplays
  - Proof: e2e "A7: the microphone is asked for on tap only"

## Birthdays and gift requests (B)
- [x] B1 Day and month only, optional, editable; impossible dates refused
  - Proof: test "takes a day and a month, both or neither"; e2e "O3 B1 22 23 27"
- [x] B2 Birthdays tab is soonest first; 29 February rule works
  - Proof: e2e "B2 B3 B4 B5 B6" and "B2: a 29 February birthday"
- [x] B3 "Remind me" gives a calendar file 7 days before, or today if that has passed
  - Proof: e2e "B2 B3 B4 B5 B6"; test "reminderDate" (app/src/core/birthdays.test.ts)
- [x] B4 Today shows a banner during the 14 days before a friend's birthday
  - Proof: e2e "B2 B3 B4 B5 B6"; test "inBirthdayWindow"
- [x] B5 The birthday person receives nothing about their own upcoming birthday or gift from any route (check every response)
  - Proof: test "nothing about their own birthday or gift reaches the birthday person, from any route"
- [x] B6 Gift button hidden by default; with the flag on it shows for friends' birthdays within 14 days; hidden if `OWNER_WHATSAPP` is empty
  - Proof: e2e "the button shows only with the flag and a number"
- [x] B7 A gift request is recorded, opens a pre-filled WhatsApp chat with the owner and is shown to no member; the app contains no payment code
  - Proof: e2e "the button shows only with the flag and a number"; no payment library in app/package.json

## Access, security and privacy (X)
- [x] X1 Row level security on every table with no `anon` or `authenticated` policies: a real user token reads and writes nothing
  - Proof: test "is on for every table, with no policies" and "a real member's token reads and writes nothing in any table"
- [x] X2 Storage bucket is private; audio only through signed URLs that expire in 10 minutes
  - Proof: test "a member's token cannot list, download, sign, overwrite or delete" and "a signed URL that lasts 10 minutes"
- [x] X3 No service key, database URL or signing secret in the browser bundle (search the build)
  - Proof: app/proof/x3-bundle-search.txt: the private values are in 0 of 75 browser files
- [x] X4 Before reveal only the spotlight gets their pick, text or recording, and nobody gets another's pick (test API, database, storage)
  - Proof: test "nobody else receives the pick, text or recording"; app/proof/attacks.txt (27 of 27, incl. S13, S17, S19)
- [x] X5 Teaser answer goes only to a member or in reply to that caller's own teaser guess
  - Proof: test "is only given to a member, or in reply to that caller's own teaser guess"
- [x] X6 The player always comes from the session; every route has a test using another group's IDs
  - Proof: test "covers every route and method the app has" and the rest of app/tests/server/idor.test.ts
- [x] X7 Rate limits work on create, link lookup, teaser guess, join, upload, report, seat claim, gift request and events
  - Proof: the 11 limit tests in app/tests/server/limits.test.ts. They hold only where the host sets the caller address itself (app/DEPLOY.md)
- [x] X8 CSP, secure cookies and origin checks on every change
  - Proof: test "refuses a change from another site", "sends a nonce CSP without eval"; e2e "V3: a full round with no console error and no policy violation"
- [x] X9 Deleting a recording removes the file; the story shows "Removed"
  - Proof: test "removes the file, and the story shows it as removed"; e2e "X9 18 19"
- [x] X10 Deleting an account needs typing DELETE and removes name, birthday and recordings; guesses anonymised
  - Proof: e2e "X10 R20"; test "needs DELETE typed, and removes name, birthday and recordings"
- [x] X11 Report hides the clip for the reporter at once and marks it for the host, who can remove it for everyone
  - Proof: e2e "X11 18 19"
- [x] X12 Privacy and terms pages exist, marked "needs legal review"
  - Proof: app/src/ui/screens/legal.tsx, both pages marked "needs legal review". The review itself is still to do

## UI quality (U)
- [x] U1 Every screen in DESIGN §10 and every state in its "Also handle" column built, screenshotted and compared with its PNG
  - Proof: 109 screens and states in app/proof/screens/ at 10 sizes, compared with the PNGs; app/proof/screens/report.json; reviewer, app/REVIEW.md
- [x] U2 Colours and sizes come from tokens; no stray hex values
  - Proof: app/src/ui/theme.test.ts ("no colour is written anywhere else", and raw radius, spacing and repeated sizes). One-off widths and positions remain by design
- [x] U3 Baloo 2 and Nunito Sans, self-hosted
  - Proof: fonts come from @fontsource; in the browser every font file loads from the app's own address (reviewer, app/REVIEW.md)
- [x] U4 Characters: 8 colours, 8 accessories, 8 moods as SVG components; moods follow game state
  - Proof: app/src/ui components, seen across app/proof/screens/; reviewer, app/REVIEW.md
- [x] U5 One spotlight per screen; pressable 5 px edges; guessers' characters on their picks; confetti only on a correct guess and the reveal
  - Proof: app/proof/screens/ (spotlight, picks, reveal); reviewer, app/REVIEW.md
- [x] U6 Reveal animation and talking characters, plus a reduced-motion version; video as proof
  - Proof: app/proof/screens/reveal.webm and reveal-reduced-motion.webm (recorded from the screen gallery, without sound)
- [x] U7 Loading, empty, offline and error states on every data screen
  - Proof: e2e tests in app/e2e/12-failed-load.spec.ts; loading, empty, offline and error states in app/proof/screens/; reviewer, app/REVIEW.md
- [x] U8 One mobile layout, centred at 440 px maximum on wide screens; no horizontal scroll or clipped text at 320, 360, 390, 768, 1440
  - Proof: e2e "U8 1–11" and "U8 12–28"; app/proof/screens/report.json (0 layout problems)
- [x] U9 Every tap link in the FigCraft prototype goes to the matching place in the app
  - Proof: app/proof/screens/prototype-links.md. Five links differ on purpose: 06 Back → 05 and 13 Back → 12 (the pick is final once saved); 07 Nudge → 14 and 15 Poke → 16 (nothing to show there yet under the rules); 05 Back → 04 (returns to the question). The owner left the choice to the builder on 23 December, and they are kept (app/DECISIONS.md D39, D41)
- [x] U10 WCAG 2.2 AA: keyboard, focus, contrast, right and wrong in words; no serious axe violations
  - Proof: app/proof/screens/report.json (0 serious axe violations), app/proof/screens/keyboard.txt; right and wrong are in words. No screen reader was tried
- [x] U11 Copy follows DESIGN §11
  - Proof: reviewer, app/REVIEW.md; test "words the daily question post as DESIGN §5 does"
- [x] U12 Lighthouse mobile on the group link page: performance 85+, accessibility 95+
  - Proof: app/proof/screens/lighthouse/scores.txt: median performance 95, accessibility 100

## Measuring (M)
- [x] M1 Every event in ARCHITECTURE §14 is recorded; `link_opened` comes from the browser so preview bots aren't counted
  - Proof: test "records every event in ARCHITECTURE §14" and "counts a link open only when the browser reports it"
- [x] M2 `funnel.sql` answers each signal in DESIGN §1, proven on seeded data
  - Proof: test "answers each signal in DESIGN §1"

## Verification (V)
- [x] V1 Typecheck, lint, unit, access-rule, e2e and production build all pass from a clean clone
  - Proof: app/proof/v1-clean-clone.txt: clean clone of 2c40a15 from an empty database, typecheck, lint (1 warning), 289 tests, build, 76 e2e
- [x] V2 E2E with 4 separate browser contexts: create, invite, join, 3 days of rounds on a test clock (early reveal, timed reveal, skipped day), story
  - Proof: e2e "V2: four friends play three days"; app/proof/e2e/results.txt
- [x] V3 The test clock cannot be set in a production build
  - Proof: test "cannot be read or set in production"; e2e "V3: a full round"; app/proof/attacks.txt
- [x] V4 A reviewer agent that did not write the code inspects screenshots of every screen and state
  - Proof: app/REVIEW.md: all 109 of 109 screens and states inspected
- [x] V5 A security agent attacks X1–X7, O9, O14 and B5 and reports
  - Proof: app/SECURITY-REVIEW.md, four rounds; app/proof/attacks.txt
- [x] V6 `BUGS.md` lists each bug found with its fix and test
  - Proof: app/BUGS.md
- [x] V7 `REPORT.md`: what works, what is untested (real phones, real WhatsApp previews and in-app browser, real email delivery), known limits
  - Proof: app/REPORT.md
