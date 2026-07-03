import { describe, expect, it } from 'vitest';
import { applyAction, createGame, type GameState } from '@buyout/engine';
import { botAction } from '@buyout/bots';
import { makeState, row } from '../../helpers/make-state.ts';

function playOut(state: GameState, cap = 4000): GameState {
  let s = state;
  let steps = 0;
  while (s.phase.type !== 'gameOver' && steps < cap) {
    s = applyAction(s, botAction(s));
    steps++;
  }
  return s;
}

describe('heuristic bot completes full games', () => {
  const configs = [
    { label: 'classic 4p', players: 4, config: {} },
    { label: 'tycoon 3p', players: 3, config: { bonusMode: 'tycoon' as const } },
    { label: '2p phantom', players: 2, config: {} },
    { label: 'classic 6p', players: 6, config: {} },
  ];

  for (const { label, players, config } of configs) {
    it(`${label}: bot-vs-bot games finish for 5 seeds`, () => {
      for (let seed = 1; seed <= 5; seed++) {
        const state = createGame(
          Array.from({ length: players }, (_, i) => ({ id: `bot${i}`, name: `Bot ${i}`, isBot: true })),
          seed * 31,
          config,
        );
        const done = playOut(state);
        expect(done.phase.type).toBe('gameOver');
        expect(done.results).not.toBeNull();
        expect(done.results![0]!.rank).toBe(1);
      }
    });
  }

  it('bot decisions are deterministic for the same state', () => {
    const state = createGame(
      [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
      ],
      777,
    );
    expect(botAction(state)).toEqual(botAction(state));
  });
});

describe('bot decision quality (sanity checks)', () => {
  it('prefers founding a chain over placing a lone tile', () => {
    const s = makeState({
      board: { '5E': 'loose' },
      players: [{ hand: ['6E', '12A'] }, {}],
    });
    expect(botAction(s)).toEqual({ type: 'placeTile', tile: '6E' });
  });

  it('grows a chain it dominates rather than one an opponent dominates', () => {
    const s = makeState({
      board: { ...row('sierra', 'A', 1, 2), ...row('nomad', 'I', 1, 2) },
      players: [{ hand: ['3A', '3I'], shares: { sierra: 5 } }, { shares: { nomad: 5 } }],
    });
    expect(botAction(s)).toEqual({ type: 'placeTile', tile: '3A' });
  });

  it('triggers a merger where it holds the majority of the defunct chain', () => {
    const s = makeState({
      board: { ...row('zenith', 'A', 1, 3), ...row('sierra', 'A', 5, 6) },
      players: [{ hand: ['4A', '12I'], shares: { sierra: 8 } }, { shares: { sierra: 1 } }],
    });
    expect(botAction(s)).toEqual({ type: 'placeTile', tile: '4A' });
  });

  it('never buys stock it cannot afford and respects the 3-share cap', () => {
    const s = makeState({
      board: { ...row('zenith', 'C', 1, 3) },
      players: [{ hand: [], cash: 450, shares: { zenith: 2 } }, { shares: { zenith: 3 } }],
      phase: { type: 'buyAndEnd' },
    });
    const action = botAction(s);
    if (action.type !== 'buyAndEnd') throw new Error('expected buyAndEnd');
    const total = Object.values(action.purchases).reduce((a, b) => a + (b ?? 0), 0);
    expect(total).toBeLessThanOrEqual(3);
    // zenith costs $500 at size 3; with $450 the bot must buy nothing
    expect(total).toBe(0);
  });

  it('declares the end when it is winning', () => {
    const board = {
      ...row('zenith', 'A', 1, 12),
      ...row('zenith', 'B', 1, 12),
      ...row('zenith', 'C', 1, 12),
      ...row('zenith', 'D', 1, 5),
    };
    const s = makeState({
      board,
      players: [{ hand: [], cash: 20000, shares: { zenith: 5 } }, { cash: 1000 }],
      phase: { type: 'buyAndEnd' },
    });
    const action = botAction(s);
    if (action.type !== 'buyAndEnd') throw new Error('expected buyAndEnd');
    expect(action.declareEnd).toBe(true);
  });

  it('does not declare the end when it is losing', () => {
    const board = {
      ...row('zenith', 'A', 1, 12),
      ...row('zenith', 'B', 1, 12),
      ...row('zenith', 'C', 1, 12),
      ...row('zenith', 'D', 1, 5),
    };
    const s = makeState({
      board,
      players: [{ hand: [], cash: 1000 }, { cash: 50000, shares: { zenith: 10 } }],
      phase: { type: 'buyAndEnd' },
    });
    const action = botAction(s);
    if (action.type !== 'buyAndEnd') throw new Error('expected buyAndEnd');
    expect(action.declareEnd).toBeFalsy();
  });
});
