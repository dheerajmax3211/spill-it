# Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Built with Claude Code and its agents, not Hermes. The `hermes mcp add` and `hermes skills` steps were not run; screens are read from `design/screens/*.png`, with `figcraft-cli` for details. | The same prompt was given to Claude Code. Changing Hermes settings would not help the build. |
| D2 | TypeScript 6.0 and ESLint 9, not 7.1 and 10. | `eslint-config-next` and its TypeScript tooling do not yet support the newest majors. |
| D3 | Supabase CLI is a dev dependency, not a global install. | `pnpm install` then works from a clean clone without admin rights. |
| D4 | Docker runtime is Colima (already set up on this Mac), not Docker Desktop. | It is the active Docker context. |
| D5 | Answer options are written person-neutral, so one list serves "you" and "{name}" questions. | The data model has one `options` array per question. |
| D6 | The label on a story or reveal play bar is the option the spotlight picked. | The design shows a quote; version one has no transcription. |
