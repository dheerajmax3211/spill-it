# Bugs

Every bug found while building version one, with the commit that fixed it and the test that guards it.

- **Found by:** *review* is `REVIEW.md`, *security* is `SECURITY-REVIEW.md`; the ids are theirs. Both use S numbers, so security's are written SEC-S1 and so on.
- **Test:** the file, then the test's name. Those in `src`, `tests/server` and `e2e` run in `pnpm verify`.
- **Attack tests** (`tests/security/attacks.test.ts`) need a production build and are run by hand. They repeat most SEC rows.
- **Script** means a check in `proof/screens` that is run by hand, not by `pnpm verify`.
- **No test** means nothing would fail if the bug came back.

## Seats, access and privacy

| Bug | Found by | Fix | Test |
|---|---|---|---|
| A seat link handed over the person's whole account, not one seat | review H1, SEC-S1 | `570236b` | `tests/server/seats.test.ts`: "does not hand over the person's other groups, hosting or recordings" |
| A host could read the spotlight's answer early by claiming their seat | SEC-S1 | `570236b` | `tests/server/seats.test.ts`: "does not show the spotlight's answer, recording or not, to whoever took the seat before the reveal" |
| Opening someone else's seat link merged or deleted the wrong person | review H2, SEC-S2 | `570236b` | `tests/server/seats.test.ts`: "refuses a friend from outside who hosts their own group, and takes nothing from them" |
| The seat screen did not say whose seat it was | review H2, S13 | `570236b`, `798b51f` | `tests/server/seats.test.ts`: "names the seat and what it would replace, and asks before replacing" |
| The host, or a member who was there first, was removed as a "duplicate" when they opened a seat link | core | `b5f6404` | `tests/server/membership.test.ts`: "never treats the host, or anyone who was there first, as the duplicate" |
| Getting a seat back destroyed what was done as the duplicate | review M1 | `570236b` | `tests/server/seats.test.ts`: "keeps the pending guess and earlier history, and clears only the replaced seat" |
| A removed member could walk back in with the old link | review M3, SEC-S3 | `570236b`, `798b51f` | `tests/server/hardening.test.ts`: "gets a new group link with the removal, and the old one stops working" |
| A seat link outlived the host who made it | SEC-S7 | `570236b` | `tests/server/seats.test.ts`: "dies when the host who made it leaves" |
| A former member saw the group's new name | SEC-S9 | `570236b` | `tests/server/hardening.test.ts`: "does not learn the group's new name from their recordings" |
| A host could read a guesser's pick early by claiming their seat | SEC-S13 | `bc661d4` | `tests/server/seats-round2.test.ts`: "is not shown to a login attached afterwards" |
| Deleting an account left a named copy behind | SEC-S14 | `bc661d4` | `tests/server/seats-round2.test.ts`: "is cleared when the original account is deleted, and so is a copy of the copy" |
| A group joined during a claim was handed to the claimer | SEC-S15 | `bc661d4` | `tests/server/seats-round2.test.ts`: "makes a join and an email wait, so the claimer gets neither" |
| Whoever took a seat could hear the answer of a skipped round | SEC-S16 | `bc661d4` | `tests/server/seats-round2.test.ts`: "is not in the recordings of whoever took the seat, even once its round is skipped" |
| A second claim showed the pick the first one hid | SEC-S17 | `b51893e` | `tests/server/seats-round2.test.ts`: "is not re-dated by replacing the seat that was claimed" |
| Deleting an account also deleted what the claimer of its seat did elsewhere | SEC-S18 | `b51893e` | `tests/server/seats-round2.test.ts`: "leaves the holder's own group, name, answers and recordings" |
| A guess or answer sent during a claim was shown to the claimer | SEC-S19 | `101def6` | `tests/server/seats-round2.test.ts`: "for an answer, and for leaving the group"; attack test "S19: a guess on its way while the seat is claimed is not shown to the claimer" |
| After a seat was taken over, the screen asked for the guess again | ui | `965a57b` | Script `screen-changes.mjs`: "a seat taken over after its guess waits, instead of asking for the guess again" |
| An email was saved without any code being sent | core | `e68522c` | `tests/server/email.test.ts`: "keeps the seat across browsers, with wrong and expired codes refused" |
| A code from someone else's request moved the browser into their account | SEC-S6 | `570236b`, `bc661d4` | `src/client/supabase.test.ts`: "restores the session and says so when the code belonged to someone else's request" |
| A typed answer could not be deleted by the person who wrote it | review M2 | `570236b`, `798b51f` | `tests/server/hardening.test.ts`: "shows as removed; other members cannot do it" |
| An author who had left could no longer delete their typed answer | security, second round | `bc661d4` | `tests/server/seats-round2.test.ts`: "can still remove their typed answer" |

## Recordings, database and server

| Bug | Found by | Fix | Test |
|---|---|---|---|
| Finishing one upload twice at once failed | core | `b5f6404` | `tests/server/audio.test.ts`: "completing twice at once is safe" |
| A recording deleted while it converted stayed in storage | SEC-S4 | `570236b` | `tests/server/hardening.test.ts`: "when it is deleted while converting" |
| An upload link still worked after its recording was deleted | SEC-S5 | `570236b` | `tests/server/hardening.test.ts`: "when its upload URL is used again" |
| One upload could start many conversions | SEC-S8 | `570236b` | `tests/server/hardening.test.ts`: "converts once however many times completion is asked for at once" |
| Unused recordings were kept for ever | review M5 | `570236b` | `tests/server/hardening.test.ts`: "are cleared an hour later, and answered ones are kept" |
| Some bad input gave a server error | SEC-S10 | `570236b`, `bc661d4` | `tests/server/hardening.test.ts`: "handles NUL characters, odd cursors and invisible names" |
| Opening a group page did not count as a link lookup for the rate limit | core | `b5f6404` | `tests/server/limits.test.ts`: "link preview metadata on the group page stops once the address is over the limit" |
| Several queries were sent at once on one connection, which the hosted pooler does not allow | core | `a81e54d` | No test |
| A question removed or reworded in the file was still asked | review M6 | `570236b` | `tests/server/setup.test.ts`: "applies every migration and seeds, twice over" |
| The story made about five calls for each entry | review M7 | `570236b` | `tests/server/hardening.test.ts`: "costs the same number of database and storage calls however long it is" |
| A spotlight who left before guessing opened did not end the round | core | `f73b12c` | `tests/server/membership.test.ts`: "skips a round that has not opened yet, and gives the next one the following day" |
| "Remind me" might never alert | review L1 | `570236b` | `tests/server/birthdays.test.ts`: "B2–B4, B6, B7: soonest first, reminder, banner and gift request for friends only" |
| Nothing marked the birthday itself | review L2 | `570236b` | `tests/server/birthdays.test.ts`: "L2: marks the day itself with the banner, without the gift button" |
| `+05:30` was accepted as a timezone | review L5 | `570236b` | `src/core/time.test.ts`: "isTimezone: a named zone only" |
| Two server tests failed by chance | core | `3820332` | Not needed: the fault was in the tests |

## Screens and flows

| Bug | Found by | Fix | Test |
|---|---|---|---|
| Changing screens crashed the app in newer Chrome, because an effect returned what `scrollTo` returned | qa | `532fe76` | ESLint rule `no-restricted-syntax` in `eslint.config.mjs`; every e2e test fails on an uncaught error; script `screen-changes.mjs` |
| The mic recorded before an option was picked | qa | `b0e919b` | `e2e/05-audio.spec.ts`: "03 12: tapping the mic before picking an option never leads to a recording that cannot be used" |
| "The question was swapped" vanished as the new question loaded | qa, R9 | `b0e919b` | `e2e/03-rules.spec.ts`: "R9: one swap, and a guess at the swapped question is turned away" |
| Long names without a space ran out of buttons and the birthday banner | qa, U8 | `b0e919b` | `e2e/09-layout.spec.ts`: "U8 12–28: a day, the story and settings, with the longest names, at 320 to 1440" |
| The question and reveal posts were not worded as DESIGN §5 | qa, W1 | `b0e919b` | `src/ui/words.test.ts`: "words the daily question post as DESIGN §5 does"; `e2e/02-three-days.spec.ts`: "DESIGN §5: the reveal post, word for word" |
| 06, 13 and 17 did not go on to the next screen after a share or copy | qa, U9 | `b0e919b` | `e2e/10-prototype-links.spec.ts`: "U9 row 1: after sharing or copying the link, the waiting room is next" |
| A visitor's teaser guess was lost on reload | ui | `4fc66b4` | `e2e/01-start-and-join.spec.ts`: "O3 O7 O8 O9 O12 O13 O16 R2: visitors guess, hear, join, and the third one starts the show" |
| The birthday arrows could not be tapped | ui | `4fc66b4` | `e2e/06-seat-and-account.spec.ts`: "O13: a visitor can save a birthday straight after joining" |
| A quick tap on "Post the reveal" sent the words without the card | ui | `7e55603` | No test: the e2e test waits for the card before it taps |
| Every morning started with yesterday's reveal | review S1 | `798b51f` | Script `flows.mjs`: "next morning, a reveal already watched does not stand in front of today" |
| Main buttons were below the fold on ordinary phones | review S2 | `798b51f` | Script `shoot.mjs`: "main action off screen" and "main action covered" |
| The reveal could open scrolled past its best moment | review S3 | `532fe76` | Script `screen-changes.mjs` checks the top of the first-answer and spotlight screens. The reveal itself: no test |
| The reveal did not say what the question was | review S4 | `798b51f` | No test |
| A visitor from a daily post met a different question, unexplained | review S5 | `798b51f` | No test |
| Names broke in the middle in group settings | review S6 | `798b51f` | No test: the layout checks do not see a break inside a word |
| The landing page had no way back in | review S7 | `798b51f` | No test |
| The teaser post spoke about its sender in the third person and then said "me" | review S8 | `798b51f` | `src/ui/words.test.ts`: "words the daily question post as DESIGN §5 does" |
| The gallery showed words the app never produces | review S9 | `798b51f` | No test |
| A skipped day still said "today" later | review S10 | `798b51f` | `e2e/02-three-days.spec.ts`: "V2: four friends play three days" |
| Nothing said when the next question opens | review S11 | `798b51f` | `e2e/02-three-days.spec.ts`: "V2: four friends play three days" |
| Save was far below the reveal time it applies to | review S12 | `798b51f` | Script `shoot.mjs`: "main action off screen" |
| Leaving promised a deletion that typed answers did not have | review S14 | `798b51f` | The deletion: `e2e/08-story.spec.ts`, "18: a typed answer can be reported and removed too". The wording: no test |
| Straight and curly apostrophes were mixed | review S15 | `798b51f`, `364776e` | No test: the e2e tests accept both |
| Two questions could hurt someone; 18 had awkward grammar or options | review, question bank | `3f5bab1` | No test |
| On a short phone, "Continue" did nothing and did not say why | review M8 | `a68b240` | Script `shoot.mjs`: "message hidden", on `02-create-group--adult` |
| Save for a typed answer was behind the tab bar | review N1 | `a68b240` | Script `shoot.mjs`: "main action covered", on `12-today-spotlight--typed` |
| "Pick one of the four first." was half behind the tab bar | review N2 | `a68b240` | Script `shoot.mjs`: "message hidden", on `12-today-spotlight--no-pick` |
| A form error was printed over the accessories | review N3 | `a68b240` | No test |
| `/` and `/me/account` treated a failed load as "no seat" | review N5 | `356da31` | `e2e/12-failed-load.spec.ts`: "N5 U7: the front page offers to try again, not a new group, when it cannot tell who is asking" and "N5 U7: saving an account does not show an empty form when the seat could not be loaded" |
| `/new` and the group link did the same | ui | `1c06d77` | `e2e/12-failed-load.spec.ts`: "N5 U7: the new-group form waits until it knows whether this browser has a seat" and "N5 U7: on a group link, someone with a seat elsewhere is not asked who they are from scratch" |
| Radii and spacing were written as raw values in the screens | review U2 | `f771e8c` | `src/ui/theme.test.ts`: "no radius or spacing is written as a raw value" |
| At 360x640 the reveal character went under the top bar | ui | `2d1410f` | Script `shoot.mjs`: "character under the top bar" |
| At 360x640 the box for a typed answer went under Save | ui | `2d1410f` | Script `shoot.mjs`: "behind a docked bar" |
| "Type it instead" and its hint on 12 were behind the tab bar at 390x780 | review N6 | `63b6a7f` | Script `shoot.mjs`: "behind a docked bar" |
| At 320x568, controls on 03, 10 and 12 started under a bar or off the screen | ui | `63b6a7f` | Script `shoot.mjs`, which now includes 320x568 |
| "Post the reveal" could be tapped again while the first post was being recorded | review N7 | `63b6a7f` | `e2e/10-prototype-links.spec.ts`: "U9 row 3: 16 cannot be tapped a second time while a sent post is still being recorded" |
| "Tease" on 17 had the same fault | ui | `aa93c7d` | `e2e/10-prototype-links.spec.ts`: 'U9 row 3: 17 "Tease" cannot be tapped a second time while it is being recorded, and a closed share re-enables it' |

## Still open or accepted

| Item | Found by | Status |
|---|---|---|
| People who stopped playing still get the spotlight | review M4 | Accepted: the owner chose to keep everyone in (D40) |
| A group can lose its first answer for good | review L3 | Accepted: DESIGN allows it |
| Moving out of a chat app's browser counts one person twice | review L4 | Accepted, noted in `funnel.sql` (`570236b`) |
| Rate limits trust the caller's headers unless the host overwrites them | SEC-S11 | Accepted, explained in `DEPLOY.md` |
| The local stack listens on every network interface | SEC-S12 | Accepted, warned about in `README.md` |
| With Colima and the project outside the home folder, sign-in emails use Supabase's default form | clean-clone run | Documented in `README.md` (`2ce39a1`); `tests/server/email.test.ts` fails there |
| Reworded questions need a reseed, and may then repeat once within 180 days | review N4 | Accepted; a new database is not affected |
