# Technical Preferences

<!-- Populated by /setup-engine. Updated as the user makes decisions throughout development. -->
<!-- All agents reference this file for project-specific standards and conventions. -->

## Engine & Language

- **Engine**: None — custom TypeScript web application (no game engine; turn-based board game rendered in the DOM)
- **Language**: TypeScript (strict mode, no `any` in engine code)
- **Rendering**: HTML/CSS Grid for the 9×12 board; no canvas/WebGL needed at current scope
- **Physics**: N/A

## Input & Platform

- **Target Platforms**: Any modern browser — desktop and mobile; client hosted on GitHub Pages
- **Input Methods**: Mouse, Touch, Keyboard
- **Primary Input**: Mouse/tap (click a tile, click buy buttons)
- **Gamepad Support**: None
- **Touch Support**: Full — the UI must be playable one-handed on a phone
- **Platform Notes**: No install, no accounts for local play; bots/hot-seat must work offline once loaded

## Repository Layout (npm workspaces monorepo)

- `src/engine/` — pure rules engine: deterministic, zero runtime dependencies, no I/O, seeded RNG
- `src/bots/` — AI players built on the engine (heuristic first, MCTS later)
- `src/client/` — Vite web app (UI), consumes engine + bots
- `src/server/` — deferred: thin authoritative WebSocket server (transport decision postponed; engine design keeps WebSocket and WebRTC both viable)

## Naming Conventions

- **Classes**: PascalCase (`GameState`, `MergerDecision`); types/interfaces also PascalCase
- **Variables**: camelCase (functions too)
- **Signals/Events**: camelCase past-tense (`tilePlaced`, `mergerResolved`)
- **Files**: kebab-case (`merger-resolver.ts`, `price-table.ts`)
- **Scenes/Prefabs**: N/A — web UI components in `src/client/components/`, PascalCase
- **Constants**: SCREAMING_SNAKE_CASE

## Performance Budgets

- **Target Framerate**: 60 fps UI interactions (turn-based game — no per-frame game loop)
- **Frame Budget**: N/A beyond 60 fps interactions
- **Draw Calls**: N/A (DOM rendering); client bundle ≤ 500 KB gzipped
- **Memory Ceiling**: engine `GameState` must be cheaply cloneable (bots simulate thousands of states); heuristic bot move < 100 ms, future MCTS bot < 2 s

## Testing

- **Framework**: Vitest
- **Minimum Coverage**: 90% statements + branches for `src/engine/`; client tested at interaction level, no hard threshold
- **Required Tests**: every rule ID in `docs/research/rules-reference.md` (R1.1–R11.2) has at least one referencing unit test; all merger/bonus/tie/edge cases; determinism (same seed → same game)

## Forbidden Patterns

- No `Math.random()` or `Date.now()` inside the engine — all randomness flows from the seeded RNG in state
- No I/O, DOM, network, or timer access in `src/engine/` or `src/bots/`
- No runtime dependencies in the engine package
- Gameplay values (prices, bonuses, thresholds, corporation names) live in data modules (`price-table.ts`, `corporations.ts`), never inline in logic
- No code copied from `tlstyer/acquire` or any unlicensed repository
- No use of the original game's trademarked name or hotel-chain names in code, UI, or docs (see `docs/research/rules-reference.md` → IP notes)

## Allowed Libraries / Addons

- Build/test: Vite, Vitest, TypeScript
- Client UI framework: to be chosen at Milestone 2 kickoff (candidates: Svelte, React, vanilla + lit-html) — engine and bots must not depend on it
- Server (deferred): Node `ws` or equivalent when Milestone 3 begins

## Architecture Decisions Log

- [Pending — first ADRs to write: engine state-machine + pending-decision queue design; monorepo layout; UI framework choice at M2]

## Engine Specialists

- **Primary**: technical-director (architecture) / lead-programmer (code review)
- **Language/Code Specialist**: lead-programmer (TypeScript)
- **Shader Specialist**: N/A
- **UI Specialist**: ui-programmer
- **Additional Specialists**: ai-programmer (bots), network-programmer (M3 multiplayer), qa-lead (test strategy)
- **Routing Notes**: no engine-vendor specialists apply (not Godot/Unity/Unreal); route by subsystem below

### File Extension Routing

| File Extension / Type | Specialist to Spawn |
|-----------------------|---------------------|
| Game code (`src/engine/**/*.ts`) | gameplay-programmer (review: lead-programmer) |
| Bot code (`src/bots/**/*.ts`) | ai-programmer |
| UI / screen files (`src/client/**`) | ui-programmer |
| Netcode (`src/server/**`) | network-programmer |
| Native extension / plugin files | N/A |
| General architecture review | technical-director |
