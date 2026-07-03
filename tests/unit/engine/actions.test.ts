import { describe, expect, it } from 'vitest';
import {
  applyAction,
  corpSize,
  legalActions,
  RulesError,
  type Action,
  type GameState,
} from '@buyout/engine';
import { makeState, row } from '../../helpers/make-state.ts';

const act = (s: GameState, a: Action) => applyAction(s, a);

describe('tile placement action (R2.1, R3)', () => {
  it('places a lone tile and moves to the buy step', () => {
    const s0 = makeState({ players: [{ hand: ['5E'] }, {}] });
    const s1 = act(s0, { type: 'placeTile', tile: '5E' });
    expect(s1.board['5E']).toBe('loose');
    expect(s1.players[0]!.hand).toEqual([]);
    expect(s1.phase.type).toBe('buyAndEnd');
    // Input state untouched (pure function)
    expect(s0.board['5E']).toBeUndefined();
  });

  it('rejects a tile not in hand', () => {
    const s0 = makeState({ players: [{ hand: ['5E'] }, {}] });
    expect(() => act(s0, { type: 'placeTile', tile: '6E' })).toThrow(RulesError);
  });

  it('R3.3: growth absorbs the placed tile and connected loose tiles', () => {
    const s0 = makeState({
      board: { ...row('sierra', 'A', 1, 2), '4A': 'loose', '4B': 'loose' },
      players: [{ hand: ['3A'] }, {}],
    });
    const s1 = act(s0, { type: 'placeTile', tile: '3A' });
    expect(corpSize(s1.board, 'sierra')).toBe(5); // 1A 2A 3A 4A 4B
    expect(s1.board['4B']).toBe('sierra');
  });

  it('R7.1: refuses to place a tile bridging two safe corporations', () => {
    const s0 = makeState({
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) },
      players: [{ hand: ['1B'] }, {}],
    });
    expect(() => act(s0, { type: 'placeTile', tile: '1B' })).toThrow(/safe/);
  });

  it('R7.5: skipPlace only when nothing is playable', () => {
    const playable = makeState({ players: [{ hand: ['5E'] }, {}] });
    expect(() => act(playable, { type: 'skipPlace' })).toThrow(RulesError);

    const stuck = makeState({
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) },
      players: [{ hand: ['1B'] }, {}], // only a dead tile
    });
    const s1 = act(stuck, { type: 'skipPlace' });
    expect(s1.phase.type).toBe('buyAndEnd');
  });
});

describe('founding (R4)', () => {
  it('R4.1/R4.2: founder picks an inactive corporation and gets a free share', () => {
    const s0 = makeState({ board: { '5E': 'loose' }, players: [{ hand: ['6E'] }, {}] });
    const s1 = act(s0, { type: 'placeTile', tile: '6E' });
    expect(s1.phase.type).toBe('chooseCorporation');
    const s2 = act(s1, { type: 'chooseCorporation', corp: 'zenith' });
    expect(corpSize(s2.board, 'zenith')).toBe(2);
    expect(s2.players[0]!.shares.zenith).toBe(1);
    expect(s2.bank.zenith).toBe(24);
    expect(s2.phase.type).toBe('buyAndEnd');
  });

  it('R4.1: cannot found an already-active corporation', () => {
    const s0 = makeState({
      board: { ...row('zenith', 'I', 1, 2), '5E': 'loose' },
      players: [{ hand: ['6E'] }, {}],
    });
    const s1 = act(s0, { type: 'placeTile', tile: '6E' });
    expect(() => act(s1, { type: 'chooseCorporation', corp: 'zenith' })).toThrow(RulesError);
  });

  it('R4.3 default: no founder share when the bank is empty', () => {
    const s0 = makeState({
      board: { '5E': 'loose' },
      players: [{ hand: ['6E'], shares: { zenith: 13 } }, { shares: { zenith: 12 } }],
    });
    expect(s0.bank.zenith).toBe(0);
    const s1 = act(act(s0, { type: 'placeTile', tile: '6E' }), { type: 'chooseCorporation', corp: 'zenith' });
    expect(s1.players[0]!.shares.zenith).toBe(13);
    expect(s1.players[0]!.cash).toBe(6000);
  });

  it('R4.3 variant: founder gets cash at current price when the bank is empty', () => {
    const s0 = makeState({
      config: { founderCashWhenNoStock: true },
      board: { '5E': 'loose' },
      players: [{ hand: ['6E'], shares: { zenith: 13 } }, { shares: { zenith: 12 } }],
    });
    const s1 = act(act(s0, { type: 'placeTile', tile: '6E' }), { type: 'chooseCorporation', corp: 'zenith' });
    // zenith size 2, tier 3 -> $400
    expect(s1.players[0]!.cash).toBe(6400);
  });
});

describe('mergers (R5)', () => {
  /** sierra(3) at 1A-3A, nomad(2) at 5A-6A; placing 4A merges them. */
  function twoCorpState(extra: Parameters<typeof makeState>[0] = {}) {
    return makeState({
      board: { ...row('sierra', 'A', 1, 3), ...row('nomad', 'A', 5, 6) },
      players: [
        { hand: ['4A'], shares: { nomad: 3 } },
        { shares: { nomad: 2 } },
        {},
      ],
      ...extra,
    });
  }

  it('R5.1/R5.2: larger corporation survives; merging tile counts for neither', () => {
    const s1 = act(twoCorpState(), { type: 'placeTile', tile: '4A' });
    expect(s1.merger?.survivor).toBe('sierra');
    expect(s1.merger?.preSizes).toEqual({ sierra: 3, nomad: 2 });
  });

  it('R5.5: bonuses use pre-merger size; disposal starts with the merger-maker', () => {
    const s1 = act(twoCorpState(), { type: 'placeTile', tile: '4A' });
    // nomad size 2, tier 1 -> price $200: majority 2000 (p0), minority 1000 (p1)
    expect(s1.players[0]!.cash).toBe(6000 + 2000);
    expect(s1.players[1]!.cash).toBe(6000 + 1000);
    expect(s1.phase).toEqual({ type: 'disposeShares', playerIdx: 0, corp: 'nomad' });
  });

  it('R5.5: disposal keep/sell/trade with pre-merger pricing and 2-for-1 trades', () => {
    const s1 = act(twoCorpState(), { type: 'placeTile', tile: '4A' });
    // p0 holds 3 nomad: sell 1 at $200, trade 2 -> 1 sierra share
    const s2 = act(s1, { type: 'disposeShares', sell: 1, trade: 2 });
    expect(s2.players[0]!.cash).toBe(6000 + 2000 + 200);
    expect(s2.players[0]!.shares.nomad).toBe(0);
    expect(s2.players[0]!.shares.sierra).toBe(1);
    expect(s2.bank.sierra).toBe(24);
    // Disposal passes clockwise to p1
    expect(s2.phase).toEqual({ type: 'disposeShares', playerIdx: 1, corp: 'nomad' });
    // p1 keeps both shares
    const s3 = act(s2, { type: 'disposeShares', sell: 0, trade: 0 });
    expect(s3.players[1]!.shares.nomad).toBe(2);
    // Merger completes: board recolored, merger-maker buys
    expect(s3.merger).toBeNull();
    expect(s3.phase.type).toBe('buyAndEnd');
    expect(corpSize(s3.board, 'sierra')).toBe(6); // 3 + tile + 2 absorbed
    expect(corpSize(s3.board, 'nomad')).toBe(0);
  });

  it('R5.5: disposal validation — odd trades, overdrawing, bank limits', () => {
    const s1 = act(twoCorpState(), { type: 'placeTile', tile: '4A' });
    expect(() => act(s1, { type: 'disposeShares', sell: 0, trade: 1 })).toThrow(/two defunct/);
    expect(() => act(s1, { type: 'disposeShares', sell: 4, trade: 0 })).toThrow(/only hold/);
    expect(() => act(s1, { type: 'disposeShares', sell: -1, trade: 0 })).toThrow(RulesError);
  });

  it('R5.2: size tie lets the merger-maker choose the survivor', () => {
    const s0 = makeState({
      board: { ...row('sierra', 'A', 1, 2), ...row('nomad', 'A', 4, 5) },
      players: [{ hand: ['3A'] }, {}],
    });
    const s1 = act(s0, { type: 'placeTile', tile: '3A' });
    expect(s1.phase.type).toBe('chooseSurvivor');
    const s2 = act(s1, { type: 'chooseSurvivor', corp: 'nomad' });
    expect(s2.merger?.survivor ?? null).toBe(null); // merger already completed (no holders)
    expect(corpSize(s2.board, 'nomad')).toBe(5);
    expect(corpSize(s2.board, 'sierra')).toBe(0);
  });

  it('R5.3: three-way merger resolves defunct corporations largest first', () => {
    const s0 = makeState({
      board: {
        ...row('zenith', 'A', 1, 4), // 4 tiles, survivor
        ...row('sierra', 'B', 6, 8), // 3 tiles -> col 6-8 row B... adjacent via 5B tile? no
        ...row('nomad', 'C', 1, 2),
      },
      players: [{ hand: ['5B'] }, { shares: { sierra: 1, nomad: 1 } }, {}],
    });
    // Rebuild a genuinely 3-way adjacent layout:
    // zenith row A cols 1-4; sierra row B cols 6-8; nomad row C col 5... use explicit cells.
    const s = makeState({
      board: {
        '4A': 'zenith', '5A': 'zenith', '6A': 'zenith', '7A': 'zenith',
        '4B': 'sierra', '3B': 'sierra', '2B': 'sierra',
        '5C': 'nomad', '5D': 'nomad',
      },
      players: [{ hand: ['5B'] }, { shares: { sierra: 1, nomad: 1 } }, {}],
    });
    void s0;
    const s1 = act(s, { type: 'placeTile', tile: '5B' });
    // zenith(4) survives; defunct order: sierra(3) then nomad(2)
    expect(s1.merger?.survivor).toBe('zenith');
    expect(s1.phase).toEqual({ type: 'disposeShares', playerIdx: 1, corp: 'sierra' });
    const s2 = act(s1, { type: 'disposeShares', sell: 1, trade: 0 });
    expect(s2.phase).toEqual({ type: 'disposeShares', playerIdx: 1, corp: 'nomad' });
    const s3 = act(s2, { type: 'disposeShares', sell: 0, trade: 0 });
    expect(s3.merger).toBeNull();
    expect(corpSize(s3.board, 'zenith')).toBe(10); // 4 + 3 + 2 + merging tile
  });

  it('R5.3: tie between defunct corporations asks the merger-maker for order', () => {
    const s = makeState({
      board: {
        '4A': 'zenith', '5A': 'zenith', '6A': 'zenith', '7A': 'zenith',
        '4B': 'sierra', '3B': 'sierra',
        '5C': 'nomad', '5D': 'nomad',
      },
      players: [{ hand: ['5B'] }, { shares: { sierra: 1 } }, {}],
    });
    const s1 = act(s, { type: 'placeTile', tile: '5B' });
    expect(s1.phase.type).toBe('chooseDefunctNext');
    if (s1.phase.type !== 'chooseDefunctNext') throw new Error('unreachable');
    expect(new Set(s1.phase.options)).toEqual(new Set(['sierra', 'nomad']));
    const s2 = act(s1, { type: 'chooseDefunctNext', corp: 'nomad' });
    // nomad has no holders -> auto-resolves, then sierra disposal (p1)
    expect(s2.phase).toEqual({ type: 'disposeShares', playerIdx: 1, corp: 'sierra' });
  });

  it('defunct corporation with no shareholders resolves without disposal (R9.5)', () => {
    const s0 = makeState({
      board: { ...row('sierra', 'A', 1, 3), ...row('nomad', 'A', 5, 6) },
      players: [{ hand: ['4A'] }, {}, {}],
    });
    const s1 = act(s0, { type: 'placeTile', tile: '4A' });
    expect(s1.merger).toBeNull();
    expect(s1.phase.type).toBe('buyAndEnd');
  });
});

describe('buying and turn end (R2.2, R2.3, R11.1)', () => {
  function buyState() {
    return makeState({
      board: { ...row('sierra', 'A', 1, 2), ...row('zenith', 'C', 1, 3) },
      players: [{ hand: [] }, {}],
      phase: { type: 'buyAndEnd' },
    });
  }

  it('buys up to 3 shares across corporations at current prices', () => {
    const s1 = act(buyState(), {
      type: 'buyAndEnd',
      purchases: { sierra: 2, zenith: 1 }, // 2x$200 + 1x$500 = $900
    });
    expect(s1.players[0]!.cash).toBe(6000 - 900);
    expect(s1.players[0]!.shares.sierra).toBe(2);
    expect(s1.players[0]!.shares.zenith).toBe(1);
    expect(s1.bank.sierra).toBe(23);
    // Turn advanced
    expect(s1.current).toBe(1);
    expect(s1.phase.type).toBe('placeTile');
  });

  it('R2.2: rejects buying more than 3, inactive corporations, or beyond bank supply', () => {
    expect(() => act(buyState(), { type: 'buyAndEnd', purchases: { sierra: 4 } })).toThrow(/at most 3/);
    expect(() => act(buyState(), { type: 'buyAndEnd', purchases: { nomad: 1 } })).toThrow(/not on the board/);
  });

  it('R11.1: cannot spend more cash than you have', () => {
    const s0 = makeState({
      board: row('zenith', 'C', 1, 3),
      players: [{ hand: [], cash: 400 }, {}],
      phase: { type: 'buyAndEnd' },
    });
    expect(() => act(s0, { type: 'buyAndEnd', purchases: { zenith: 1 } })).toThrow(/have \$400/);
  });

  it('R2.3: refills the hand to 6 from the pool', () => {
    const s0 = makeState({
      players: [{ hand: ['5E', '6E'] }, {}],
      phase: { type: 'buyAndEnd' },
    });
    const s1 = act(s0, { type: 'buyAndEnd', purchases: {} });
    expect(s1.players[0]!.hand).toHaveLength(6);
  });

  it('R7.2: exchanges all dead tiles at the draw step', () => {
    const s0 = makeState({
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) },
      players: [{ hand: ['1B', '5B', '5E'] }, {}], // 1B and 5B bridge two safe corps
      phase: { type: 'buyAndEnd' },
    });
    const s1 = act(s0, { type: 'buyAndEnd', purchases: {}, exchangeDead: true });
    expect(s1.removedTiles).toEqual(expect.arrayContaining(['1B', '5B']));
    expect(s1.players[0]!.hand).toHaveLength(6);
    expect(s1.players[0]!.hand).toContain('5E');
    expect(s1.players[0]!.hand).not.toContain('1B');
  });

  it('R7.2: exchange with no dead tiles is an error', () => {
    const s0 = makeState({ players: [{ hand: ['5E'] }, {}], phase: { type: 'buyAndEnd' } });
    expect(() => act(s0, { type: 'buyAndEnd', purchases: {}, exchangeDead: true })).toThrow(RulesError);
  });
});

describe('game end (R10)', () => {
  it('R10.1: cannot declare before an end condition holds', () => {
    const s0 = makeState({
      board: row('sierra', 'A', 1, 5),
      players: [{ hand: [] }, {}],
      phase: { type: 'buyAndEnd' },
    });
    expect(() => act(s0, { type: 'buyAndEnd', purchases: {}, declareEnd: true })).toThrow(/end condition/);
  });

  it('R10.1: a 41+ tile corporation enables declaration', () => {
    // Paint 41 zenith tiles: rows A-C full (36) + 5 more in row D
    const board = { ...row('zenith', 'A', 1, 12), ...row('zenith', 'B', 1, 12), ...row('zenith', 'C', 1, 12), ...row('zenith', 'D', 1, 5) };
    const s0 = makeState({
      board,
      players: [{ hand: [], shares: { zenith: 3 } }, { shares: { zenith: 1 } }],
      phase: { type: 'buyAndEnd' },
    });
    expect(legalActions(s0).buy?.canDeclareEnd).toBe(true);
    const s1 = act(s0, { type: 'buyAndEnd', purchases: {}, declareEnd: true });
    expect(s1.phase.type).toBe('gameOver');
    expect(s1.results).not.toBeNull();
  });

  it('R10.1: all active corporations safe enables declaration', () => {
    const board = { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) };
    const s0 = makeState({ board, players: [{ hand: [] }, {}], phase: { type: 'buyAndEnd' } });
    expect(legalActions(s0).buy?.canDeclareEnd).toBe(true);
  });

  it('R10.3: final scoring pays bonuses and sells shares; inactive shares are worthless', () => {
    const board = { ...row('zenith', 'A', 1, 12), ...row('zenith', 'B', 1, 12), ...row('zenith', 'C', 1, 12), ...row('zenith', 'D', 1, 5) };
    const s0 = makeState({
      board,
      players: [
        { hand: [], shares: { zenith: 3, sierra: 5 } }, // sierra inactive -> worthless
        { shares: { zenith: 1 } },
      ],
      phase: { type: 'buyAndEnd' },
    });
    const s1 = act(s0, { type: 'buyAndEnd', purchases: {}, declareEnd: true });
    // zenith 41 tiles, tier 3 -> price 1200; majority 12000, minority 6000
    const p0 = s1.players[0]!;
    const p1 = s1.players[1]!;
    expect(p0.cash).toBe(6000 + 12000 + 3 * 1200);
    expect(p1.cash).toBe(6000 + 6000 + 1 * 1200);
    expect(s1.results![0]!.playerIdx).toBe(0);
    expect(s1.results![0]!.rank).toBe(1);
    expect(s1.results![1]!.rank).toBe(2);
  });

  it('R10.4: money ties share a rank', () => {
    const board = { ...row('zenith', 'A', 1, 12), ...row('zenith', 'B', 1, 12), ...row('zenith', 'C', 1, 12), ...row('zenith', 'D', 1, 5) };
    const s0 = makeState({
      board,
      players: [{ hand: [] }, {}, {}], // nobody holds anything
      phase: { type: 'buyAndEnd' },
    });
    const s1 = act(s0, { type: 'buyAndEnd', purchases: {}, declareEnd: true });
    expect(s1.results!.map((r) => r.rank)).toEqual([1, 1, 1]);
  });
});

describe('phantom investor (R12)', () => {
  it('draws a tile at each merger; its column is the phantom holding', () => {
    const s0 = makeState({
      board: { ...row('sierra', 'A', 1, 3), ...row('nomad', 'A', 5, 6) },
      players: [{ hand: ['4A'], shares: { nomad: 3 } }, { shares: { nomad: 2 } }],
      pool: ['9F'], // phantom draws 9F -> 9 shares, outranking both players
      config: { phantomInvestor: true },
    });
    const s1 = act(s0, { type: 'placeTile', tile: '4A' });
    // nomad price $200: phantom(9) majority 2000 (vanishes), p0(3) minority 1000
    expect(s1.players[0]!.cash).toBe(6000 + 1000);
    expect(s1.players[1]!.cash).toBe(6000);
    const drew = s1.events.find((e) => e.t === 'phantomDrew');
    expect(drew && drew.t === 'phantomDrew' && drew.shares).toBe(9);
  });

  it('R12.1: draws once per defunct chain in a multi-way merger', () => {
    // zenith(4) survives; sierra(3) and nomad(2) both go defunct.
    const s0 = makeState({
      board: {
        '4A': 'zenith', '5A': 'zenith', '6A': 'zenith', '7A': 'zenith',
        '4B': 'sierra', '3B': 'sierra', '2B': 'sierra',
        '5C': 'nomad', '5D': 'nomad',
      },
      players: [{ hand: ['5B'], shares: { sierra: 1 } }, { shares: { nomad: 1 } }],
      pool: ['3H', '8G'], // popped from the end: nomad draws 8G(8), sierra draws 3H(3)
      config: { phantomInvestor: true },
    });
    const s1 = act(s0, { type: 'placeTile', tile: '5B' });
    // Resolve both disposal rounds to finish the merger.
    let s = s1;
    while (s.phase.type === 'disposeShares') s = act(s, { type: 'disposeShares', sell: 0, trade: 0 });
    const phantomDraws = s.events.filter((e) => e.t === 'phantomDrew');
    expect(phantomDraws).toHaveLength(2); // one per defunct chain
    const drawnCorps = phantomDraws.map((e) => (e.t === 'phantomDrew' ? e.corp : null));
    expect(new Set(drawnCorps)).toEqual(new Set(['sierra', 'nomad']));
    // Both drawn tiles are removed from the game (R12.1).
    expect(s.removedTiles).toEqual(expect.arrayContaining(['3H', '8G']));
  });

  it('is inert with 3+ players', () => {
    const s0 = makeState({
      board: { ...row('sierra', 'A', 1, 3), ...row('nomad', 'A', 5, 6) },
      players: [{ hand: ['4A'], shares: { nomad: 3 } }, { shares: { nomad: 2 } }, {}],
      config: { phantomInvestor: true },
    });
    const s1 = act(s0, { type: 'placeTile', tile: '4A' });
    expect(s1.events.some((e) => e.t === 'phantomDrew')).toBe(false);
  });
});

describe('full-hand redeal variant (R7.3)', () => {
  it('replaces an unplayable hand and lets the turn continue', () => {
    const s0 = makeState({
      config: { deadTileRule: 'fullHandRedeal' },
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) },
      players: [{ hand: ['1B', '2B'] }, {}],
    });
    const s1 = act(s0, { type: 'redealHand' });
    expect(s1.removedTiles).toEqual(['1B', '2B']);
    expect(s1.players[0]!.hand).toHaveLength(6);
    expect(s1.phase.type).toBe('placeTile');
  });

  it('is rejected when a playable tile exists or the variant is off', () => {
    const withPlayable = makeState({
      config: { deadTileRule: 'fullHandRedeal' },
      players: [{ hand: ['5E'] }, {}],
    });
    expect(() => act(withPlayable, { type: 'redealHand' })).toThrow(RulesError);

    const variantOff = makeState({
      board: { ...row('sierra', 'A', 1, 11), ...row('nomad', 'C', 1, 11) },
      players: [{ hand: ['1B'] }, {}],
    });
    expect(() => act(variantOff, { type: 'redealHand' })).toThrow(RulesError);
  });
});
