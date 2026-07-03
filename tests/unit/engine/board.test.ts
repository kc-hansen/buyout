import { describe, expect, it } from 'vitest';
import {
  allTiles,
  compareTilesForTurnOrder,
  connectedLoose,
  neighbors,
  parseTile,
  tileId,
  TILE_COUNT,
} from '@buyout/engine';

describe('board geometry (R1.1)', () => {
  it('has 108 tiles on a 9x12 grid', () => {
    const tiles = allTiles();
    expect(tiles).toHaveLength(108);
    expect(TILE_COUNT).toBe(108);
    expect(new Set(tiles).size).toBe(108);
    expect(tiles).toContain('1A');
    expect(tiles).toContain('12I');
  });

  it('parses and formats tile ids', () => {
    expect(parseTile('1A')).toEqual({ col: 1, row: 0 });
    expect(parseTile('12I')).toEqual({ col: 12, row: 8 });
    expect(tileId(7, 3)).toBe('7D');
    expect(() => parseTile('13A')).toThrow();
    expect(() => parseTile('0A')).toThrow();
    expect(() => parseTile('5J')).toThrow();
  });

  it('adjacency is orthogonal only (R3)', () => {
    expect(new Set(neighbors('1A'))).toEqual(new Set(['2A', '1B']));
    expect(new Set(neighbors('12I'))).toEqual(new Set(['11I', '12H']));
    expect(new Set(neighbors('6E'))).toEqual(new Set(['5E', '7E', '6D', '6F']));
    // No diagonal: 5D is not a neighbor of 6E
    expect(neighbors('6E')).not.toContain('5D');
  });
});

describe('turn-order comparison (R1.5)', () => {
  it('compares row letter first, then column: 9A beats 1B', () => {
    expect(compareTilesForTurnOrder('9A', '1B')).toBeLessThan(0);
    expect(compareTilesForTurnOrder('1A', '9A')).toBeLessThan(0);
    expect(compareTilesForTurnOrder('12A', '1B')).toBeLessThan(0);
    expect(compareTilesForTurnOrder('3C', '3C')).toBe(0);
  });
});

describe('connectedLoose flood fill', () => {
  it('finds a connected loose group and stops at non-loose cells', () => {
    const board = {
      '1A': 'loose',
      '2A': 'loose',
      '3A': 'sierra',
      '4A': 'loose', // separated by sierra
      '1B': 'loose',
    } as const;
    const group = connectedLoose({ ...board }, '1A');
    expect(new Set(group)).toEqual(new Set(['1A', '2A', '1B']));
  });
});
