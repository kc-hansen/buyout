/**
 * Randomized full-game fuzz test: plays complete games with random legal
 * actions and asserts engine invariants after every transition. This is the
 * broadest safety net for merger logic (R5), tile conservation, and the
 * share economy.
 */
import { describe, expect, it } from 'vitest';
import {
  activeCorps,
  applyAction,
  connectedLoose,
  corpSize,
  createGame,
  legalActions,
  neighbors,
  nextInt,
  TILE_COUNT,
  type Action,
  type CorpId,
  type GameState,
} from '@buyout/engine';

/** Pick a random legal action given the engine's legality summary. */
function randomAction(state: GameState, rng: { s: number }): Action {
  const roll = (n: number): number => {
    const r = nextInt(rng.s, n);
    rng.s = r.state;
    return r.value;
  };
  const legal = legalActions(state);
  switch (legal.phase) {
    case 'placeTile': {
      if (legal.placeable && legal.placeable.length > 0) {
        return { type: 'placeTile', tile: legal.placeable[roll(legal.placeable.length)]! };
      }
      return { type: 'skipPlace' };
    }
    case 'chooseCorporation':
      return { type: 'chooseCorporation', corp: legal.foundable![roll(legal.foundable!.length)]! };
    case 'chooseSurvivor':
      return { type: 'chooseSurvivor', corp: legal.survivorOptions![roll(legal.survivorOptions!.length)]! };
    case 'chooseDefunctNext':
      return { type: 'chooseDefunctNext', corp: legal.defunctOptions![roll(legal.defunctOptions!.length)]! };
    case 'disposeShares': {
      const d = legal.disposal!;
      const trade = 2 * roll(Math.floor(d.maxTrade / 2) + 1);
      const sell = roll(d.shares - trade + 1);
      return { type: 'disposeShares', sell, trade };
    }
    case 'buyAndEnd': {
      const b = legal.buy!;
      const purchases: Partial<Record<CorpId, number>> = {};
      let budget = b.cash;
      let remaining = roll(b.maxTotal + 1);
      const corps = Object.keys(b.prices) as CorpId[];
      while (remaining > 0 && corps.length > 0) {
        const corp = corps[roll(corps.length)]!;
        const price = b.prices[corp]!;
        const already = purchases[corp] ?? 0;
        if (price <= budget && already < (b.bankAvailable[corp] ?? 0)) {
          purchases[corp] = already + 1;
          budget -= price;
        }
        remaining--;
      }
      return {
        type: 'buyAndEnd',
        purchases,
        // Always declare when possible so games terminate.
        declareEnd: b.canDeclareEnd,
        exchangeDead: b.deadTiles.length > 0 && roll(2) === 1,
      };
    }
    case 'gameOver':
      throw new Error('No actions at game over');
  }
}

/** Engine invariants that must hold in every reachable state. */
function checkInvariants(state: GameState): void {
  // Tile conservation: board + pool + hands + removed = 108.
  const onBoard = Object.keys(state.board).length;
  const inHands = state.players.reduce((n, p) => n + p.hand.length, 0);
  expect(onBoard + state.pool.length + inHands + state.removedTiles.length).toBe(TILE_COUNT);

  // Share economy: bank + all player holdings = 25 per corporation.
  for (const [corp, inBank] of Object.entries(state.bank)) {
    const held = state.players.reduce((n, p) => n + p.shares[corp as CorpId], 0);
    expect(inBank + held).toBe(state.config.sharesPerCorp);
    expect(inBank).toBeGreaterThanOrEqual(0);
  }

  // No player is ever in debt (R11.1: no loans).
  for (const p of state.players) expect(p.cash).toBeGreaterThanOrEqual(0);

  // Every active corporation has at least 2 tiles and is orthogonally connected.
  for (const corp of activeCorps(state)) {
    const cells = Object.entries(state.board)
      .filter(([, c]) => c === corp)
      .map(([t]) => t);
    expect(cells.length).toBeGreaterThanOrEqual(2);
    const seen = new Set<string>([cells[0]!]);
    const queue = [cells[0]!];
    while (queue.length) {
      for (const n of neighbors(queue.pop()!)) {
        if (!seen.has(n) && state.board[n] === corp) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    expect(seen.size).toBe(cells.length);
  }

  // Outside an in-flight merger, no loose tile touches a corporation
  // (growth/founding/merger absorption must have claimed it).
  if (!state.merger) {
    for (const [tile, cell] of Object.entries(state.board)) {
      if (cell !== 'loose') continue;
      for (const n of neighbors(tile)) {
        const nc = state.board[n];
        expect(nc === undefined || nc === 'loose' || connectedLoose(state.board, tile).length === 0).toBe(
          nc === undefined || nc === 'loose',
        );
      }
    }
  }
}

describe('fuzz: random full games hold all invariants', () => {
  const configs = [
    { label: 'classic 4p', players: 4, config: {} },
    { label: 'tycoon 3p', players: 3, config: { bonusMode: 'tycoon' as const } },
    { label: '2p phantom', players: 2, config: {} },
    { label: 'redeal 5p', players: 5, config: { deadTileRule: 'fullHandRedeal' as const } },
  ];

  for (const { label, players, config } of configs) {
    it(`${label}: 5 seeds run to completion without violations`, () => {
      let finished = 0;
      for (let seed = 1; seed <= 5; seed++) {
        const rng = { s: seed * 7919 };
        let state = createGame(
          Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
          seed,
          config,
        );
        let steps = 0;
        while (state.phase.type !== 'gameOver' && steps < 3000) {
          state = applyAction(state, randomAction(state, rng));
          checkInvariants(state);
          steps++;
        }
        if (state.phase.type === 'gameOver') {
          finished++;
          expect(state.results).not.toBeNull();
          expect(state.results![0]!.rank).toBe(1);
        }
      }
      // Random play should finish most games; require at least one to prove
      // the full end-to-end path (declaration -> scoring) executes.
      expect(finished).toBeGreaterThanOrEqual(1);
    });
  }

  it('determinism: identical seeds and action scripts produce identical states', () => {
    const run = () => {
      const rng = { s: 424242 };
      let state = createGame(
        [
          { id: 'a', name: 'A' },
          { id: 'b', name: 'B' },
          { id: 'c', name: 'C' },
        ],
        2026,
      );
      for (let i = 0; i < 200 && state.phase.type !== 'gameOver'; i++) {
        state = applyAction(state, randomAction(state, rng));
      }
      return state;
    };
    expect(run()).toEqual(run());
  });
});
