# Independent review

By an agent that wrote none of the code. "Proved" means reproduced against a running server; "read" means found by reading only.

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

Row locking and repeat settling; early, timed and skipped reveals; idle groups; streak and 60% arithmetic; the first round's date; spotlight leaving before and after opening; host handover; closed-round refusals; one swap; receipts; pre-reveal secrecy in the API views. Reveal and opening hours were checked for every timezone for a year (only 23:00 on Greenland's clock-change night is off, because that hour does not exist). A production build includes ffmpeg, ffprobe and the card fonts.
