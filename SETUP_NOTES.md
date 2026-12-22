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
Used for the build, from the existing Claude Code setup:

| Skill | Source |
|---|---|
| superpowers (plans, test-driven development, systematic debugging, verification) | `superpowers` plugin, already installed |
| frontend-design | `frontend-design` plugin, already installed |
| supabase, supabase-postgres-best-practices | `supabase` plugin (`anthropic-plugin-directory`), already installed |
| vercel-react-best-practices | user skill in `~/.claude/skills` (MIT) |
| webapp-testing | user skill in `~/.claude/skills` (terms in its LICENSE.txt) |
| code-review, security-review | built into Claude Code |

The app was built with Claude Code using the skills above (`DECISIONS.md` D1). The Hermes setup the brief asks for
was done afterwards, so that Hermes has it for further work. Proof: `proof/s1-hermes.txt`.

## Hermes (added 22 December)
- MCP server `figcraft` (`~/.local/bin/figcraft-cli --args mcp`): added and tested.
- Already there: `claude-design`, `design-md`, `popular-web-designs` (design), `test-driven-development`,
  `systematic-debugging`, `requesting-code-review`, `open-code-review`.
- Installed now, each passed Hermes's scan without `--force`:

| Skill | Source | Scan |
|---|---|---|
| react-best-practices | `vercel-labs/agent-skills` | safe |
| supabase | `supabase/agent-skills` | safe |
| supabase-postgres-best-practices | `supabase/agent-skills` | safe |
| accessibility | `addyosmani/web-quality-skills` | safe |
| playwright | `openai/skills` (curated) | safe |
| security-best-practices | `openai/skills` (curated) | caution, allowed for a trusted source |

The only script among them is `playwright_cli.sh`, which runs Microsoft's `@playwright/cli` through `npx`.
To undo: `hermes mcp remove figcraft` and `hermes skills uninstall <name>`.
