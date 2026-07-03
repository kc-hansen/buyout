/**
 * Game creation: pool shuffle, turn-order tiles, starting hands. R1.
 */
import { allTiles, compareTilesForTurnOrder } from './board.ts';
import { CORP_IDS } from './corporations.ts';
import { shuffle } from './rng.ts';
import type { CorpId, GameEvent, GameState, PlayerSetup, RulesConfig } from './types.ts';
import { RulesError } from './types.ts';

export const DEFAULT_CONFIG: RulesConfig = {
  bonusMode: 'classic',
  founderCashWhenNoStock: false,
  deadTileRule: 'exchangeAtDraw',
  phantomInvestor: true, // only takes effect in 2-player games (R12)
  safeSize: 11,
  endChainSize: 41,
  sharesPerCorp: 25,
  handSize: 6,
  maxBuysPerTurn: 3,
  startingCash: 6000,
};

export function createGame(
  playersSetup: PlayerSetup[],
  seed: number,
  configOverrides: Partial<RulesConfig> = {},
): GameState {
  const config: RulesConfig = { ...DEFAULT_CONFIG, ...configOverrides };
  if (playersSetup.length < 2 || playersSetup.length > 6) {
    throw new RulesError('Buyout! supports 2-6 players', 'R1.3');
  }
  if (config.phantomInvestor && config.bonusMode === 'tycoon' && playersSetup.length === 2) {
    throw new RulesError('The 2-player phantom investor variant requires classic bonuses', 'R12');
  }

  const shuffled = shuffle(allTiles(), seed >>> 0);
  const pool = shuffled.items;
  let rng = shuffled.state;

  // R1.5: each player draws one tile, placed on the board as a loose tile;
  // the tile closest to 1A (row first, then column) decides who starts.
  const startTiles = playersSetup.map((_, i) => ({ player: i, tile: pool.pop()! }));
  const board: GameState['board'] = {};
  for (const { tile } of startTiles) board[tile] = 'loose';
  const first = startTiles.reduce((best, cur) =>
    compareTilesForTurnOrder(cur.tile, best.tile) < 0 ? cur : best,
  ).player;

  const bank = {} as Record<CorpId, number>;
  for (const id of CORP_IDS) bank[id] = config.sharesPerCorp;

  const players = playersSetup.map((p) => {
    const shares = {} as Record<CorpId, number>;
    for (const id of CORP_IDS) shares[id] = 0;
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot ?? false,
      cash: config.startingCash,
      shares,
      hand: [] as string[],
    };
  });

  // R1.6: starting hands, dealt after turn-order tiles.
  for (const player of players) {
    for (let i = 0; i < config.handSize; i++) {
      const tile = pool.pop();
      if (tile) player.hand.push(tile);
    }
  }

  const events: GameEvent[] = [
    { seq: 0, t: 'gameStarted', players: players.map((p) => p.name), seed, startTiles, first },
    { seq: 1, t: 'turnStarted', player: first, turn: 1 },
  ];

  return {
    config,
    players,
    current: first,
    turn: 1,
    board,
    pool,
    bank,
    phase: { type: 'placeTile' },
    merger: null,
    removedTiles: [],
    endDeclared: false,
    results: null,
    events,
    rng,
  };
}
