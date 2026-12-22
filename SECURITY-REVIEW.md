# Security review

Independent attack on a production build (`next build`, `next start` on port 3300, Next 16.5.3) with the local Supabase, 2026-12-22. The build was of commit `8ba62c7`. `f73b12c` and `7e55603` landed later and were not attacked; neither touches the code behind a finding, except that `removeMember` (S7) now skips a round differently. Line numbers are as of `7e55603`. The application code was not changed.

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
