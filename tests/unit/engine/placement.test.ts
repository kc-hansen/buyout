import { describe, expect, it } from 'vitest';
import { classifyPlacement, deadTilesInHand, foundableCorps, playableTiles } from '@buyout/engine';
import { makeState, row } from '../../helpers/make-state.ts';

describe('placement classification (R3)', () => {
  it('R3.1: isolated tile is lone', () => {
    const state = makeState({ board: { '5E': 'loose' } });
    expect(classifyPlacement(state, '1A')).toEqual({ kind: 'lone' });
  });

  it('R3.2: adjacent to a loose tile founds a corporation', () => {
    const state = makeState({ board: { '5E': 'loose' } });
    expect(classifyPlacement(state, '6E')).toEqual({ kind: 'found' });
  });

  it('R3.3: adjacent to exactly one corporation grows it', () => {
    const state = makeState({ board: row('sierra', 'A', 1, 2) });
    expect(classifyPlacement(state, '3A')).toEqual({ kind: 'grow', corp: 'sierra' });
  });

  it('R3.4: adjacent to two corporations is a merger', () => {
    const state = makeState({
      board: { ...row('sierra', 'A', 1, 2), ...row('nomad', 'A', 4, 5) },
    });
    const p = classifyPlacement(state, '3A');
    expect(p.kind).toBe('merger');
    if (p.kind === 'merger') expect(new Set(p.corps)).toEqual(new Set(['sierra', 'nomad']));
  });

  it('R4.4: tile that would found an 8th corporation is temporarily unplayable', () => {
    // All 7 corporations active (2 tiles each), plus one loose tile far away.
    const board = {
      ...row('sierra', 'A', 1, 2),
      ...row('nomad', 'B', 1, 2),
      ...row('meridian', 'C', 1, 2),
      ...row('cascade', 'D', 1, 2),
      ...row('atlas', 'E', 1, 2),
      ...row('regent', 'F', 1, 2),
      ...row('zenith', 'G', 1, 2),
      '12I': 'loose' as const,
    };
    const state = makeState({ board });
    expect(foundableCorps(state)).toEqual([]);
    expect(classifyPlacement(state, '11I')).toEqual({ kind: 'eighth' });
    // But growing an existing corporation is still fine.
    expect(classifyPlacement(state, '3A')).toEqual({ kind: 'grow', corp: 'sierra' });
  });

  it('R7.1: tile between two safe corporations is permanently unplayable', () => {
    const state = makeState({
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) },
    });
    // 1B connects sierra (11 tiles, safe) and nomad (11 tiles, safe)
    expect(classifyPlacement(state, '1B')).toEqual({ kind: 'dead' });
  });

  it('R5.4: merging a safe corporation with a small one is legal', () => {
    const state = makeState({
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 2) },
    });
    // 1B touches sierra (safe) and 1C-2C nomad (2 tiles) -> legal merger
    const p = classifyPlacement(state, '1B');
    expect(p.kind).toBe('merger');
  });

  it('hand helpers: playableTiles and deadTilesInHand', () => {
    const state = makeState({
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) },
      players: [{ hand: ['1B', '5E', '12I'] }, {}],
    });
    expect(playableTiles(state, 0)).toEqual(['5E', '12I']);
    expect(deadTilesInHand(state, 0)).toEqual(['1B']);
  });
});
