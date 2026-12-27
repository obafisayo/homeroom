# AI log

Tool: Claude Code (Claude Opus 5.6). One entry per phase. Only things that really happened.

## Phase 0: Setup (27 Dec 2026)

**What the AI did**
- Read the plan, the rules and the brief, and reported unclear or contradictory points at the end of the phase.
- Set up Next.js, Tailwind 3, SQLite, Vitest and Biome with the versions in the plan.

**What the AI got wrong**
- The first two lint runs failed on the `@tailwind` lines. Turning on Biome's Tailwind option was not enough; the lint rule also needed an exception.
- The first SQLite check only opened the file and left it empty. It now writes as well.
- The first Vitest config used a `.ts` file, which gave a warning. Renamed to `.mts`.

**What I changed or rejected**
- To be filled in by the author.
