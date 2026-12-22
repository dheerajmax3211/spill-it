# Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Built with Claude Code and its agents, not Hermes. The `hermes mcp add` and `hermes skills` steps were not run; screens are read from `design/screens/*.png`, with `figcraft-cli` for details. | The same prompt was given to Claude Code. Changing Hermes settings would not help the build. |
| D2 | TypeScript 6.0 and ESLint 9, not 7.1 and 10. | `eslint-config-next` and its TypeScript tooling do not yet support the newest majors. |
| D3 | Supabase CLI is a dev dependency, not a global install. | `pnpm install` then works from a clean clone without admin rights. |
| D4 | Docker runtime is Colima (already set up on this Mac), not Docker Desktop. | It is the active Docker context. |
| D5 | Answer options are written person-neutral, so one list serves "you" and "{name}" questions. | The data model has one `options` array per question. |
| D6 | The label on a story or reveal play bar is the option the spotlight picked. | The design shows a quote; version one has no transcription. |
| D7 | If the spotlight leaves or is removed before guessing has opened, the round goes to the next person for the same day. Once guessing has opened it is skipped, as DESIGN §4 says. | A round nobody could play yet, skipped, would leave that day empty, and only one round may exist per day. |
| D8 | "Active member" counts daily rounds only: joined since the third-latest finished round was created, or played in one of the last 3 finished. | The teaser never affects the streak or scores. |
| D9 | The teaser is offered to visitors only while its author is the current host. | A departed member's voice should not be played to strangers. |
| D10 | The birthday banner and gift button cover the 14 days before a birthday, not the day itself. | DESIGN §7 says "before". |
| D11 | A seat link is refused, and stays unused, if the browser already holds a seat in that group that is the host's or older than the one linked. | Otherwise a link opened by the wrong person would delete a real member as a "duplicate". |
| D12 | Email confirmations are on in Supabase. | With them off, an email is saved without any code being sent, so anyone could attach any address. |
| D13 | Server tests run against a real `next dev` on port 3100 (build folder `.next-core`) and the local Supabase, one file at a time. | Real cookies, proxy and row locks; no stand-ins for the database. |
| D14 | Recordings are accepted up to 0.25 s outside 1–20 s and trimmed to 20 s. | A browser's recorder stops a few milliseconds late or early. |
| D15 | Share card and preview images draw only Latin and Devanagari text; other characters are left out. | The image library would otherwise fetch missing glyphs, containing users' text, from an online font service. |
| D16 | Rate limits per address are generous (for example 20 new groups an hour) and counted against a keyed hash of the address. | Friends share Wi-Fi and mobile-carrier addresses; no addresses are stored. |
| D17 | The visitor id from `link_opened` is kept in an httpOnly cookie so that the later guess and join carry it. | `funnel.sql` needs to follow one browser without a contract change. |
| D18 | The story also lists the host's first answer, once saved. | It is a past answer, and the host needs somewhere to remove it. |
