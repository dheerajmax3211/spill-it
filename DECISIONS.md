# Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Built with Claude Code and its agents, not Hermes. The `hermes mcp add` and `hermes skills` steps were not run; screens are read from `design/screens/*.png`, with `figcraft-cli` for details. | The same prompt was given to Claude Code. Changing Hermes settings would not help the build. |
| D2 | TypeScript 6.0 and ESLint 9, not 7.1 and 10. | `eslint-config-next` and its TypeScript tooling do not yet support the newest majors. |
| D3 | Supabase CLI is a dev dependency, not a global install. | `pnpm install` then works from a clean clone without admin rights. |
| D4 | Docker runtime is Colima (already set up on this Mac), not Docker Desktop. | It is the active Docker context. |
| D5 | Answer options are written person-neutral, so one list serves "you" and "{name}" questions. | The data model has one `options` array per question. |
| D6 | The label on a story or reveal play bar is the option the spotlight picked. | The design shows a quote; version one has no transcription. |
| D8 | "Active member" counts daily rounds only: joined since the third-latest finished round was created, or played in one of the last 3 finished. | The teaser never affects the streak or scores. |
| D9 | The teaser is offered to visitors only while its author is the current host. | A departed member's voice should not be played to strangers. |
| D10 | The birthday banner covers the 14 days before a birthday and the day itself; the gift button covers only the 14 days before. | DESIGN §7 puts the gift "before", and a banner that vanishes on the day reads as a fault. |
| D11 | A seat link gives one group's seat only. If that player also has other groups or an email, the group's history moves to a new player and the old one keeps the rest. A browser may replace its own seat in the group only if that seat is newer, has no answers or finished guesses, nothing elsewhere and no email, and the person confirms. Otherwise the link is refused and stays unused. A replaced seat that no login can then reach loses its name and birthday. | A link made by one group's host must not reach anything outside it, and a link opened by the wrong person must cost nothing. The price: someone with several groups and no email gets back one group per browser by link. |
| D12 | Email confirmations are on in Supabase. | With them off, an email is saved without any code being sent, so anyone could attach any address. |
| D13 | Server tests run against a real `next dev` on port 3100 (build folder `.next-core`) and the local Supabase, one file at a time. | Real cookies, proxy and row locks; no stand-ins for the database. |
| D14 | Recordings are accepted up to 0.25 s outside 1–20 s and trimmed to 20 s. | A browser's recorder stops a few milliseconds late or early. |
| D15 | Share card and preview images draw only Latin and Devanagari text; other characters are left out. | The image library would otherwise fetch missing glyphs, containing users' text, from an online font service. |
| D16 | Rate limits per address are generous (for example 20 new groups an hour) and counted against a keyed hash of the address. | Friends share Wi-Fi and mobile-carrier addresses; no addresses are stored. |
| D17 | The visitor id from `link_opened` is kept in an httpOnly cookie so that the later guess and join carry it. | `funnel.sql` needs to follow one browser without a contract change. |
| D18 | The story also lists the host's first answer, once saved. | It is a past answer, and the host needs somewhere to remove it. |
| D19 | The reveal headline is built from what happened ("Priya's pick is in!", "Nobody saw that coming!"), not written per option as in the design ("Priya calls home!"). | Answer options are free phrases, so a sentence cannot be made from one reliably. |
| D20 | A wrong guess wears the sad face, although the reveal PNG shows another. | DESIGN §9 says sad, and text wins over the PNG. |
| D21 | The question post and share card use the question with the spotlight's name in it. | Friends read it outside the app, where "you" would mean them. |
| D22 | The reveal stays on Today until the next round can be played or the player taps on; which reveal was seen is kept in that browser. | The reveal is the evening's content, and nothing else needs to store it. |
| D23 | The gift request is a step inside the Birthdays page, not a route of its own. | It is only ever reached from a friend's card. |
| D24 | Link screens add "Or sign in with your email" under the seat-link line. | Someone who saved an email needs a way back without asking the host. |
| D25 | Screen 11 in a chat app no longer says "We'll remember you there"; it says to add an email or get a seat link first. | A different browser does not know the player unless they do one of those. |
| D26 | The story deletes your own recording by the `mediaId` it now carries, and your own typed answer through the round's clip route. | The server names the recording and allows the author, so nothing has to be guessed from URLs. |
| D27 | "Post the reveal" waits for the result card (8 seconds at most) before it can be tapped. | A tap before the download finished would send the words without the card. |
| D28 | Removing a member also replaces the group link. | Otherwise they can walk back in with the link they already have (R21). |
| D29 | An answer or a guess is not shown, before the reveal, to a login attached to the player after it was saved. A browser replacing its own second seat keeps seeing the guess it made. A never-revealed answer is never shown to such a login. | A host could otherwise read a pick early by claiming someone's seat link. |
| D30 | A converted recording that no answer uses is deleted an hour later, by the next person to upload. | There is no cron, and nobody can see or delete an unused recording. |
| D31 | On screens under 760px high, characters and option rows shrink and margins close; each screen's main button stays above the tab bar. At the drawn 390x844 nothing changes. | Real phone browsers give a page 640 to 700px, and buttons drawn for 844 fell below the fold. |
| D32 | A reveal already watched in this browser is skipped once the next round is open. While it is unseen, "See today’s" sits above "Post the reveal" and stays in view (not in the PNG). | Otherwise every morning started on yesterday's result, with today's question out of sight. |
| D33 | The reveal shows the question under its headline and the shared words start with it (not in the PNG). | Anyone opening it later could not tell what was asked. |
| D34 | The landing page adds "Already playing? Sign in", and a visitor to a group with daily rounds is told those questions are for the group (neither is in the PNGs). | A returning player had no way in, and the link preview names a different question from the one a visitor gets. |
| D35 | Messages sent by the person a question is about never say "I": "Guess the pick: …". | The question bank's third-person form names them already. |
| D36 | When the person a turn belonged to has left or been removed, screen 17 says they left the group and offers no tease. | "Never showed up" and a tease button would be aimed at someone who is gone. |
| D37 | Deleting an account also reaches the copies seat links made of that player, and theirs. A copy with no other group and no email is deleted too. A copy whose holder has either keeps its login and everything its holder made or joined, and loses only what came from the deleted account: that group's place, recordings and typed answers, and the name and birthday if the holder has not set their own (the name becomes "Player"). Deleting a copy does not touch the original. | X10 must reach every copy of the name, without deleting what another person has made since. Lead's decision after S18; the other direction would let whoever claimed a seat delete the member's whole account. |
| D38 | Before a sign-in code moves a browser that has a seat into another account, the screen says so and waits for the code to be asked for again. | A tap meant to save this seat must not silently swap it for another. |
