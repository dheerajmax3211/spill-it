# Security review

Independent attack on a production build (`next build`, `next start` on port 3300, Next 16.5.3) with the local Supabase, 2026-12-22. The build was of commit `8ba62c7`. `f73b12c` and `7e55603` landed later and were not attacked; neither touches the code behind a finding, except that `removeMember` (S7) now skips a round differently. Line numbers are as of `7e55603`. The application code was not changed.

## After the seventh round (builder's note, 2026-12-23; not re-reviewed)

Two small changes were made after the last pass, each with a test that failed first: `attach` now holds the login before adding it, so a release in the same instant gives "failed" instead of a server error (S25, first half), and `/api/me/email` accepts accented addresses.

Accepted and left open, both low: S25's second half (a login with an email and no seat, removed while its browser is open, is refused for up to an hour when joining) and the S23 remainder (a stranger who signs the address up in the gap after the release, on both presses, can still cost the player the seat).

## Seventh round: `POST /api/me/email` and the S22-S24 fixes, 2026-12-23

Attacked as uncommitted work on `2ddd46e`: a production build of a copy on port 3300. **Nothing high or medium is open. S22 is closed. S23 and S24 are closed as reported, each with a small remainder. One new low finding, S25.** Real Google was not used.

| Finding | Status | How it was re-attacked |
|---|---|---|
| S22 low | **Closed** | Two seats saved with one account 0 to 6 ms apart, ten times: always `done` and `taken`, both seats kept |
| S23 medium | **Closed as reported; a low remainder** | A stranger's sign-up is removed and the address saves at the first try, also with six loops signing it up nonstop (5 of 5). Remainder below |
| S24 low | **Closed for the race; the rest accepted** | A save forced to land during deletion fails and leaves no address. Twelve unforced: no login left behind by a deletion that succeeded. Approving at Google *after* deleting still leaves the address until it is released, used again, or cleared by the query in `DEPLOY.md` |

**S23, what is left (low).** `verifyEmailCode` still does not check that a sign-in code led to a seat. If a stranger signs the address up again between the release and the next call, on *both* presses, the player still ends on a login with no seat. I had to place the sign-ups in the gap by hand. **Fix:** if the new login has no seat and there was a session before, put the old session back.

### S25 (low): a stranger can remove a login in the middle of being used
**Where:** `src/server/logins.ts` (`releaseEmail`), `src/server/oauth.ts` (`attach`). The endpoint needs only an address. No seat is lost in any of these cases.

- **During a Google save.** A release 0 to 6 ms after the browser lands makes `attach` fail on a foreign key, and the player sees raw JSON with a 500 (3 of 3). Before landing, it gives an ordinary `failed`. Trying again works. **Fix:** in `attach`, take the login `for key share` first and return false if it is gone.
- **Someone with an email but no seat.** Their login is removed, but the browser keeps its session, so joining a group answers 401 "Join a group first". By reading the code this lasts until the access token expires, up to an hour, because `ensureSession` sees a session and starts no new one. This state is rare. **Fix:** when joining or creating answers 401, forget the session, start a new one and try once more.

### The new endpoint, otherwise

| Attack | Result |
|---|---|
| Releasing an address that has a seat | Login and seat stay |
| Racing a join, 0 to 27 ms, ten times | Either 401, or 200 with the seat kept. Never 200 and then lost |
| What the answer reveals | The body is always the same. An address with a seat takes longer (median 6.5 against 4.1 ms), but Auth already says openly whether an address has a login, so nothing new is learned |
| Wildcards, SQL, NUL, arrays, another site's Origin | 400, or 403 for the Origin. Upper case is matched correctly |
| Many calls | Refused after 60 an hour per address (S11 applies to how the address is read) |
| A stranger signing up the address after the code is sent | Entering the code fails with a wrong "You're offline" message, the seat is kept, and a second try works. It can be repeated as a nuisance |
| `google_switch` missing | Treated as saving: `taken`, seat kept |

**Not security:** the endpoint refuses accented addresses such as `jo@münchen.de`, so those can no longer be saved or signed in with by code. Auth itself accepts their form.

**The fetch stub in `attacks.test.ts` is sound.** It only sends the app's own paths to the build and adds the Origin a browser would. With the release turned into a no-op, the S23 test fails on its real assertion, so it still catches the fault. These calls carry no address header and share one limit of 60 an hour, so many runs within an hour could fail with 429.

`tests/security`: 34 of 34 pass. The project's own suite was not run.

---

## Sixth round: the reworked Google sign-in, 2026-12-23

Attacked as uncommitted work on `2ddd46e`: a production build of a copy on port 3300, with Auth running with manual linking off. **S20 and S21 are closed. Open: one medium (S23) and two low (S22, S24).** S23 is in the email-code path and is older than Google sign-in. Real Google was not used.

| Finding | Status | How it was re-attacked |
|---|---|---|
| S20 medium | **Closed** | `linkIdentity` is refused by Auth. A saving address approved by someone else gives the sender no address and no login, and the other person can still save with that account |
| S21 low | **Closed** | Ten joins raced against a sign-in 0 to 30 ms later: no join answered 200 and then lost its seat. A join that loses the race gets 401 or 500; the 500 is a foreign-key error and could be a 401 |

### S22 (low): two seats saved with one Google account at once: one browser is moved to the other's seat
**Where:** `src/server/oauth.ts`, the last lines of `finishSignIn`. Two browsers with different seats save with the same account. Both see a login with no seat; one attaches it. For the other, `attach` returns false because the login is taken, `removeIfSeatless` returns false because it now has a seat, and the answer is `done` with the other seat's session. Its own unsaved seat is lost without a question (S6). It happened in 7 of 10 tries landing 0 to 6 ms apart; an outsider cannot cause it. One login never held two seats. **Fix:** when `saving` is set and `attach` fails, look the login up again, and answer `taken` if it belongs to another player. Never `keep` there.

### S23 (medium): a login with no seat makes the email code cost a player their seat
**Where:** `src/client/supabase.ts`, `sendEmailCode` and `verifyEmailCode`. "That email already has a seat" is said whenever Auth knows the address, seat or not.

1. A stranger signs up the victim's address with a password, using only the publishable key.
2. The victim, with an unsaved seat, asks for a code. They are told the address already has a seat, and to send again to switch.
3. They do, and enter the code. The browser is now on a login with no seat, and the way back to their own is gone.

The stranger gets nothing. The victim was warned they could lose the seat, but for a false reason, and only a new seat link from the host brings it back. It also happens with no attacker: a Google trip approved but not finished leaves the same kind of login. So does approving an S20 address. If that browser then tries Google, its login is deleted and joining a group answers 401. It is medium because it needs no timing and is cheap to repeat for many addresses. **Fix:** after a sign-in code, check on the server that the new login has a seat. If it has none and this browser had one, attach it as the Google callback does, or put the old session back. Saving with Google already gets this right.

### S24 (low): a Google login can outlive a deleted account
**Where:** `src/server/account.ts` (`erase`) and `src/server/oauth.ts`. Two ways leave a login with the person's address in Auth, with no seat: approving at Google after deleting the account in another tab (12 of 12), and a save landing between `erase` reading the logins and removing them (run once, order forced by a lock). It opens nothing, and signing in with Google again removes it. Until then the address is kept after deletion, and S23 applies to it. **Fix:** read the logins inside `erase`'s transaction after locking the player, and clear logins that have an email but no seat after an hour, for example at each callback.

### What held

| Attack | Result |
|---|---|
| Seat claim against saving, both orders forced by a lock, and 8 unforced | Claim first: saving fails and the login is removed. Save first: the owner keeps the player and the claimer gets a copy. Never both on one player |
| `since` (S13, S17) | A claimer who saves, opens the seat elsewhere, or adds a second account still cannot see the hidden pick. An owner still sees their own |
| Removing the anonymous login | One with an email is kept and still works. Deleting the account removes both logins |
| `google_save` removed or expired | Without it, a save moves the browser to the account's other seat unasked. Not reachable by waiting: the cookie lasts 10 minutes and Auth refuses the trip after 5. It depends on that Auth setting, so it would be safer to set a cookie for *switching* and treat its absence as saving |
| `google_save` set by an attacker | They would need to write cookies on this site. It only makes a sign-in keep the current seat. The code still has to come from a trip this browser started |
| Password sign-up on the victim's address, then saving with Google | The seat is kept, the password stops working |
| Two sign-ins at once with an account that has no seat | Both `none`, nothing left behind |

### Tests

`tests/security`: 32 passes and 2 expected failures (S22 in `google.test.ts`, S23 in `attacks.test.ts`). The rewritten cases in `google.test.ts` were not weakened. One expected `none` where the build answers `failed`: deleting the account also clears the cookie needed to finish the trip. I corrected that, and added S13 after saving. The fault in `authUserId()` affected no earlier result: "same seat" was read from `/api/me`, and S6 from its own client. The project's own suite was not run.

---

## Fifth round: Google sign-in (D42), 2026-12-23

Attacked as uncommitted work on top of `2ddd46e`: a production build of a copy on port 3300, the real local Auth server (gotrue v2.199.0), and the `gitlab` stand-in for Google. **One medium (S20) and one low (S21) are open. No way was found to get into a seat someone already has.** Fix S20 before switching Google on. S19 is closed: its test passes.

Real Google was never used, so its consent screen, and what it says about an address being verified, are untested.

### S20 (medium): a "save" link sent to someone else ties their Google account to the sender's seat
**Where:** `src/client/supabase.ts` (`startGoogle`, `linkIdentity`) and `enable_manual_linking` in `supabase/config.jsonc` and `DEPLOY.md`. Auth finishes the link itself, before `/auth/callback` runs, and does not check that the browser coming back is the one that started. The code exchange in `src/server/oauth.ts` protects signing in, not linking.

1. The attacker, with a seat, calls `linkIdentity` using the publishable key and sends the resulting provider address to the victim.
2. The victim agrees with their own account. Their browser lands on "Couldn't sign in with Google", and their own seat is untouched.
3. The attacker's login now has the victim's account linked and their address as its confirmed email. The attacker can read that address and the account's name.
4. The victim later saves their own seat with Google: `taken`. They continue as the screen suggests and land in the attacker's seat, losing their unsaved one.
5. The victim joined another group from there; the attacker opened that group too (200).

It needs the victim to open the link and agree at Google, to what is really Spotlight. A Google account already saved to a seat is not affected.

**Fix:** turn manual linking off, and save a seat with `signInWithOAuth`, whose code only works in the browser that started it. When the callback finds a new login with no seat, and this browser has a seat and asked to save (a short-lived cookie set at the start), attach the new login to that player in `identities`. Do it under the player's lock (S15), keep the old `created_at` (S13, S17), and retire the anonymous login. Checking in the callback after `linkIdentity` is not enough: the attacker never needs the callback. Removing the app's own call is not enough either: the setting itself must be off.

### S21 (low): the callback can delete a login that has just got a seat
**Where:** `src/server/oauth.ts`, end of `finishSignIn`. It looks for an `identities` row, then deletes the login in a separate call. Someone with a login that has Google but no seat joins a group in one browser while signing in with the same Google account in another. With the sign-in 8 to 16 ms after the join, 3 of 3 tries answered the join 200 and then lost the login and the seat; at 20 ms and later, 5 of 5 were fine. A login like that is rare (for example, its seat was claimed while Google was being linked), and an outsider cannot cause this. **Fix:** in one transaction, lock the `auth.users` row, look again, and delete only if there is still no seat.

### Attacks that failed

| Attack | Result |
|---|---|
| Sending someone a *sign-in* link, or a callback with another browser's code | `failed`, nobody signed in |
| Another login's tokens in the address fragment (`/me/account#access_token=...`), in Chromium | Ignored, same seat |
| Signing up the victim's address with a password first | No way in: the password stops working. The victim is wrongly told "already has a seat" once; continuing says there is none, and saving then works |
| A stranger's pending email change to the victim's address | Victim signs in and saves normally; the stranger's login does not get the address |
| A code sent to a mistyped address, used after Google is linked | Refused: linking cancels the pending change |
| Signing in with an unverified address equal to a saved one | Refused |
| Silent seat swap (S6) | Saving never changes the login. A crafted `?google=taken` link makes the next tap a sign-in, but the warning is shown, and with no other seat nothing changes |
| Seat claim while a link is under way | The claimer gets the seat, as O14 allows for a seat with no email, but not the address or the Google login. A seat linked first keeps its player |
| Getting back in after deletion | Other browsers signed out, a link under way fails with `user_not_found`, signing in gives `none` |
| `unlinkIdentity` straight against Auth | The only identity cannot be removed; a removed one no longer opens the seat |
| Open redirect: `next`, `redirect_to`, `X-Forwarded-Host`, Auth's own `redirect_to` | Always our own address |
| The `gitlab` stand-in from the network | Sign-in can be started through the Mac's network address, but with nothing on port 3199 it fails, and during a test run a forged code is refused |

The stand-in adds nothing for the network beyond S12, where the database itself is already reachable. A program on this Mac that listens on 3199 could sign in as anyone locally. It must never be on in the hosted project, as `DEPLOY.md` says.

Tests: `tests/security/google.test.ts`, 3 passes and 1 expected failure (S20). S21 has no test. `attacks.test.ts` passes 27 of 27 on this build. The project's own suite was not run.

---

## Fourth round: commit `b51893e`, 2026-12-22

Only S17, S18 and variations. **No high or medium finding is open.** One new low finding, S19, in the same area. The attack suite gives 26 passes and 1 expected failure (S19).

| Finding | Status | How it was re-attacked |
|---|---|---|
| S17 medium | **Closed** | Three claims in a row in one window, and a second window claiming the same seat again: the pick stays hidden. Someone replacing their own second seat still sees their own pick |
| S18 low | **Closed** | Holders with a group of their own, or an email, keep their login, that group and their answers. The deleted person's recording file, typed answer, name and birthday are gone from the copy, a copy of it in the same group, and a copy of it in another group. A copy with nothing of its own is deleted |

What is left of S18: if the holder of a copy with nothing of its own joins a first group while the original account is being deleted (0.1 to 0.4 s here), the copy can still be deleted with it. It loses only that new group, and nobody can aim it. Accepted unless you want `hasOwn` checked again under the player's lock.

### S19 (low): a guess or answer sent during a claim is shown to the claimer
**Where:** `src/server/rounds.ts:18-28` (`changeRound`), with `src/server/views.ts:123-124`. The request's login is checked before it waits for the group's lock, and not again afterwards. When a claim hands over the player itself, a guess waiting behind it is saved *after* the claimer's `since`, so it counts as the claimer's own.

1. The host claims V's seat in a private window.
2. V's guess arrives within about 35 ms of that. V gets 200.
3. `today` in the private window returns V's pick before the reveal. The same goes for the spotlight's answer, text included.

It happened every time a guess was sent 0 to 30 ms after the claim, with no help from the database, and never from 40 ms on (V is then signed out). A slower database makes the window longer. The host cannot see when V is about to tap and gets one try per link, so it is low. The answer case was run only with the order fixed by a lock.

**Fix:** in `changeRound`, once the group is locked, check that this login still belongs to this player, and answer 401 if not.

### What can be ticked now

| Item | Tick? | Basis |
|---|---|---|
| **X4** | **Not yet** | S19 is low, but it does show another person's pick. Yes once its test passes |
| **X10** | **Yes** | S14 and S18 closed |

The project's own test suite was not run in this round.

---

## Third round: commit `902ac2c`, 2026-12-22

Server fixes are from `bc661d4`; `902ac2c` builds as committed, type check included. **Nothing high is open. One medium (S17) and one low (S18) are new**, both in seat claims. The attack suite gives 24 passes and 2 expected failures (S17, S18).

| Finding | Status | How it was re-attacked |
|---|---|---|
| S6 low | **Closed** | Real client code: the mixed-up code is undone and the session still works; the next try warns that the address already has a seat; only a further request sends a sign-in code |
| S10 low | **Closed** | Cursors for years -271821, +275760, 0001, 1000 and 9999, month 13 and 31 February: 400 or 200, never 500 |
| S13 medium | **Closed as reported, bypassed by S17** | One claim hides the pick, and guessing again is refused without showing it |
| S14 medium | **Closed** | A copy, and a copy of that copy: name and birthday gone from all. Deleting a copy leaves the original. 18 claims raced against a deletion: no name left. A replaced second seat loses its name and birthday |
| S15 low | **Closed** | With the claim held open by a database lock, the member joined or created a group: the claimer did not get it. An email verified before the claim keeps the member's account. Six unassisted races: no deadlock, no 500 |
| S16 low | **Closed** | The claimer sees no recording of a skipped round; the owner's own login still does |

An author who has left the group can now remove a typed answer; another former member and an outsider get 404.

### S17 (medium): a second claim shows the pick the first one hid
**Where:** `src/server/seats.ts:118-121` (`claimSeat`). On a confirmed replacement, every guess of the browser's old seat in an unfinished round is re-dated to now, on the assumption that this browser made it. That is false if the old seat was itself claimed.

1. Four members; a newer member V guesses. An older member X, not the host, has not guessed.
2. The host claims V's seat in a private window. `myGuess` is null, as intended.
3. In the same window the host claims X's seat with `confirmReplace: true`.
4. `GET /api/groups/:id/today` there returns `myGuess: 2`, V's pick, before the reveal.

It needs V to count as a duplicate: joined after X, no email, no other group, no finished guess. It is noticeable, because V loses their seat. **Fix:** re-date only guesses this login could already see: add `and g.created_at >= ${browser!.since}` to that update.

### S18 (low): deleting an account also deletes what the claimer of its seat did elsewhere
**Where:** `src/server/account.ts:57-67` (`deleteAccount`), decision D37. The deletion covers the whole copied player, including its logins and groups joined after the claim.

1. A has another group (or an email), so a claim of A's seat makes a copy. Bob claims it, then creates a new group and answers there.
2. A deletes their account. Bob is signed out and removed from that group, the login is deleted and the answer is gone. It cannot be undone.

Bob must first have said "Yes, I'm A", and for one person with two browsers this is the wanted result, so it is low. By reading the code, an email on Bob's login would not help; that was not run. **Fix:** if the copy has a membership in another group or an email, clear only what came from A (name, birthday, and the copied group's recordings, typed answers and membership) and keep the login and the rest. If D37 is kept as it is, this is an accepted risk.

### Client code (`798b51f`)
No problem found, by reading. The seat page names the seat, says which second seat is removed, sends `confirmReplace` only after showing that, offers no button when the claim would be refused, and claims on a tap only. Switching accounts and deleting one end as intended. No raw HTML is inserted anywhere. The screens were not clicked through in a browser. On this build the four private values in `.env.local` are not in the browser files, the test clock and gallery are 404, and the security headers are present.

### What can be ticked now

| Item | Tick? | Basis |
|---|---|---|
| **X4** | **No** | S17. Yes once it is fixed and its test passes |
| **X10** | **Yes** | S14 closed. S18 deletes too much, not too little |

The other verdicts stay as in the second round. The project's own test suite was not run in this round.

---

## Second round: commit `570236b`, 2026-12-22

**Nothing high is open.** S2-S5 and S7-S9 are closed. S1 is closed as reported, but variations of it remain (S13, S15, S16). S6 is still open on the second try. S10 has one harmless case left. S13-S16 are new.

`570236b` does not pass `next build` on its own: `src/app/dev/screens/sample.ts:52` lacks the new `mediaId` (TS2322). The uncommitted UI work fixes it. I tested an exact copy of the commit with the build's type check switched off.

| Finding | Status | How it was re-attacked |
|---|---|---|
| S1 high | **Closed as reported** | After a claim, typed and voice answers are hidden in today and recordings; other groups 404 or absent. Variations: S13, S15, S16 |
| S2 high | **Closed** | Outsider, outside host, own host and an earlier member: refused or asked first, and the link stays usable. `confirmReplace: true` does not force it |
| S3 medium | **Closed** | Old link: info, join, teaser and picture 404, old seat link 410. The new link appears in nothing the removed person can fetch |
| S4 medium | **Closed** | Deleted 0 to 500 ms into a conversion at 11 points, four of them by deleting the account: no file left |
| S5 medium | **Closed** | Trigger refuses the URL after finish, failure, recording deletion and account deletion, also by resumable upload. No stray bytes among 151 files on disk. Not callable through the API |
| S6 low | **Open on retry** | See below |
| S7 low | **Closed** | 410 after the host leaves |
| S8 low | **Closed** | Ten calls for one upload: 1 process. Eight different uploads still run 8 at once, bounded by 30 uploads an hour each |
| S9 low | **Closed** | "A group you left" |
| S10 low | **Closed but one** | A story cursor dated `-271821-04-20` still gives 500. Bound the year in `readCursor` |
| S11, S12 low | **Documented, not changed** | Not re-attacked |

### S6, what is left (low)
**Where:** `src/client/supabase.ts:57-73`. Run with the real client code: the first wrong code is undone and the victim is told "Send yourself a new one". By then the address is confirmed on the attacker's account, so the next try gets `email_exists`, falls back to a sign-in code, and that code moves the browser into the attacker's player with no check. **Fix:** when a browser that has a seat falls back to signing in, say that the address already has a seat and ask before switching.

### S13 (medium): a host can read a guesser's pick before the reveal
**Where:** `src/server/views.ts:135`. Claim the seat of someone who has guessed; `today` returns their `myGuess`. The S1 fix covers only the spotlight's answer. This breaks "nobody gets another's pick" (X4). **Fix:** apply the same `viewer.since` test to `myGuess`, and tell the screen "you have guessed" without the pick.

### S14 (medium): deleting an account leaves a named copy behind
**Where:** `src/server/seats.ts:109-131` (`copyOf`). When the member has another group or an email, a claim copies their name, birthday and that group's history to a new player. Deleting the original account does not touch the copy, so the name and birthday stayed in the group. This breaks X10, also for an honest person who used a seat link once. Replacing a second seat likewise leaves a player with a name and birthday that no login can reach. **Fix:** remember which player a copy came from and delete both; clear the name and birthday of a player left with no login.

### S15 (low): joining a group during a claim hands that group over
**Where:** `src/server/seats.ts:28-34, 109`. `onlyHere` is read without locking the player. With the claim held open by a database lock, the victim joined another group, and the claimer could then read it. Without that help the window is milliseconds and the attacker cannot time it. **Fix:** lock the player's row in the claim and when joining, creating a group or attaching an email.

### S16 (low): the answer of a skipped round can be heard by whoever took the seat
**Where:** `src/server/account.ts:106`. Claim the spotlight's seat, leave the group so the round is skipped, then open `/api/me/recordings`: the recording plays, though it was never revealed. The round is over, so it does not help a guess. **Fix:** require `outcome = 'revealed'` instead of `finished_at is not null`.

### Author removal (`DELETE /api/rounds/:id/clip`)
No problem found. Before the reveal: author 404, member 403. After: other members 403, outsiders 404, author 200; the text is gone and points stay. An author who has left the group can no longer remove a *typed* answer, by reading the code.

### What can be ticked

| Item | Tick? | Basis |
|---|---|---|
| X1, X2, X3, X5, X8 | Yes | First round, plus X3, the headers and the server tests again on this build |
| X6 | Yes | `idor.test.ts` passes on this commit |
| X7 | Yes, on a host that sets the address headers itself | `limits.test.ts` passes; S11 |
| X9 | Yes | S4, S5 |
| X11 | Yes | `membership.test.ts` passes on this commit; I did not attack it separately |
| O9, O14, R21, B5, V3 | Yes | Re-attacked on this build |
| **X4** | **No** | S13, S16 |
| **X10** | **No** | S14 |
| X12, V1 | Not judged | V1 needs a commit that builds |

Also run on a copy of this commit: nine server test files (access, idor, limits, seats, hardening, membership, audio, birthdays, security), 90 of 90 passing. The rest of the suite was not run. The new seat *screen* was uncommitted and was not reviewed. The trigger has only run on local Supabase.

---

*Below is the first round, as found on `8ba62c7`. Its line numbers and results describe that commit.*

**First-round result: 2 high, 3 medium, 7 low.** Both high findings come from seat links. The direct attacks on X1, X2, X3, X5, O9 and B5 failed. X4 holds against the API, database and storage directly, but S1 gets round it. O14 works as written, but its scope is unsafe (S1, S2).

Tests: `tests/security/attacks.test.ts` (how to run is at its top). `it.fails` marks an open finding; when one is fixed its test goes red, so change it to `it`. They need a production build, so `pnpm test` does not include them. S8, S11 and S12 have no test there.

## Findings

### S1 (high): a host can take over any member, in all their groups, and read the answer early
**Where:** `src/server/seats.ts:17-50` (`claimSeat`), `src/server/host.ts:53` (`createSeatLink`), `src/server/views.ts:130` (`myAnswer`).

A seat link is made by the host for one group, but claiming it attaches the browser to the member's whole *player*. Nothing asks or tells the member.

1. Three members; the spotlight answers.
2. The host calls `POST /api/groups/:id/members/:spotlight/seat-link`.
3. The host opens the link in a private window and claims it (new anonymous session).
4. `GET /api/groups/:id/today` there returns `myAnswer: {"choice":3,"text":"SECRET-ANSWER"}`.
5. The host guesses 3 in their normal window; it is accepted.

The new browser also opened the victim's *other* groups (200), and the victim's anonymous browser was signed out (401). By the same route the host could edit or delete the victim's account, or claim a friend's seat and see that friend's view of the host's own birthday (B5). Those last three follow from the code and were not run.

**Fix:** (a) make a claim cover one group only: give the browser its own player and move just that group's membership, rounds, guesses and media to it; (b) return no `myAnswer` to a login attached after the answer was saved, until the reveal. (a) alone does not stop step 4. Also tell the group when a seat moves.

### S2 (high): opening someone else's seat link gives away or deletes your own account
**Where:** `src/server/seats.ts:33-36` and `57-106` (`requireNewer`, `removeDuplicate`).

The browser's existing player is assumed to be a duplicate. The check covers only the host and older members of the *same* group.

- **Attack:** the attacker makes a group with a second player who has a saved email, creates that player's seat link and sends it to Bob, who hosts another group. Bob taps the claim button. Bob's player becomes "Deleted player", his birthday and logins go, and all his memberships move to the attacker's player. The email login stays attached to it, so the attacker opened Bob's group as **host** (`today` 200, `new-link` 200). Bob had a saved email; it did not protect him.
- **Accident:** in a group of four, the newest member opens the second member's link. The newest member is deleted (3 left), and the second member is signed out.

**Fix:** never merge memberships of other groups. Treat a player as a duplicate only if they have no other group, no email, no answers and no finished guesses; otherwise refuse with `ALREADY_MEMBER` and leave the link unused. Ask for confirmation, naming the seat being taken and the one being removed.

### S3 (medium): a removed member can walk straight back in
**Where:** `src/server/host.ts:44` (`removeFromGroup`), `src/server/membership.ts:10` (`addMember`).

Removal keeps the invite link, which the removed person has. `POST /api/g/:token/join` returned 200 and the full story was readable again. This undoes R21.

**Fix:** replace the invite token in the same transaction as a removal and tell the host to share the new link, or refuse removed players until the host allows them. A block by player alone can be avoided with a new anonymous login.

### S4 (medium): a recording deleted while it converts stays in storage
**Where:** `src/server/media.ts:64-71`.

Upload a 19-second clip, call `complete`, and 120 ms later `DELETE /api/media/:id`. Both return 200; `clips/<id>.m4a` remains and no live row points at it, so nothing will remove it. This breaks X9. Account deletion uses the same `deleteMedia`, so X10 should be affected too (not run).

**Fix:** if the final `update … where deleted_at is null` changes no row, delete the clip and return 404.

### S5 (medium): an upload URL still works after the recording is deleted
**Where:** `src/server/storage.ts:13` (`signedUploadUrl`), `src/server/media.ts:21-37`.

The same URL accepted a file again after `complete` and after `DELETE /api/media/:id`. That file was still there after the account was deleted. Only the URL's holder can do it, and nobody can read the file through the app, but it is stored for good and escapes the upload count.

**Fix:** a clean-up that removes `raw/` files with no `uploading` row (at upload time, or as a documented query through the Storage API).

### S6 (low): the wrong email code moves you into someone else's account
**Where:** `src/client/supabase.ts:75` (`verifyEmailCode`).

Two seats ask to add the same address, the attacker's second. The victim types the newest code. `verifyOtp` succeeds and the victim's browser is now the **attacker's** player. The attacker needs the address and good timing.

**Fix:** for `email_change`, compare the user id before and after; if it changed, restore the previous session and show an error.

### S7 (low): a seat link outlives the host who made it
**Where:** `src/server/membership.ts:30-45` (`removeMember`), `seat_links` table.

A host makes a link, leaves, then claims it from a new browser: 200, and the group is readable. **Fix:** delete the group's unused seat links whenever the host changes.

### S8 (low): one upload can start many ffmpeg processes
**Where:** `src/server/media.ts:50-64`, `src/app/api/media/[id]/complete/route.ts`.

Ten simultaneous `complete` calls for one upload all returned 200, with 10 conversion processes seen at once. `complete` has no limit. **Fix:** claim the row first (`uploading` → `converting`, needs a new status) and rate limit the route.

### S9 (low): a former member sees the group's new name
**Where:** `src/server/account.ts:94` (`recordings`).

Leave, let the host rename the group, then `GET /api/me/recordings` shows the new name. **Fix:** return the group name only to current members.

### S10 (low): some bad input gives 500 instead of 400 or 404
**Where:** `src/server/validation.ts`, `src/server/views.ts:181-186`, `src/server/rounds.ts:63`.

A NUL character in a link token (`/api/g/%00`, `/api/og/%00`, join), an event token, an answer's text or a media content type; and a story cursor whose id is 36 dashes. No details reach the caller, but each writes an error to the log. `/api/seat/%E0%A4%A` also gives 500, from Next itself. Names made only of invisible characters are accepted. **Fix:** check tokens against `^[A-Za-z0-9_-]{1,64}$`, strip control characters from answers, use the strict `UUID` pattern in the cursor, require a visible character in names.

### S11 (low): rate limits trust the caller's headers unless a proxy overwrites them
**Where:** `src/server/limits.ts:11`. Already explained in `DEPLOY.md` §5.

With one address, requests past the 60th teaser guess got 429. With a new `X-Forwarded-For` each time, 63 of 63 passed, and `X-Real-IP` overrides both. **Fix:** make the trusted header a setting, and use neither by default off Vercel.

### S12 (low): the local stack listens on every network interface
**Where:** the local environment, not the deployed app. `lsof` shows Colima forwarding `*:54321-54324`, including Postgres with its default password; the Next servers also listen on all interfaces, and a development one accepts the test clock without an `Origin`. Whether another machine can connect was not tried. **Fix:** bind to 127.0.0.1, or do not run it on shared Wi-Fi.

## Attacks that failed

| Item | Tried | Result |
|---|---|---|
| X1 | REST schema and the `auth` and `storage` schemas, GraphQL, and the auth admin API, with the anon key and a real member's token | Schemas not exposed, GraphQL off, admin 403. Table-by-table reads and writes are in `tests/server/access.test.ts`, which I read but did not run |
| X2 | List buckets and files, upload directly, use an upload token on a `clips/` path or as a download token | Empty lists, refused |
| X3 | Searched all 76 browser files for the real secret key, database URL and token secret, and for their names; source maps | None. Only the publishable key is there |
| X4 | Guesser reading today, story, groups, recordings, card.png and the pages before the reveal; `report`, `clip` and `posted` as hints | No answer; same error before and after the spotlight answered |
| X4 timing | 30 right and 30 wrong guesses | Medians 48.6 and 44.6 ms. The guess route never compares with the answer, so this is taken as noise |
| X4, W5 | Link info, page metadata and preview image before and after answering | Metadata and image identical. Link info differs only in the random suggested character |
| R13 | Guess after reveal time, before anything settled | `ROUND_CLOSED` |
| O9 | Altered, unsigned, empty, garbage and re-cased receipts, and one from another group | `INVALID_RECEIPT` |
| O14 | Four claims at once, reuse, expired link, non-host making one, just opening the page | One 200 and three 410; 410; 410; 403; opening claims nothing |
| B5 | Birthday person's today, story and birthdays before and after a gift request; own reminder; own gift; link page | Byte-identical; 404; the same 404 as for a friend with no birthday; nothing |
| X8 | Changes from another site, `null`, a look-alike host and another port; `x-middleware-subrequest`; preflight | 403; no CORS header |
| X8 headers | Production responses | CSP with a nonce and no `unsafe-eval`, `nosniff`, `DENY`. With an https `APP_URL`: HSTS and a `Secure` visitor cookie. The Supabase session cookie's flag was read in code only |
| V3 | `GET` and `POST /api/test/clock`, `/dev/screens` in production | 404 |
| X10 | A deleted account's old session: read, create, join | No player; 401; 401 |
| Email takeover | Sign up someone's address with a password, let them confirm it by code, then use the password | `invalid_credentials` |
| Audio | HLS and concat playlists, a playlist starting `ID3`, a truncated file, random bytes, a 10-minute clip in 634 KB | `BAD_AUDIO`. External references in MP4 are off by default in the bundled ffmpeg 6.0 |

## Noted, not counted as findings
- A visitor can guess the teaser wrong, guess again, and join with the right receipt; two people can use one receipt. The teaser never scores, so nothing is gained.
- `X-Forwarded-Host` can satisfy the origin check, but a browser cannot set it from another site.
- Audio URLs already issued work for up to 10 minutes after someone is removed, as designed.
- A host can bring the reveal forward by removing the last person still to guess. No guess is possible afterwards.

## Not tested
- Hosted Supabase and Vercel: real forwarding headers, dashboard rate limits, HTTPS end to end.
- Guessing 6-digit codes by brute force: local limits are set very high, so it depends on the hosted settings.
- Turnstile.
- Known flaws in ffmpeg 6.0's decoders, and fuzzing with crafted media. Dependencies were not audited.
- Script injection in a real browser; the CSP was read, not attacked.
- The IDOR sweep of every route was not repeated; `tests/server/idor.test.ts` covers it, and I read part of it.
- One upload or conversion request in an early audio run failed with `ECONNRESET`. It did not happen again and the cause is unknown.
