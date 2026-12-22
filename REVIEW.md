# Independent review

By an agent that wrote none of the code. "Proved" means reproduced against a running server; "read" means found by reading only.

## Status after the fixes (22 December, code at `364776e`)

Re-checked by reading the code changes since `00af71c` and looking at all 95 screens in `proof/screens` at 8 sizes. No tests were run in this pass, because qa was using the shared database, so fixes marked "read" were not replayed against a server. The findings below are kept as first written; line numbers in them are from before the fixes.

**Open, high: none. Open, medium: none.** M4 was closed on 23 December by the owner, who chose to keep everyone in the rotation (`DECISIONS.md` D40). No code changed, so the reviewer did not look at it again. M8, found in this pass, is fixed. Lines further down that call M4 open were written before that decision.

**Update, code at `2ce39a1`:** M8 and N1 to N3 were fixed in `a68b240` and checked again on a dev server without a database: `/new` itself, and 12 gallery screens, the six new ones included, at 320x640, 360x640, 375x667, 390x664, 360x740 and 390x844. Accessibility checks (axe) on 16 screens at 3 sizes found nothing.

**Update, code at `2d1410f`:** N5 is fixed, and the changes since `2ce39a1` bring no new high or medium problem. Checked by reading every change, comparing old and new class values with a script (the renames change no value), looking at new screenshots, and running `src/ui/theme.test.ts` and `src/client/recording-limit.test.ts` (12 passed). The new and changed e2e tests were read, not run: they need the database, and `proof/e2e/results.txt` is from `4d16724`, before they were written.

| Item | Status | What was seen |
|---|---|---|
| H1 | Fixed (read) | A claimer who takes a seat from someone with other groups or an email gets a new player for this group only |
| H2 | Fixed (read, screens) | A browser with its own seat elsewhere is refused; the screen asks "Are you Priya?" and warns before replacing a second seat |
| M1 | Fixed (read) | The duplicate's hosting, rounds, recordings and guesses move. One that has really played is refused, not destroyed. Left, low: that person cannot get the old seat back |
| M2 | Fixed (read, screens) | The author can delete a typed answer: "Delete my answer" |
| M3 | Fixed (read, screens) | Removing someone replaces the group link, says so first, then offers the new link |
| M4 | Accepted by the owner | Keep everyone in (D40). The code follows DESIGN §4 |
| M5 | Fixed (read) | Unused recordings go after an hour, at the next upload |
| M6 | Fixed (read) | The seed switches off questions that are not in the file |
| M7 | Fixed (read) | One query each per page, and one signing call |
| L1, L2, L5 | Fixed (read) | Alarm at 09:00; banner on the day itself; timezone must start with a letter |
| L3 | Open, low | Allowed by DESIGN |
| L4 | Noted | The limit is explained in `funnel.sql` |
| S1 | Fixed (read, screens) | A reveal already watched is skipped once the next round opens; otherwise "See today's" comes first and stays in view |
| S2 | Fixed (screens) | Lock it in, the mic and Post are in view at 360x640, 375x667 and 390x664. What it left or caused, N1 and M8, is fixed too |
| S3 | Fixed (read) | Each change of state starts at the top |
| S4 | Fixed (screens) | The question is under the reveal heading; the shared card carries it too (D33) |
| S5, S6, S7 | Fixed (screens) | Warm-up line on 08; names whole at 320 and 360; "Already playing? Sign in" on landing |
| S8 | Accepted, low | Daily post keeps DESIGN §5 wording (D35) |
| S9 | Fixed, low leftover | Bank questions and long names in the gallery. 19 still says "A free Sunday with no plans" |
| S10, S11, S12, S13, S14 | Fixed (read, screens) | |
| S15 | Fixed, low leftover | Questions and screens are curly. A few server messages ("That recording can't be used") are still straight |

### New, medium

*Fixed in `a68b240`. With only the box unticked, "Continue" now scrolls the box and its message into view and focuses the box, at all six sizes and on a second try too. Below is what was found.*

**M8. On a short phone, "Continue" on the first form does nothing and does not say why.** Proved on `/new`. `src/ui/screens/create-group.tsx` (`Dock`), `src/client/containers/new-group.tsx`
"Continue" now stays in view, but the 18+ box is further down. With both names filled in and the box not ticked, a tap sends nothing, does not scroll and leaves the focus on the button.

| Page size | Button top | 18+ box | Error text |
|---|---|---|---|
| 360x640 | 581 px | 637 px, hidden | 689 px, hidden |
| 390x664 | 605 px | 637 px, hidden | 689 px, hidden |
| 375x667 | 608 px | 637 px, hidden | 689 px, hidden |
| 360x740 | 681 px | 637 px, in view | 689 px, hidden |
| 390x844 | 769 px | in view | in view |

This is the first step for every host, and the box always starts empty, so a new host on these phones is likely to meet it.
*Fix:* move the box inside the dock, just above "Continue". Or, when the check fails, scroll to the first field with an error and focus it. Test at 390x664 with only the box unticked.

### New, low

- **N1. Fixed (`a68b240`).** "Save" for a typed answer on 12 was behind the tab bar on short screens. It is now docked above it, and the text box scrolls clear when you type.
- **N2. Fixed (`a68b240`).** "Pick one of the four first." on 12 was half behind the tab bar at 320 and 390x844. It now stands beside or under the mic, whole at every size.
- **N3. Fixed (`a68b240`).** A form error on 02 was printed over the accessories. The dock is now solid when it holds a message.
- **N4. Reworded questions need a reseed.** The curly-quote edit changed the text the seed matches on. A database that is already seeded keeps the old wording until `scripts/seed.mjs` runs; after that a group could see a reworded question again within 180 days. A new database is not affected.
- **N5. Fixed (read; `356da31`, `1c06d77`).** `/` and `/me/account` treated a failed first load as "you have no seat". They now show the offline or error screen with "Try again" unless the server says there is no seat. `/new` and the group link had the same fault and got the same fix. Test: `e2e/12-failed-load.spec.ts`.
- **N6. Fixed (screens; `63b6a7f`).** On 12 at 390x780, "Type it instead" started behind the tab bar and the hint above it was cut. Both now stand beside the mic on any screen shorter than 844px.
- **N7. Fixed (read; `63b6a7f`, `aa93c7d`).** On 16, "Post the reveal" could be tapped again after a share closed, until the server had answered. It now says "Posting…" and is off from the tap until then; a cancelled share turns it back on. "Tease" on 17 had the same fault and got the same fix.

### Requirements

U1, U2, U4, U5, U7, U11, B2, B4 and X12 can be ticked. U1 is about screens being built, shot and compared, which they are. B2's 29 February rule and B4's window were checked by reading the code and its test cases, not by running them. X12 asks only for the pages and their mark; the legal review itself is still to do.

- **U2, tick.** Proof: `src/ui/theme.test.ts` fails on a stray colour, a raw radius or spacing, or a raw size used twice; it passes. A width or position drawn only once may still stand in its screen; the test says so.
- **U7, tick.** Proof: `e2e/12-failed-load.spec.ts` passes in the clean clone (`proof/v1-clean-clone.txt`); every page that loads data goes through `Gate` or handles loading, offline and error itself; the gallery shows those states and the empty ones, with no problem in `proof/screens/report.json`.

**Final line, code at `afd91bc`:** all 106 of 106 gallery screens and states have been inspected by eye: 95 at `364776e`, 6 at `2ce39a1`, and now the last 5 (`16-today-reveal--live`, and 01 and 26 offline and error) plus all six states of 12 again, at 9 sizes. The rest were not looked at again after later changes; `proof/screens/report.json` finds no problem in any of the 106. No high is open. One medium is open: M4, the owner's decision.

**After `ad59798` (D39):** no new high or medium. `?setup=group` opens only for the host, and only before the first answer; the server checks the host again on the rename. Going Back edits the same group and never creates one; the form is locked while it saves; a cancelled share stays on 16. Read, not run: the new e2e tests had no recorded pass yet. The two new states (03 and 12 with the link copied) and 16 posted were looked at in 9 sizes, so 108 of 108 screens and states have been inspected. V4 still holds. Open: M4 (medium, the owner's), and N6 and N7 (low).

**After `63b6a7f` and `aa93c7d`:** no new high or medium. N6 and N7 are fixed. All 109 of 109 gallery screens and states have now been inspected, every one of them at 320x568 in this pass; `02-create-group--edit` and the changed states of 12 at the other sizes too. V4 still holds. The two new e2e tests were read, not run. Open: M4 (medium, the owner's).

## 1. Question bank

All 242 read. Two removed (a plan too pricey for someone; childhood punishments), 18 reworded for grammar with a name, tense, or options that did not answer the question. 240 left, every category has 29 to 31.

## 2. Game rules and data layer

### High

**H1. A seat link hands over the person's whole account, not one seat.** Proved. `src/server/seats.ts:39-47`
Anyone can start a group, get a friend to join it, create that friend's seat link and open it in a fresh browser. They then hold the friend's player: every other group (including host powers), its private answers and all of the friend's recordings. The friend's own browser gets 401. This breaks "answers can be heard only by members of that group" (DESIGN §8).
*Fix:* a host may only move the seat in their own group. If the linked player belongs to any other group, give the claiming browser a new player and move only this group's membership, turns, guesses, answers and media to it, leaving the original login alone elsewhere. Test: a claimer sees exactly one group and the victim keeps the others.

**H2. A seat link opened by the wrong friend permanently merges two people.** Proved. `src/server/seats.ts:31-37, 57-68, 70-106`
`requireNewer` protects only people already in the group who joined earlier. A friend who joined later, or is not in the group, taps "Take my seat" and becomes Riya: their own player is marked "Deleted player", their other groups move to Riya, and Riya is locked out. There is no undo, and links do get pasted in the group chat. The seat screen never says whose seat it is.
*Fix:* refuse when the browser's player has a seat in any other group, or has a saved email. Name the person before the tap ("This is Riya's seat in College idiots. Are you Riya?").

### Medium

**M1. Reclaiming a seat destroys what the person did as the duplicate.** Proved. `src/server/seats.ts:89-105`
Someone loses their seat, rejoins, plays, then opens their seat link. Their answers since rejoining become "Deleted player", those recordings are deleted, their points are lost, and if they were on the spot the round is skipped at once, even though they had answered.
*Fix:* in the same group, move the duplicate's rounds (including the open one), answers, media and non-clashing guesses to the seat, and keep the later `last_turn_at`. Drop only what clashes.

**M2. A typed answer cannot be deleted by the person who wrote it.** Proved (403; not in My recordings). `src/server/rounds.ts:152`, `src/client/containers/story.tsx:45`
Reporting your own says "Delete it instead", which is impossible. Only the host or deleting the account removes it.
*Fix:* let `DELETE /api/rounds/:id/clip` also accept the answer's author, and show "Delete my answer" for typed ones.

**M3. Removing someone does not keep them out.** Proved. `src/server/membership.ts:11-20`, confirm text in `src/client/containers/group-settings.tsx:134`
The removed person rejoins at once with the link already in their chat. The sheet does not say so.
*Fix:* say it, and offer "Remove and make a new link" in the same step.

**M4. People who stopped playing still get the spotlight.** Proved: with 2 active and 2 idle members, 2 of every 4 days are skipped. `src/server/settle.ts:149-156`, `src/core/rotation.ts`
The code follows DESIGN §4 ("the member whose last turn is oldest"), so this is a **decision for the owner**. It directly hurts the day-14 signal: each drop-out kills one day per cycle, for ever.
*Fix, if agreed:* choose among active members, falling back to everyone when fewer than 2 are active. Anyone who guesses again is active again.

**M5. Unused recordings are kept for ever and their owner cannot see them.** Read. `src/server/media.ts:29-33`, `src/server/account.ts:93-104`
If the upload completes but saving the answer fails (round closed, question changed) or the player records again, the file stays `ready` with no answer. Clean-up skips `ready`, and My recordings lists only answered clips. It goes only with the account.
*Fix:* also clean up `ready` media older than an hour with no `answers` row.

**M6. The seed never retires a question.** Read. `scripts/seed.mjs:26-31`
It upserts by `text_second`, so a question removed or reworded in the JSON stays active in any database already seeded. A sensitive question could not be withdrawn, and this review's edits leave the old versions in the shared local database.
*Fix:* in the same transaction, set `active = false` where `text_second` is not in the file, and `active = true` for those that are.

**M7. The story makes about five database or storage calls per entry, one after another.** Read. `src/server/views.ts:206-229`
Twenty entries is roughly 100 round trips. It took 66 ms for a few entries locally; I did not measure a hosted project, but every call will add network time there.
*Fix:* fetch answers, reports, questions and media for the page in one query each, and sign with `createSignedUrls`.

### Low

- **L1. "Remind me" may never alert.** Read. `src/server/birthday-actions.ts:42-58`. The event has no `VALARM`, so it depends on the phone's default for all-day events. Add one at 09:00.
- **L2. Nothing marks the birthday itself.** Read. `src/core/birthdays.ts:27` (D10). The banner runs for 14 days, then vanishes on the day. Show it on day 0 too, without the gift button.
- **L3. A group can lose its first answer for good.** Read. `src/server/groups.ts:87-89`, `src/server/views.ts:162`. If the host leaves or deletes the recording, no one can record a new one, so new visitors have nothing to guess. DESIGN allows it; it weakens the main way groups grow.
- **L4. Switching out of an in-app browser counts one person twice.** Read. `supabase/queries/funnel.sql`. The app advises the switch, and the new browser is a new visitor who opened but the old one never guessed, so "opened → guessed" reads low. Note it beside the result.
- **L5. `+05:30` is accepted as a timezone.** Proved. `src/core/time.ts:36`. Postgres reads the sign the other way round, so the funnel's days would be wrong. Browsers send names, so this needs a hand-made request. Require a name containing a letter.

### Checked and sound

Row locking and repeat settling; early, timed and skipped reveals; idle groups; streak and 60% arithmetic; the first round's date; spotlight leaving before and after opening; host handover; closed-round refusals; one swap; receipts; pre-reveal secrecy in the API views. Reveal and opening hours were checked for every timezone for a year (only 23:00 on Greenland's clock-change night is off, because that hour does not exist). The build's file traces include ffmpeg, ffprobe and the card fonts; my own trial build did not finish, as it stopped on a type error in a test file another agent was still writing.

## 3. Screens and first-time flows

All 28 screens and every state were compared with `design/screens` at 390, and looked at again at 320; a sample also at 768 (4 screens) and 1440 (8). I then played the game as new users on a 360x640 phone with long names, from landing to a skipped day, with my own server and test clock. Everything here was seen running unless marked "read".

The match with the designs is very close, all states exist, no page scrolled sideways, and there were no page errors or 5xx responses. The problems are in real use, on real screen heights, and the gallery hides them.

### High

**S1. Every morning starts with yesterday's reveal, even for people who already saw it.** `src/client/containers/group-today.tsx:51, 90-100`
`seen` is stored only when someone taps the continue button. The evening before, most people have no such button (the next round is not open), so they can never mark it seen. At 08:05 everyone who had watched the reveal got it again instead of today's question. "See today's" is the last button on the screen, at 711-765 px. The tab bar starts at 562 px on a 360x640 screen and 662 px on 360x740, so the button is completely hidden. A friend who taps "Guess what I picked" in WhatsApp lands on an old result with no sign of a new question. This is the daily habit the product depends on.
*Fix:* once the next round is open, skip a reveal this browser has already shown (`animated.<group>` already records that) and go straight to today. For someone who has not seen it, put "See today's" above "Post the reveal".

### Medium

**S2. Main buttons are below the fold on ordinary phones, and the proof cannot show it.** `src/ui/screens/today.tsx`, `proof/screens/shoot.mjs:18`
The 390 shots use 844 px, the iPhone's whole screen. Playwright's own iPhone 14 profile gives the page 664 px. "Lock it in" ends at 664 px with a one-line name, behind the tab bar at 360x640 and touching it at 360x740. With a long name even the fourth option is hidden. On 12 the microphone is hidden at 360x640; on 16 so are Post and the next person.
*Fix:* on short screens shrink the character and its space (`max-height` query), or keep the main button fixed above the tab bar. Add 390x664 and 360x640 to the proof.

**S3. The reveal can open scrolled past its best moment.** `src/client/containers/group-today.tsx` (`Guess.lock`)
On a short phone you scroll down to reach "Lock it in". The page keeps that position (149 px in my run), so the character is cut off as the answer pops. With a long name and the birthday banner the heading and the right answer were off screen too.
*Fix:* scroll to the top whenever the today screen changes state.

**S4. The reveal never says what the question was.** `src/ui/screens/today.tsx` (`RevealScreen`), `src/ui/copy.ts` (`revealPost`)
The screen reads "Priya's pick is in! Wait for the crowd to clear". The design's heading ("Priya calls home!") carried some of that meaning; the generic one does not. Anyone opening it at 9 pm, the next day, or just after joining cannot tell what was asked. The shared card does show the question, but the words sent with it do not, and phones that cannot share files send only the words.
*Fix:* show `result.question.them` in small text under the heading, and put it in the message.

**S5. A visitor who opens a daily post gets a different question.** `src/server/link-preview.ts:34`, screen 08
The preview said "Bela is on the spot: On a road trip, what's Bela's post?" and the page then asked "What will Asha happily overpay for?". The rule is right (daily answers are for members), but it looks like a broken link, at the moment a new friend decides whether to join.
*Fix:* one line on 08 when a round is running: "Bela's question is for the group. Warm up on Asha's, then join."

**S6. Names break in the middle of words in group settings.** `src/ui/screens/group-settings.tsx:80`
At 320 even short names split: "Pri/ya", "Ar/ju/n". At 360, "Priyadarshini" becomes "Priyada/rshini". It looks broken on a common Android width.
*Fix:* put "Seat link" and "Remove" on a second row on narrow screens, or behind one menu button.

**S7. The landing page has no way back in.** `src/ui/screens/landing.tsx:37`
Someone who saved an email and changed phone sees only "Start a group". Sign-in exists at `/me/account`, and other screens link to it.
*Fix:* add "Already playing? Sign in" under the button.

### Low

- **S8. Your own messages talk about you in the third person.** `src/client/containers/group-today.tsx` (`questionPost`, `teaserPost`), screens 06 and 13. "I've answered. Guess what I picked: ... How fast is Priya?" and a card reading "What does Dheeraj put off the longest? Guess, then hear me". The designs say "What do I buy first". Without a first-person form in the bank, neutral words would do: "Priya's up. Guess the pick: ...".
- **S9. The gallery shows words the app never produces.** `/dev/screens`. "What do I buy first on salary day?", "Joined, guessed right" and the quotes on 18 are samples. Use real copy, one long name and one long question, so the proof tests the real thing.
- **S10. A skipped day still says "today" later.** `src/ui/screens/today.tsx` (`DaySkippedScreen`). Opening the app days after the skip reads "No points today". Say "No points for that one".
- **S11. Between the reveal and 08:00 nothing says when the next question opens.** Screen 16 at 07:30 says "Today: Chirag is on the spot" with no button. Add "Opens at 8 am".
- **S12. Reveal time needs a Save far below it.** Screen 24. The choice highlights at once, but Save sits under the whole member list, and leaving the page loses it. With 20 members it is a long way down. Read.
- **S13. The seat screen does not name anyone.** Screen "seat". See H2.
- **S14. Leaving says "unless you delete them first".** Screen 28. Not possible for typed answers; see M2. The privacy page only promises it for recordings.
- **S15. Straight and curly apostrophes are mixed.** 16 heading, 19 backdrop, several notices, and some questions.

### Before launch, already known

Privacy and Terms still show "Draft. Needs legal review before launch."

### What works well

Guessing before any signup, the seat link sheet's warning, saying plainly that anyone with the link can hear the first answer, clear error and offline states that keep what was typed, and a consistent, funny voice. The character changes make the state clear without reading.
