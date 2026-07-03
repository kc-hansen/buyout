import { describe, expect, it } from 'vitest';
import { createGame, playerView } from '@buyout/engine';

const players = [
  { id: 'alice', name: 'Alice' },
  { id: 'bob', name: 'Bob', isBot: true },
  { id: 'carol', name: 'Carol' },
];

describe('playerView redaction (rules-reference §14, ADR-0001)', () => {
  it('shows your hand but only hand counts for others', () => {
    const state = createGame(players, 7);
    const view = playerView(state, 'bob');
    expect(view.you).toBe(1);
    expect(view.hand).toEqual(state.players[1]!.hand);
    for (const p of view.players) {
      expect(p).not.toHaveProperty('hand');
      expect(p.handCount).toBe(6);
    }
  });

  it('hides pool order and RNG state, exposes only the pool count', () => {
    const state = createGame(players, 7);
    const view = playerView(state, 'alice');
    expect(view).not.toHaveProperty('pool');
    expect(view).not.toHaveProperty('rng');
    expect(view.poolCount).toBe(state.pool.length);
  });

  it('gives spectators an empty hand and you = -1', () => {
    const state = createGame(players, 7);
    const view = playerView(state, 'nobody');
    expect(view.you).toBe(-1);
    expect(view.hand).toEqual([]);
  });

  it('exposes public game facts: cash, shares, bank, board, phase, events', () => {
    const state = createGame(players, 7);
    const view = playerView(state, 'carol');
    expect(view.players[0]!.cash).toBe(6000);
    expect(view.bank.sierra).toBe(25);
    expect(view.phase.type).toBe('placeTile');
    expect(view.events.length).toBeGreaterThan(0);
  });
});
