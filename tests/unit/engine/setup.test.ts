import { describe, expect, it } from 'vitest';
import { createGame, RulesError, TILE_COUNT } from '@buyout/engine';

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));

describe('game creation (R1)', () => {
  it('R1.3: supports 2-6 players only', () => {
    expect(() => createGame(players(1), 42)).toThrow(RulesError);
    expect(() => createGame(players(7), 42)).toThrow(RulesError);
    expect(() => createGame(players(2), 42)).not.toThrow();
    expect(() => createGame(players(6), 42)).not.toThrow();
  });

  it('R1.2/R1.4/R1.6: 25 shares banked per corporation, $6000 cash, 6-tile hands', () => {
    const state = createGame(players(4), 42);
    for (const shares of Object.values(state.bank)) expect(shares).toBe(25);
    for (const p of state.players) {
      expect(p.cash).toBe(6000);
      expect(p.hand).toHaveLength(6);
      for (const n of Object.values(p.shares)) expect(n).toBe(0);
    }
  });

  it('accounts for all 108 tiles: pool + hands + turn-order board tiles', () => {
    const state = createGame(players(4), 42);
    const boardTiles = Object.keys(state.board);
    expect(boardTiles).toHaveLength(4); // one turn-order tile per player (R1.5)
    const total = state.pool.length + 4 * 6 + boardTiles.length;
    expect(total).toBe(TILE_COUNT);
    // No duplicates anywhere
    const all = [...state.pool, ...boardTiles, ...state.players.flatMap((p) => p.hand)];
    expect(new Set(all).size).toBe(TILE_COUNT);
  });

  it('R1.5: first player owns the start tile closest to 1A (row first, then column)', () => {
    const state = createGame(players(4), 42);
    const started = state.events.find((e) => e.t === 'gameStarted')!;
    if (started.t !== 'gameStarted') throw new Error('unreachable');
    const rows = 'ABCDEFGHI';
    const key = (tile: string) => {
      const m = /^(\d+)([A-I])$/.exec(tile)!;
      return rows.indexOf(m[2]!) * 100 + Number(m[1]);
    };
    const best = [...started.startTiles].sort((a, b) => key(a.tile) - key(b.tile))[0]!;
    expect(state.current).toBe(best.player);
    expect(started.first).toBe(best.player);
  });

  it('is deterministic: same seed, same game; different seed, different shuffle', () => {
    const a = createGame(players(3), 1234);
    const b = createGame(players(3), 1234);
    const c = createGame(players(3), 99);
    expect(a.pool).toEqual(b.pool);
    expect(a.players.map((p) => p.hand)).toEqual(b.players.map((p) => p.hand));
    expect(a.pool).not.toEqual(c.pool);
  });

  it('R12: phantom investor with tycoon bonuses is rejected for 2 players', () => {
    expect(() =>
      createGame(players(2), 42, { bonusMode: 'tycoon', phantomInvestor: true }),
    ).toThrow(RulesError);
    expect(() =>
      createGame(players(2), 42, { bonusMode: 'tycoon', phantomInvestor: false }),
    ).not.toThrow();
  });
});
