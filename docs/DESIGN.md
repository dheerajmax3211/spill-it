# Spill It: Product and UI Design (version one)

The product is called "Spill It" (it was built under the working name "Spotlight"). Check name and domain availability before launch.
Read with `ARCHITECTURE.md` (how) and `REQUIREMENTS.md` (what must pass).

## 1. Product

A daily voice guessing game for a friend group, played from links in their WhatsApp group. One friend is "on the spot". They pick one of four answers and say why in a voice note. The others guess before they hear it.

**Why it exists:** friends drift when nothing prompts small, regular contact.

**Version one answers two questions, nothing else:**
1. Are groups still playing after two weeks?
2. Will anyone ask for a birthday gift and pay for it?

**How to judge it** (the bars are starting guesses; the owner can change them)

| Signal | Bar |
|---|---|
| Of the first 10 groups, those still playing on day 14 (at least 2 guesses on 4 of the last 7 days) | 3 or more |
| Link opened → guess made | 60% |
| Guesser → joins the group | 40% |
| Once gift requests are switched on: groups that ask and pay | 1 or more |

## 2. In and out of version one

**In:** group creation, one link per group, guess without signup, daily question, voice or typed answer, instant and timed reveal, share-to-WhatsApp posts, characters, streak, story, birthdays with calendar reminder, a gift *request* button (off by default), settings and group management.

**Out (designed later, do not build):** in-app payments and refunds, the in-app gift flow, leaderboard screen, desktop layout, admin page, data export, installable app, push notifications.

**Never:** public feeds, strangers or matching, text chat, comments, ads, contact-list upload, posting on anyone's behalf.

**Anti-goals:** dark patterns, fake activity, guilt-tripping, paywalling the daily game.

## 3. People
- **Host:** creates the group. Can rename it, set the reveal time, replace the link, remove people and send a seat link. If the host leaves or deletes their account, the earliest-joined member becomes host.
- **Member:** plays, records, adds a birthday, asks for a gift for someone else.
- **Visitor:** opens the group link with no account.
- **Owner:** runs Spill It. Receives gift requests on WhatsApp and makes gifts by hand.

All players are 18 or older.

## 4. Game rules (authoritative)

### Words used
- **Round day:** the date, in the group's timezone, on which a round is due to reveal.
- **Active member:** joined within the last 3 rounds, or played in at least 1 of the last 3 finished rounds.
- **Expected players:** the spotlight, plus every other active member who was in the group when guessing opened.
- **Played:** made a guess, or (spotlight) answered.

### Starting
- Daily rounds need 3 members. Maximum 20.
- **Teaser round:** the host's first answer, made while creating the group. A visitor can guess it and hear it at once. It never affects the streak or scores, and it counts as the host's first turn.
- The first daily round is created **the moment the third member joins**, and guessing opens immediately, whatever the time of day.

### Schedule
- The group's timezone is the host's browser timezone at creation.
- One round per group per round day. Once started there is always exactly one unfinished round.
- Reveal time is 21:00 by default. The host can choose 18:00 to 23:00; it applies from the next round.
- First round: its round day is today if at least 2 hours remain before reveal time, otherwise tomorrow.
- The next round is created the moment the current one finishes. Its round day is the day after the finished round's day. If that date is past, or has less than 2 hours left before reveal time, use the next date that works.
- For every later round, guessing opens at 08:00 on the round day (immediately if that has passed). The spotlight can answer as soon as they are named.
- If a round reveals before its round day (only the first one can), its round day becomes the date it revealed, so the following day is not left empty.
- Missed days are never filled in afterwards. If the new round's day is not the day after the last one, the streak drops to 0 when that round is created.

### Spotlight
- Chosen when the round is created: the member whose last turn is oldest. Members who never had a turn go first, in joining order. So the first daily spotlight is the second member.
- The spotlight picks 1 of 4 options and records 1 to 20 seconds, or types up to 200 characters. They may swap the question once, before answering and only while nobody has guessed. The pick is final once saved.

### Guessing and reveal
- Every member except the spotlight gets one guess. It cannot be changed. Members who join mid-round may guess.
- Nobody, including the spotlight, sees anyone's pick before the reveal. Everyone sees who has guessed.
- A round reveals at whichever comes first:
  - **Early:** the spotlight has answered, every expected guesser has guessed, and there are at least 2 guesses.
  - **On time:** reveal time on the round day.
- If the spotlight has not answered at reveal time, the round is **skipped**: no points, and their turn counts as used.
- Guesses and answers are refused once a round is due, even if nobody has opened the app since.
- If the spotlight leaves or is removed, the round is skipped at once.

### Score and streak
- A correct guess is 1 point. The reveal shows each guesser's total in that group.
- When a round finishes, *needed* is the larger of 2 and 60% of expected players (rounded up). If at least that many members played, the streak becomes previous streak + 1 when the previous round day was the day before, otherwise 1. If fewer played, the streak is 0.
- A skipped round can still keep the streak if enough people guessed.
- If the group drops below 3, no new round is created until it has 3 again.

## 5. How people come back

The app has no push notifications and cannot post into WhatsApp. It depends on people sending two messages a day, each one tap, each from the person who most wants to send it.

| Moment | Who | Sent with the share sheet |
|---|---|---|
| Spotlight has answered | the spotlight | "I've answered. Guess what I picked: {question} {link}" |
| Round revealed | whoever made the last guess, or the first to open afterwards | a result card image, plus "Priya picked Call home. Arjun and Riya got it. **Tomorrow: Arjun is on the spot.** {link}" |

- The reveal message names the next spotlight, so they learn it is their turn inside WhatsApp.
- The reveal screen says "Not posted yet. Be the one." until someone taps Post, then "Arjun posted it". The app records the tap; it cannot know the message was sent.
- While a round is open, anyone can **Poke** a missing person: a ready-written WhatsApp message. A spotlight who hasn't answered counts as missing, which is how the first spotlight finds out.
- After creating a group, the host is told to pin the link.
- Nothing is sent without a tap. No upcoming birthday or gift ever appears in a shareable message or image.

## 6. Joining and keeping your seat

- **One link per group** (`/g/…`) does everything. A member sees today. A visitor sees the teaser.
- Visitor path: guess the host's answer → hear it → name, 18+ and terms → joined. A character is assigned automatically; tap it to change. Birthday is asked next and can be skipped.
- If the teaser recording no longer exists or was never made, the visitor names themself first and goes to today.
- Hearing the teaser needs no account, so **anyone who has the link can hear the host's first answer.** Screen 03 says so before recording.
- The host can replace the link; the old one stops working.
- Identity lives in the browser. So:
  - In an in-app browser (WhatsApp, Instagram, Facebook), suggest "Open in Safari or Chrome so we remember you" before joining.
  - A visitor sees "Already playing? Ask your host for your seat link."
  - **Seat link:** the host sends it to one member from group settings. It works once, for 24 hours, and moves that member's seat to the browser that opens it. If that browser had already joined as a duplicate, the duplicate is removed.
  - Anyone can add an email to sign back in with a 6-digit code (a code, not a link, so it works in the browser they are already in). The host is asked to once the third member joins, because no one else can restore the host.
  - **Google** does the same job as the email code (added 23 December at the owner's request). "Continue with Google" saves the seat here, or signs back into a saved one; switching away from a seat is asked first. It is hidden in in-app browsers, where Google refuses to sign people in, and until it is configured. There is no Apple or phone sign-in.

## 7. Birthdays and gift requests

- Birthday is day and month only, optional, editable in settings.
- The Birthdays tab lists members' birthdays, soonest first. "Remind me" adds a calendar event 7 days before, or today if that date has passed. 29 February is kept on 28 February in other years.
- Today shows a banner 14 days before a member's birthday.
- **The person whose birthday it is never sees anything about it:** no banner, no "Remind me", no gift button for themself.
- **Gift request** (on a friend's birthday card during the 14 days before it, and only when `GIFT_REQUEST_ENABLED` is on; leave it off until the two-week test passes): "Make Arjun something" → a screen that says a voice gift is put together by hand, ₹299, paid by UPI, nothing charged in the app → "Message us on WhatsApp" opens a chat with the owner, text pre-filled. The request is recorded and shown to no member.
- The owner collects voice notes, takes the UPI payment and delivers the gift by hand.

## 8. Privacy promises
- Players are 18+.
- Daily answers can be heard only by members of that group, and only after the reveal.
- You can delete your own recording at any time; the story shows "Removed".
- Leaving a group keeps your past answers unless you delete them. Deleting your account removes your name, birthday and recordings.
- Report hides a clip for you at once and flags it to the host, who can remove it for everyone.

## 9. Visual design

**Reference files:** `design/spotlight.figcraft` (page "Version 1"), `design/screens/*.png`, `design/tokens.json`. The PNGs are the layout reference. Text in this document wins where they differ. `design/screens/later/` and the "Later" page are **not** part of this build.

**The idea:** every day is a small show. A friend stands in a beam of light and everyone else heckles. If a screen could belong to any quiz app, it is wrong.

**The soul, in order of importance**
1. **Characters.** Every member is an original blob: 8 body colours (#FFC83D, #FF6B6B, #4ADE9A, #8B7CFF, #FF9F68, #5BC8FF, #FF8AD1, #C6F068) × 8 accessories (tuft, bun, glasses, curls, cap, bow, headphones, beanie) × 8 moods. A new joiner gets a combination nobody in the group has. Moods follow game state: smug = being guessed, shock = your turn, think = waiting, sleep = hasn't played, laugh = right, sad = wrong or blocked, wink = saved, smile = otherwise. Build as SVG components; draw no copyrighted characters.
2. **The spotlight.** A soft cone and floor pool behind whoever is the subject. One per screen, never as decoration elsewhere.
3. **Voice.** Copy teases like a friend ("Spill it.", "Sam's the last one.", "Priya never showed up").
4. **Game feel.** Buttons and picked options have a solid 5 px bottom edge and press down into it. Guessers' characters sit on the option they chose. Confetti only on a correct guess and the reveal.

| Token | Hex | Use |
|---|---|---|
| bg | #15111F | page |
| surface | #221C33 | cards, inputs, tab bar |
| raised | #2E2645 | selected, tracks |
| line | #3D3459 | borders |
| text | #F7F4FF | main text |
| muted | #B4ABCC | secondary text |
| accent | #FFC83D | primary action, spotlight |
| onAccent | #1B1404 | text on accent, good, record |
| record | #FF6B6B | recording, destructive |
| good | #4ADE9A | correct, send to WhatsApp |
| info | #8B7CFF | highlights |
| paper | #FFF6DC | speech bubbles, message previews |

- **Type:** Baloo 2 (display, buttons, numbers; bold and extra bold) and Nunito Sans (everything read), both self-hosted. 13 caption, 16 body, 18 button, 28–40 screen title.
- **Spacing:** 4, 8, 12, 16, 24, 32, 48. Screen side padding 24. **Radius:** 18 options and buttons, 20–24 cards, 32 share card.
- **Buttons:** 54 px high, full width. One primary per screen. **Touch targets:** 44 px minimum.
- **Layout:** one mobile layout. On wide screens centre it, maximum 440 px wide, on the bg colour.
- **Motion:** 150–260 ms ease-out. Characters blink and breathe gently; the mouth moves while their voice plays. The reveal is the one big moment: beam narrows, a short pause, the correct option pops, guessers' characters hop onto their picks. Respect `prefers-reduced-motion`.
- **Sound:** never autoplay without a tap.
- **Accessibility:** WCAG 2.2 AA. Right and wrong shown in words as well as colour. Everything keyboard reachable with visible focus. Recording is never the only way to answer.

## 10. Screens

The prototype on page "Version 1" is clickable: tap targets are linked and journeys run left to right with labelled arrows. Sample names are placeholder data. Where one screen stands in for several steps, the "Also handle" column says so.

| PNG | Screen | Also handle |
|---|---|---|
| 01-landing | Landing | signed-in members go straight to today |
| 02-create-group | Name, group, character | name 1–24, group 1–32 characters; 18+ required |
| 03-first-answer | Host's teaser answer | mic permission asked only on tap; typed answer: a text box (200 characters) and Save in place of the mic |
| 04-recording | Recording | used by 03 and 12; stops at 20 s |
| 05-review-recording | Play, use, record again | used by 03 and 12 |
| 06-invite | Share the link | share sheet, WhatsApp fallback, copy |
| 07-waiting-room | Fewer than 3 members | 1 and 2 members |
| 08-link-guess | Visitor guesses the teaser | replaced link; group full; in-app browser notice |
| 09-link-reveal-join | Hear it, then join | wrong guess: "Not quite"; changing the character returns here |
| 10-birthday | Optional birthday | invalid date; after joining, continues to today (or the waiting room under 3 members); from settings or birthdays, returns there |
| 11-mic-blocked | Mic blocked | denied permission and in-app browsers |
| 12-today-spotlight | Your turn | typed answer (same text box as 03); swap link hidden once used or once someone has guessed; then 04 and 05 |
| 13-post-question | Send the question | shown until guessing closes |
| 14-today-guess | Guess | nothing picked (button disabled); not open until 08:00; birthday banner |
| 15-today-waiting | Waiting for others | waiting on the spotlight to answer (Poke them); several people missing; birthday banner |
| 16-today-reveal | Reveal and post it | nobody right; everybody right; typed answer; already posted |
| 17-day-skipped | Spotlight never answered | |
| 18-story | Past answers | empty; more pages; removed clip; the host sees reported clips marked "Reported" |
| 19-clip-menu | Report or delete | options depend on who you are |
| 20-birthdays | Birthdays | none added; gift flag off hides the gift button |
| 21-gift-request | Ask for a gift | owner number not set: hide the button |
| 22-settings | You | only the host sees "Group settings" |
| 23-edit-character | Character picker | returns to wherever it was opened from |
| 24-group-settings | Host controls | seat link created: share sheet |
| 25-group-switcher | Your groups | |
| 26-save-account | Add email or Google, or sign back in | enter the 6-digit code; wrong or expired code; Google account already in use or without a seat |
| 27-my-recordings | Your clips | empty |
| 28-confirm-sheet | Confirm a destructive action | the PNG shows account deletion (type DELETE); leave, remove a member, new link and delete recording use the same sheet with their own words and one confirm button |

Every data screen also needs loading, offline and error states built from the same tokens. Privacy and terms are plain text pages.

## 11. Copy voice
Short, warm, teasing, never guilt-tripping. First names. Never "You're letting your friends down".

## 12. Question bank
At least 200 original questions with 4 options each, in: money, habits, food, travel, work, childhood, would-you-rather, harmless secrets. Each has a second-person form ("What do you buy first?") and a third-person form with `{name}` ("What does {name} buy first?"). No sex, religion, caste, politics, body, income amounts, health or anything that could humiliate. No repeat in a group within 180 days.
