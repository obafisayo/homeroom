@AGENTS.md

# Homeroom: rules for Claude Code

Homeroom is a trust network for AI agents, built for Dumroo Hackathon 2026, Problem 2.
Three agents find a class's maths misconception, write practice for it, and prove the practice is right.

**Read `PLAN.md` before doing anything.** It is the source of truth for names, numbers and order of work.

## How to work
1. Do one phase at a time. Stop at the end of each phase, run its checks, show me the output, and wait for my go-ahead.
2. Before each phase, list the files you will create or change. Keep it under 10 lines.
3. Never rename a table, field, message type, reason code or script defined in `PLAN.md`. If one looks wrong, ask.
4. Do not guess library APIs. Read the installed docs first: `node_modules/ai/docs`, `node_modules/next/dist/docs` if present, and the package's `.d.ts` files. If two attempts at the same error fail, stop and tell me what you know.
5. Do not add a feature, agent, attack or dependency that is not in `PLAN.md`.
6. Commit at the end of every phase with a plain message such as `phase 2: hub accepts signed messages`. Never add Claude as a co-author.
7. After each phase, explain in 5 lines or fewer how the new code works. I must be able to explain and change it live in front of judges.

## Rules that must never be broken
- `src/core` is pure: no database, network, clock, environment or AI calls. Pass values in.
- Every agent action reaches the hub through `handleEnvelope`. No agent code imports from `src/hub/db`.
- Only `src/hub/settle.ts` may write trust events. Trust is always the sum of events, never a stored number.
- No AI output ever changes trust directly. AI proposes, code decides.
- Real student names never leave `src/hub`, except in the teacher's own view.
- Rule expressions are parsed by `src/core/rule.ts`. Never use `eval`, `new Function` or `vm`.
- Attack scripts call the same `handleEnvelope` as honest agents. No `if (attack)` branches in the hub.
- Never edit a test or a threshold to make a result look better. If an attack gets through, report it.
- Missing recorded AI response in replay mode is an error with a clear message. Never fall back silently to fake output.
- No keys in the repo. `.env.local` stays in `.gitignore`. Made-up data only.

## Stack (tested together, do not upgrade)
Node 22 or newer, TypeScript 5, Next.js 16, Tailwind `^3.4.0` (never v4, never `@latest`), better-sqlite3 13, Drizzle 0.45, Zod 4, AI SDK 7, SWR 2, Vitest 5, Biome 2.

## Style
- Small files with one job. Aim for under 200 lines per file and about 3,500 lines in total, excluding tests and UI.
- Plain names over clever ones. Comment why, not what.
- UK English in the UI and docs, no em dashes. Use US school terms in the demo data, such as "Grade 5".
- No Google Fonts. Judges may build offline, so use the system font stack.

## AI log (worth marks, do not skip)
After each phase append to `docs/AI_LOG.md`: what you did, what you got wrong, and what I changed or rejected.
Record only things that really happened. Ask me for the last part; never invent it.
