# Buyout!

**A free, open-source web board game of corporate mergers and stock-market tycoons.**
Found corporations, force mergers, and corner the market — against AI opponents or
friends on the same device. Runs entirely in the browser: no install, no accounts,
no server required.

> *Buyout!* is an original game inspired by the classic 1964 tile-and-stock merger
> board game genre. Game **rules and mechanics are not copyrightable**, but names and
> artwork are — so every corporation name, all rules text, and all artwork in this
> project are original. See [Intellectual property](#intellectual-property).

---

## Play

- **Local dev:** `npm install` then `npm run dev`, open the printed URL.
- **Hosted:** any static host works. This repo auto-deploys the client to GitHub
  Pages on every push to `main` (see `.github/workflows/deploy.yml`).

Choose 2–6 players, mark each seat as human or bot, optionally enable **Tycoon Mode**,
and start. Bots play instantly; multiple humans share one device with a privacy
pass-screen between turns. Your game auto-saves — close the tab and **Resume** later.

## How to play (30-second version)

1. **Place a tile** from your hand onto its square. Tiles next to each other form
   **corporations**; the founder gets a free share.
2. When your tile bridges two corporations, they **merge** — the bigger one survives,
   and shareholders of the smaller one get **majority/minority bonus payouts**. You
   then keep, sell, or trade (2-for-1) your defunct shares.
3. **Buy up to 3 shares** per turn in any corporation on the board. Bigger
   corporations mean pricier shares and larger payouts.
4. A corporation of **11+ tiles is "safe"** and can never be swallowed.
5. When one corporation hits 41 tiles or every corporation is safe, anyone may
   **declare the end**. All shares cash out; **most money wins.**

Full, precise rules with edition citations: [`docs/research/rules-reference.md`](docs/research/rules-reference.md).

## Project structure

```
src/engine/   Pure, deterministic rules engine — no I/O, no dependencies, seeded RNG
src/bots/     Heuristic AI players built on the engine
src/client/   Vite + TypeScript web UI (animations, no framework)
tests/        Vitest suites — 94 tests incl. randomized full-game fuzzing
docs/         Rules reference, architecture decision records
```

The **engine is the single source of truth**: the UI, the bots, and any future
multiplayer server all drive the exact same rules code. It is a pure state machine
(`createGame` → `legalActions` / `applyAction` → `playerView`) with an explicit
pending-decision queue for the interrupt-style choices that mergers require. See
[`docs/architecture/ADR-0001-engine-state-machine.md`](docs/architecture/ADR-0001-engine-state-machine.md).

## Development

```bash
npm install        # install workspaces
npm run dev        # run the client with hot reload
npm test           # run all unit + fuzz tests
npm run coverage   # tests with the 90% engine coverage gate
npm run typecheck  # strict TypeScript, no emit
npm run build      # production client build -> src/client/dist
```

Every gameplay rule has an ID (`R1.1`–`R13`) in the rules reference, and every rule
ID is covered by a referencing test. A randomized fuzz harness plays thousands of
full games checking invariants (tile conservation, share conservation, no debt,
corporation connectivity) after every action.

## Roadmap

- [x] Verified rules engine + full test suite
- [x] Heuristic AI opponents
- [x] Animated browser client (vs bots + hot-seat), GitHub Pages deploy
- [ ] Online multiplayer (engine is already transport-agnostic; WebSocket vs WebRTC TBD)
- [ ] Stronger AI (Monte Carlo tree search — the deterministic engine makes this cheap)

## Intellectual property

Game mechanics and rules are not protected by copyright (US Copyright Office
guidance; 17 U.S.C. §102(b)). What *is* protected — the original game's name, its
hotel-chain names, published rulebook text, and artwork — is **not used here**. All
seven corporation names (Sierra, Nomad, Meridian, Cascade, Atlas, Regent, Zenith),
all rules wording, and all visual design are original to this project. This project
is an independent, non-commercial fan work and is not affiliated with or endorsed by
any publisher of the original game.

## License

MIT — see [`LICENSE`](LICENSE).
