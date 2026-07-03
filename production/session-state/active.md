# Active Session State

**Last updated**: 2026-07-02
**Project**: Buyout! — original web implementation of the classic 1964 tile-and-stock merger board game genre (multiplayer + AI bots, hosted via GitHub / GitHub Pages)

## Current task

Milestones 1 and 2 COMPLETE. Playable game (vs bots + hot-seat) built, tested, and verified in-browser. Next available work: Milestone 3 (online multiplayer) or Milestone 4 (MCTS AI, more polish).

## Decisions made (2026-07-02)

1. **Game name**: *Buyout!* — original branding; never use the original game's trademarked name or hotel-chain names (IP research: mechanics are not copyrightable; name/art/rulebook text are protected)
2. **Corporations** (original names, 3 tiers): Sierra, Nomad (budget) / Meridian, Cascade, Atlas (standard) / Regent, Zenith (premium)
3. **Ruleset**: classic lineage (9×12 board, 108 tiles, 25 shares, safe at 11, end at 41+/all-safe); Tycoon Mode, phantom-investor 2P variant, and dead-tile rule variants as config options; 2016 Hasbro fork out of scope
4. **Stack**: hand-rolled TypeScript engine (no boardgame.io), npm workspaces monorepo (`src/engine`, `src/bots`, `src/client`, `src/server` deferred), Vite + Vitest, client on GitHub Pages
5. **Multiplayer**: deferred — bots/hot-seat first (Milestone 2); transport (WebSocket server vs WebRTC P2P) decided at Milestone 3; engine stays transport-agnostic
6. **AI**: heuristic bot first, MCTS later (deterministic seeded-RNG engine enables simulation)

## Milestones

- [x] M0: Deep research (rules 3-0 verified against 4 official rulebooks; implementations; IP) + core decisions
- [x] M1: Rules engine + full test suite — 90 tests, engine coverage 97.8%/94.5%, all rule IDs referenced, randomized fuzz harness
- [x] M2: Playable vs bots + hot-seat, animated Vite client, CI + GitHub Pages deploy workflows. Verified in-browser end-to-end (full games, mergers, scoring, 0 console errors)
- [ ] M3: Online multiplayer (transport decision + lobby + reconnection) — engine is already transport-agnostic
- [ ] M4: Stronger AI (MCTS), more polish

## Build state (2026-07-02)

- Monorepo: `src/engine` (pure rules), `src/bots` (heuristic AI), `src/client` (Vite UI). Root scripts: `dev`, `test`, `coverage`, `typecheck`, `build`.
- Tycoon Mode bonus values resolved and implemented (see price-table.ts). Tycoon toggle live in setup UI.
- Client build ~14.6 KB gzipped JS. localStorage autosave/resume. Preview launch config: `.claude/launch.json` (port 5199).
- CI: `.github/workflows/ci.yml` (typecheck + coverage + build), `deploy.yml` (Pages). NOTE: GitHub Pages must be enabled in repo settings (Source = GitHub Actions) for deploy to publish.
- Game front-page doc: `BUYOUT.md` (root README.md is the studio template — left intact with a pointer comment).
- Nothing committed to `main`; all work on branch `claude/serene-chaum-78ab27` (worktree). Not yet pushed / no PR opened.

## Files written this session

- `docs/research/rules-reference.md` — verified ruleset, engine source of truth (rule IDs R1.1–R11.2, config options, open items, IP notes, sources)
- `.claude/docs/technical-preferences.md` — TS/web stack, testing standards, forbidden patterns, agent routing
- `CLAUDE.md` — Technology Stack section + engine-reference include → web
- `docs/engine-reference/web/VERSION.md` — platform reference (replaces Godot placeholder usage)

## Open questions

- Tycoon Mode tertiary bonus values — pull from Renegade rulebook chart before implementing (rules-reference.md Open Items)
- UI framework (Svelte vs React vs vanilla) — decide at M2 kickoff
- Whether digital UI shows exact share holdings publicly or only at forced reveals (rules-reference.md §14)

## Next steps

1. Write ADR: engine state machine + pending-decision queue design (`/architecture-decision`)
2. Scaffold monorepo (package.json workspaces, tsconfig, Vitest, CI workflow)
3. Implement engine data modules (board, corporations, price table) → state machine → merger resolution, test-first per rule IDs
