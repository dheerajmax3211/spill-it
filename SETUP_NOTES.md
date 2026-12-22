# Setup notes (2026-12-22)

## Tools found on this Mac
- Node 24.22.3 (fnm), pnpm 11.25.0, ffmpeg/ffprobe 9.0.1, Homebrew 7.0.22, git 2.54.0
- Docker CLI 29.7.2 with Colima (started with `colima start`; 4 CPU, 10 GiB)

## Installed for this project (no admin rights needed)
- npm packages from registry.npmjs.org, listed in `package.json`
- Supabase CLI 3.7.0 as a dev dependency
- ffmpeg-static and ffprobe-static binaries (via their packages)
- Playwright Chromium and WebKit

## Skills and MCP servers
Used from the existing Claude Code setup; no new skill and no MCP server was installed.

| Skill | Source |
|---|---|
| superpowers (plans, test-driven development, systematic debugging, verification) | `superpowers` plugin, already installed |
| frontend-design | `frontend-design` plugin, already installed |
| supabase, supabase-postgres-best-practices | `supabase` plugin (`anthropic-plugin-directory`), already installed |
| vercel-react-best-practices | user skill in `~/.claude/skills` (MIT) |
| webapp-testing | user skill in `~/.claude/skills` (terms in its LICENSE.txt) |
| code-review, security-review | built into Claude Code |

No separate accessibility skill was used; accessibility is checked by axe, a keyboard sweep and Lighthouse.
The FigCraft MCP server was **not** added: the steps in the brief are Hermes commands and this was built with
Claude Code (`DECISIONS.md` D1). The design was read from its PNGs and with the `figcraft-cli` command line.
