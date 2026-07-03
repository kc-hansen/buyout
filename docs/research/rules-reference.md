# Buyout! — Rules Reference (Engine Source of Truth)

**Status**: Approved baseline — every engine behavior traces to a rule ID in this document.
**Provenance**: Mechanics of the classic 1964 Sid Sackson merger/tile game (published over the years by 3M, Avalon Hill, Hasbro, and Renegade Game Studios). Game mechanics are not copyrightable; this document states all rules in our own words. All rules below were verified against official publisher rulebooks via adversarial multi-source research (2026-07-02). See [Sources](#sources).
**Branding**: *Buyout!* is an original name. The seven corporation names below are original to this project. Do not use the trademarked name of the original game, its hotel chain names, rulebook text, or artwork anywhere in code, UI, or docs (see [IP notes](#ip-notes)).

---

## 1. Components and setup (R1)

- **R1.1 Board**: 9 rows (A–I) × 12 columns (1–12) = 108 cells. One tile exists per cell, labeled `<column><row>` (e.g. `1A`, `12I`). Tiles start in a face-down bag/pool.
- **R1.2 Corporations**: exactly 7, in three price tiers. Our names:

  | Tier | Corporations | Flavor |
  |------|--------------|--------|
  | Budget (T1) | **Sierra**, **Nomad** | cheapest |
  | Standard (T2) | **Meridian**, **Cascade**, **Atlas** | middle |
  | Premium (T3) | **Regent**, **Zenith** | most expensive |

  Each corporation has **25 shares** in the bank. First letters are unique (S, N, M, C, A, R, Z) for single-character board display.
- **R1.3 Players**: 2–6. (2-player games use the Phantom Investor variant, R11.2.)
- **R1.4 Starting cash**: each player gets **$6,000** (denominations irrelevant digitally; physical split is 4×$1000 + 3×$500 + 5×$100).
- **R1.5 Turn order**: each player draws one tile and places it on its cell. The player whose tile is closest to `1A` goes first — compare **row letter first, then column number** (`9A` beats `1B`). These setup tiles remain on the board as unincorporated tiles. Play proceeds clockwise (digitally: fixed seat order).
- **R1.6 Starting hand**: each player then draws 6 tiles, hidden from other players.

## 2. Turn structure (R2)

On your turn, in strict order:

1. **R2.1 Place exactly one tile** from your hand onto its matching cell (resolving founding/growth/merger per §3–§5). If every tile in hand is unplayable, see R7.
2. **R2.2 Buy up to 3 shares** total, in any combination of corporations that are **currently on the board** (active), paying the current price per share (§8). Limited by bank supply and your cash. Buying zero is fine.
3. **R2.3 Draw one tile** to refill your hand to 6 (if the pool has any). Dead-tile exchange happens here (R7.2).

Game-end declaration may occur during a turn (R10).

## 3. Tile placement outcomes (R3)

Adjacency is **orthogonal only** (no diagonals). Placing a tile results in exactly one of:

- **R3.1 Isolated**: no adjacent tiles → it sits as an unincorporated tile.
- **R3.2 Founding**: adjacent to at least one unincorporated tile and no active corporation → founds a new corporation (§4).
- **R3.3 Growth**: adjacent to exactly one active corporation (possibly plus unincorporated tiles) → that corporation absorbs the placed tile **and every unincorporated tile now connected to it**.
- **R3.4 Merger**: adjacent to two or more active corporations → merger (§5).

## 4. Founding a corporation (R4)

- **R4.1** The placing player chooses **any inactive** corporation (one of the 7 not currently on the board) as the new corporation; it comprises the placed tile plus all connected unincorporated tiles.
- **R4.2 Founder's share**: the founder receives 1 free share of that corporation from the bank.
- **R4.3** If the bank has zero shares left of the chosen corporation: **default (classic/Hasbro)** — founder gets nothing. **Config option `founderCashWhenNoStock` (Renegade 2023)** — founder instead receives cash equal to the corporation's current share price.
- **R4.4 Eighth-corporation restriction**: while all 7 corporations are active, a tile whose placement would found an 8th corporation is **temporarily unplayable** — it cannot be placed, and it can NOT be discarded or exchanged (it may become playable after a merger frees a corporation).

## 5. Mergers (R5)

Triggered when a placed tile connects two or more active corporations.

- **R5.1 Sizing**: the merging tile (and any unincorporated tiles it connects) counts toward **neither** corporation for determining survivor, bonuses, or prices. All payouts use **pre-merger** sizes and prices.
- **R5.2 Survivor**: the largest corporation survives; the other(s) go defunct. If the largest are tied, the **merger-maker** (the placing player) chooses the survivor.
- **R5.3 Multi-way mergers** (3+ corporations): the largest survives; defunct corporations are resolved **one at a time, largest first**; the merger-maker breaks all ties in resolution order.
- **R5.4 Safety constraint**: a safe corporation (§6) can never go defunct. A tile that would merge **two or more safe** corporations is illegal to play (permanently unplayable, R7.1). Merging a safe corporation with smaller unsafe ones is legal — the safe one always survives.
- **R5.5 Resolution per defunct corporation**, in order:
  1. All players **reveal** their share counts in the defunct corporation.
  2. **Bonuses** are paid (§9) using the defunct corporation's pre-merger size.
  3. **Disposal**: starting with the merger-maker and proceeding clockwise, each holder disposes of their defunct shares in any mix of:
     - **Hold** them (pays off only if the corporation is re-founded later, or nothing at game end if inactive);
     - **Sell** to the bank at the pre-merger price;
     - **Trade** 2 defunct shares → 1 survivor share, limited by the bank's remaining survivor shares. (If supply runs out mid-disposal, remaining shares must be held or sold. Exact partial-trade rulings are not specified by any rulebook — see Open Items.)
- **R5.6** After the merger fully resolves, the merged corporation absorbs the merging tile and all connected tiles, and the merger-maker continues their turn (buy step, draw step).

## 6. Safe corporations (R6)

- **R6.1** A corporation with **11 or more tiles** is *safe*: it can never go defunct, forever.

## 7. Unplayable tiles (R7)

- **R7.1 Permanently unplayable**: a tile that would merge two or more safe corporations. It will never become legal.
- **R7.2 Dead-tile exchange (default, 1999/Renegade rule)**: at your draw step, you may reveal and discard **all** your permanently unplayable tiles (removed from the game) and draw that many replacements — once per turn; replacements that are themselves dead must wait until your next turn.
- **R7.3 Config option `fullHandRedeal` (2008 rule)**: instead of R7.2, a player with **no legal play at all** reveals their whole hand, sets it aside, and draws 6 fresh tiles.
- **R7.4** Temporarily unplayable tiles (R4.4) are never exchangeable under any rule.
- **R7.5** If a player has no playable tile and no exchange applies, they skip the placement step but still buy and draw.

## 8. Share prices (R8)

Price is keyed to corporation size (tile count) and tier. Classic bracket table (**R8.1**):

| Size | T1 (Sierra, Nomad) | T2 (Meridian, Cascade, Atlas) | T3 (Regent, Zenith) |
|------|-----|-----|-----|
| 2 | $200 | $300 | $400 |
| 3 | $300 | $400 | $500 |
| 4 | $400 | $500 | $600 |
| 5 | $500 | $600 | $700 |
| 6–10 | $600 | $700 | $800 |
| 11–20 | $700 | $800 | $900 |
| 21–30 | $800 | $900 | $1,000 |
| 31–40 | $900 | $1,000 | $1,100 |
| 41+ | $1,000 | $1,100 | $1,200 |

- **R8.2** Majority (primary) bonus = **10× share price**; minority (secondary) bonus = **5× share price** (i.e. $2,000–$12,000 and $1,000–$6,000).

## 9. Shareholder bonuses (R9)

Paid per defunct corporation at merger time (R5.5) and for every active corporation at game end (R10.3).

**Classic Mode (default)** — top two shareholders:

- **R9.1** Largest holder gets the majority bonus; second-largest gets the minority bonus.
- **R9.2 Sole shareholder**: if only one player holds shares, they receive **both** bonuses.
- **R9.3 Majority tie**: tied players split (majority + minority) evenly, **rounded up to the nearest $100** each; no separate minority bonus is paid.
- **R9.4 Minority tie**: tied players split the minority bonus evenly, rounded up to the nearest $100.
- **R9.5** Players with zero shares get nothing; there is no requirement that anyone hold shares — if nobody does, no bonuses are paid.

**Tycoon Mode (config option `tycoonBonuses`)** — top three shareholders (primary/secondary/tertiary), per the 2016/Renegade three-tier system:

- **R9.6** Sole shareholder receives primary + **tertiary** (not secondary).
- **R9.7** Primary tie: tied players split (primary + secondary) rounded up to the nearest $100; the next-largest holder receives the tertiary bonus.
- **R9.8** ⚠️ Exact tertiary bonus amounts are **not yet captured** — pull the numbers from the Renegade rulebook price chart before implementing Tycoon Mode (Open Items).

## 10. Game end and scoring (R10)

- **R10.1 End conditions**: during their turn, the current player **may announce** the end if (a) any active corporation has **41+ tiles**, or (b) **every** active corporation is safe. Announcing is optional — a player may legally decline (e.g. to keep buying). The announcer finishes their turn normally.
- **R10.2** The game cannot end while neither condition holds. (Tile-pool exhaustion does not end the game; players simply stop drawing.)
- **R10.3 Final scoring**: pay shareholder bonuses (§9) for **every active corporation**, then every player sells all shares in active corporations at current prices. Shares in inactive corporations are worthless.
- **R10.4** Most money wins. (Money ties = shared win; no official tiebreaker found — see Open Items.)

## 11. Money and trading restrictions (R11)

- **R11.1** Shares of **active** corporations can never be sold or traded outside of merger disposal (R5.5) and final scoring. No player-to-player deals, no loans from players or bank. A player with $0 keeps taking full turns but cannot buy.

## 12. Two-player variant — Phantom Investor (R11.2, config `phantomInvestor`)

- In 2-player games (Classic Mode only), at each merger a neutral "phantom investor" holds a random number of shares in the acquired corporation, for bonus ranking only. Its holding is the **column number** of a tile drawn from the pool (e.g. tile `9F` → 9 shares). The phantom collects its bonus money out of the game (it never buys, trades, or scores).
- **R12.1 (design decision, multi-way mergers)**: the official text ("at each merger, draw a tile … shares in the company being acquired") is singular, but a multi-way merger acquires *several* companies, each with its own bonus payout. We draw **one tile per defunct corporation**, so the phantom holds an independent random position in each acquired chain and ranks separately for each chain's bonus. Drawn tiles are removed from the game (not returned to the pool).

## 13. Rule config summary (engine `RulesConfig`)

| Option | Default | Alternative |
|--------|---------|-------------|
| `bonusMode` | `classic` (top 2) | `tycoon` (top 3, R9.6–R9.8) |
| `founderCashWhenNoStock` | `false` (no compensation) | `true` (cash at current price) |
| `deadTileRule` | `exchangeAtDraw` (R7.2) | `fullHandRedeal` (R7.3) |
| `phantomInvestor` | auto-on for 2 players | off |

The 2016 fork (10×10 board, 24 shares, safe at 10, end at 38, rescaled brackets) is **out of scope** — we implement the classic lineage only.

## 14. Implementation notes (engine design implications)

- **Interrupt-style decisions**: mergers pause the acting player's turn for decisions by *other* players (disposal order R5.5.3) and by the merger-maker (tie-breaks R5.2/R5.3). The engine must model a **pending-decision queue**, not a simple one-action-per-player loop.
- **Determinism**: all randomness (tile pool order, phantom investor draws) comes from a seeded RNG in the initial state → enables replay, testing, and bot simulation.
- **Hidden information**: hands and the pool order are private; share holdings are public **except** exact counts are only force-revealed at mergers (R5.5.1). Decide before multiplayer: whether purchase history makes holdings effectively public in the UI (physical play allows tracking; most digital versions show holdings openly — pick and document).
- Every rule ID above (R1.1–R11.2) should have at least one engine unit test referencing it.

## Open items

1. ~~**Tycoon tertiary bonus values**~~ — RESOLVED 2026-07-02: extracted from the current publisher's rulebook chart (p.10). Primary = 10× price, tertiary = 5× price, secondary is an irregular lookup column (see `src/engine/price-table.ts`). Tie handling: primary tie splits primary+secondary (rounded up to $100), next holder drops to tertiary; secondary tie splits secondary+tertiary; tertiary tie splits tertiary; exactly two holders → tertiary ignored; sole holder → primary+tertiary.
2. **2-for-1 trade with insufficient survivor supply** — no explicit official ruling found; our house rule: trades allowed up to remaining supply, leftovers must be held/sold.
3. **Money tie at game end** — no official tiebreaker found; our rule: shared victory (tied rank).
4. ~~**Phantom Investor tile handling after draw**~~ — RESOLVED: tiles are removed from the game, and one tile is drawn per defunct corporation in multi-way mergers (see R12.1). Locked by test `phantom investor draws once per defunct chain`.
5. **Tile exhaustion stall** — HOUSE RULE: if the pool and every hand are empty and no end condition has been declared, the physical game would stall; the engine auto-ends the game with normal final scoring at that point.

## IP notes

- Game **mechanics are not copyrightable** (US Copyright Office guidance; 17 U.S.C. §102(b) idea/expression dichotomy).
- The original game's name is an active Hasbro trademark, currently licensed to Renegade Game Studios (2023 edition) — do not use it in the product name, repo description, or marketing. A factual note like "inspired by the classic 1964 Sid Sackson merger game" is acceptable in the README.
- Do not copy rulebook text, board art, logos, or the original hotel-chain names.
- Do not reuse code from `github.com/tlstyer/acquire` (no license = all rights reserved). Design inspiration only.

## Sources

Official rulebooks (rules verified 3-0 by adversarial multi-vote fact-checking against these primary sources):

- Renegade Game Studios rulebook (2023): https://renegadegamestudios.com/content/File%20Storage%20for%20site/Rulebooks/Acquire/Acquire_RGS_Rulebook_WEB.pdf
- Hasbro/Avalon Hill rulebook (2008): https://media.wizards.com/2015/downloads/ah/acquire_rules.pdf
- Avalon Hill/Monarch rulebook (1999): https://www.hasbro.com/common/instruct/Acquire(MonarchAH).PDF (mirror: https://fgbradleys.com/wp-content/uploads/rules/Acquire.pdf)
- Hasbro 2016 edition (C0096, the out-of-scope fork): https://instructions.hasbro.com/en-us/instruction/acquire
- IP doctrine: https://www.copyright.gov/register/tx-games.html
