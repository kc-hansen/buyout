# ADR-0001: Rules Engine as Pure State Machine with Pending-Decision Queue

**Status**: Accepted
**Date**: 2026-07-02
**Deciders**: KC (approved autonomous build), technical-director role
**Design source**: `docs/research/rules-reference.md` (rule IDs cited as R-numbers)

## Context

Buyout! is a turn-based tile/stock game whose one structurally hard problem is
**mergers**: a single tile placement can suspend the acting player's turn and
demand decisions from *other* players (defunct-share disposal proceeds clockwise
from the merger-maker, R5.5) and from the merger-maker (survivor and resolution-order
tie-breaks, R5.2/R5.3), possibly across multiple defunct corporations. The engine
must serve four consumers with identical behavior: browser UI (hot-seat), AI bots
(which simulate thousands of states), a future authoritative multiplayer server,
and the test suite.

## Decision

1. **Pure functional core.** The engine (`src/engine/`) exposes:
   - `createGame(config, players, seed): GameState`
   - `legalActions(state): ActionDescriptor` — what may be done now, and by whom
   - `applyAction(state, action): GameState` — validates, returns a **new** state
     (no mutation); throws `RulesError` with a rule ID on illegal actions
   - `playerView(state, playerId): PlayerView` — redacts hidden info (hands, pool
     order, RNG state) for clients
   No I/O, DOM, network, timers, or `Math.random()` — all randomness comes from a
   seeded PRNG (mulberry32) whose state lives inside `GameState`.

2. **Explicit phase machine with a decision queue.** `state.phase` is a tagged
   union; exactly one (player, action-type) pair is legal at any moment:
   - `placeTile` — current player places or (if nothing playable, R7.5) skips
   - `chooseCorporation` — founder picks which inactive corporation to found (R4.1)
   - `chooseSurvivor` / `chooseDefunctNext` — merger-maker tie-breaks (R5.2/R5.3)
   - `disposeShares` — the queued holder chooses keep/sell/trade split (R5.5)
   - `buyAndEnd` — current player buys 0–3 shares, optionally declares game end
     (R10.1), optionally exchanges dead tiles (R7.2); engine then auto-draws and
     advances the turn
   - `gameOver` — terminal; final scores computed (R10.3)
   Merger bookkeeping (involved corporations, pre-merger sizes, defunct queue,
   disposal cursor) lives in `state.merger` while a merger is in flight.

3. **Append-only event log.** Every `applyAction` appends semantic events
   (`corpFounded`, `mergerStarted`, `bonusesPaid`, …) to `state.events`. The UI
   drives animations exclusively from events; bots and the server ignore them.
   Events never influence rules logic.

4. **Data-driven gameplay values.** Prices, bonus multipliers, thresholds, and
   corporation identities live in data modules (`corporations.ts`,
   `price-table.ts`, `default-config.ts`), keyed by `RulesConfig` (R13) so
   Classic/Tycoon and other variants are configuration, not code forks.

5. **Tests reference rule IDs.** Every test cites the R-number it verifies;
   coverage floor 90% for the engine (see technical-preferences.md).

## Alternatives considered

- **boardgame.io framework** — rejected (user decision 2026-07-02): its
  phase/stage abstractions fit poorly with Acquire-style interrupt disposal
  rounds, adds a dependency for logic we can express directly, and the project
  is semi-dormant.
- **OO mutable `Game` class** — rejected: mutation complicates bot simulation
  (cheap cloning is a hard requirement), undo/replay, and server reconciliation.
- **Coroutine/generator-driven flow** (yield for each decision) — rejected:
  suspended generators don't serialize, which breaks server persistence and
  save/resume; an explicit phase enum serializes trivially.

## Consequences

- Bots simulate by cloning state (`structuredClone`) and replaying actions —
  no engine changes needed for MCTS later.
- A future server is a thin loop: receive action → validate via `applyAction` →
  broadcast `playerView`s. Transport choice (WebSocket vs WebRTC) stays open.
- Hidden-information policy is centralized in `playerView` (rules-reference §14).
- The UI must reconstruct game flow from events; this costs some UI code but
  keeps the engine presentation-free.
- All state must remain JSON-serializable (no Maps/Sets/classes in `GameState`).
