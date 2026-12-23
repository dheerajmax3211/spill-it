# Plan

Every milestone ends working, tested and committed. Proof for each ID is written into `docs/REQUIREMENTS.md`.

| Milestone | What | Requirement IDs | Owner |
|---|---|---|---|
| M0 | Scaffold, schema, access rules, seed | S1–S4, X1, X2 | lead, core, questions |
| M1 | Pure game rules, test first | R1, R3, R5, R6, R11, R16 | core |
| M2 | Audio capture, upload, convert | A1–A7 | core (server), ui (browser) |
| M3 | Create group, link, guest guess, join, characters, birthdays | O1–O17, B1–B5, U3, U4 | core, ui |
| M4 | Daily loop, early and timed reveal, share posts | R2, R4, R7–R15, R17–R19, W1–W7 | core, ui |
| M5 | Story, report, delete, settings, host controls, seat links, email code, gift flag | R20–R22, B6, B7, X9–X12 | core, ui |
| M6 | Polish, every state, accessibility, animation | U1–U12 | ui |
| M7 | Full verification | S5, X3–X8, M1, M2, V1–V7 | qa, reviewer, security |

## Who owns which files
- **lead:** `src/contract`, root config, `PLAN.md`, `DECISIONS.md`, `SETUP_NOTES.md`, `docs/REQUIREMENTS.md`
- **core:** `supabase/`, `src/core`, `src/server`, `src/app/api`, `src/proxy.ts`, `scripts/`, server tests
- **ui:** `src/ui`, `src/client`, `src/app` except `api`, `public/`
- **qa:** `e2e/`, `playwright.config.ts`, `proof/`
- **questions:** `supabase/seed/questions.json`
