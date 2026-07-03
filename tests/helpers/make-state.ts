/**
 * Test fixture builder: construct a valid GameState with an arbitrary board,
 * hands, and holdings without playing through a game.
 */
import {
  allTiles,
  CORP_IDS,
  DEFAULT_CONFIG,
  type Cell,
  type CorpId,
  type GameState,
  type Phase,
  type RulesConfig,
  type TileId,
} from '@buyout/engine';

export interface TestPlayer {
  cash?: number;
  hand?: TileId[];
  shares?: Partial<Record<CorpId, number>>;
}

export interface MakeStateOptions {
  players?: TestPlayer[];
  board?: Record<TileId, Cell>;
  config?: Partial<RulesConfig>;
  /** Explicit pool; defaults to all tiles not on the board or in hands, sorted. */
  pool?: TileId[];
  current?: number;
  phase?: Phase;
  rng?: number;
}

export function makeState(opts: MakeStateOptions = {}): GameState {
  const config: RulesConfig = { ...DEFAULT_CONFIG, ...opts.config };
  const playersIn = opts.players ?? [{}, {}, {}];
  const board = opts.board ?? {};

  const players = playersIn.map((p, i) => {
    const shares = {} as Record<CorpId, number>;
    for (const id of CORP_IDS) shares[id] = p.shares?.[id] ?? 0;
    return {
      id: `p${i}`,
      name: `Player ${i + 1}`,
      isBot: false,
      cash: p.cash ?? config.startingCash,
      shares,
      hand: p.hand ? [...p.hand] : [],
    };
  });

  const bank = {} as Record<CorpId, number>;
  for (const id of CORP_IDS) {
    const held = players.reduce((sum, p) => sum + p.shares[id], 0);
    bank[id] = config.sharesPerCorp - held;
    if (bank[id] < 0) throw new Error(`Test setup over-allocates ${id} shares`);
  }

  const used = new Set<TileId>([...Object.keys(board), ...players.flatMap((p) => p.hand)]);
  const pool = opts.pool ?? allTiles().filter((t) => !used.has(t));

  return {
    config,
    players,
    current: opts.current ?? 0,
    turn: 1,
    board,
    pool,
    bank,
    phase: opts.phase ?? { type: 'placeTile' },
    merger: null,
    removedTiles: [],
    endDeclared: false,
    results: null,
    events: [],
    rng: opts.rng ?? 1,
  };
}

/** Paint a horizontal run of tiles as one corporation (row letter, e.g. 'A'). */
export function row(corp: Cell, rowLetter: string, fromCol: number, toCol: number): Record<TileId, Cell> {
  const cells: Record<TileId, Cell> = {};
  for (let c = fromCol; c <= toCol; c++) cells[`${c}${rowLetter}`] = corp;
  return cells;
}
