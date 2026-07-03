# Active Session State

**Last updated**: 2026-07-02
**Project**: Buyout! — original web implementation of the classic 1964 tile-and-stock merger board game genre (multiplayer + AI bots, hosted via GitHub / GitHub Pages)

## Current task

Concept phase complete (research + core decisions). Next: scaffold the monorepo and begin Milestone 1 (rules engine + tests).

## Decisions made (2026-07-02)

1. **Game name**: *Buyout!* — original branding; never use the original game's trademarked name or hotel-chain names (IP research: mechanics are not copyrightable; name/art/rulebook text are protected)
2. **Corporations** (original names, 3 tiers): Sierra, Nomad (budget) / Meridian, Cascade, Atlas (standard) / Regent, Zenith (premium)
3. **Ruleset**: classic lineage (9×12 board, 108 tiles, 25 shares, safe at 11, end at 41+/all-safe); Tycoon Mode, phantom-investor 2P variant, and dead-tile rule variants as config options; 2016 Hasbro fork out of scope
4. **Stack**: hand-rolled TypeScript engine (no boardgame.io), npm workspaces monorepo (`src/engine`, `src/bots`, `src/client`, `src/server` deferred), Vite + Vitest, client on GitHub Pages
5. **Multiplayer**: deferred — bots/hot-seat first (Milestone 2); transport (WebSocket server vs WebRTC P2P) decided at Milestone 3; engine stays transport-agnostic
6. **AI**: heuristic bot first, MCTS later (deterministic seeded-RNG engine enables simulation)

## Milestones

- [x] M0: Deep research (rules 3-0 verified against 4 official rulebooks; implementations; IP) + core decisions
- [ ] M1: Rules spec → engine with full test suite (every rule ID R1.1–R11.2 tested)
- [ ] M2: Playable vs bots / hot-seat in browser, deployed to GitHub Pages
- [ ] M3: Online multiplayer (transport decision + lobby + reconnection)
- [ ] M4: Stronger AI, Tycoon Mode, polish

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
