/**
 * Core types for the Buyout! rules engine.
 * Rule IDs (R-numbers) reference docs/research/rules-reference.md.
 * All state is JSON-serializable (ADR-0001).
 */

/** Board tile id: `${column}${row}`, column 1-12, row A-I (e.g. "1A", "12I"). R1.1 */
export type TileId = string;

/** The seven corporations. R1.2 */
export type CorpId =
  | 'sierra'
  | 'nomad'
  | 'meridian'
  | 'cascade'
  | 'atlas'
  | 'regent'
  | 'zenith';

/** Price tier: 1 = budget, 2 = standard, 3 = premium. R1.2 */
export type Tier = 1 | 2 | 3;

/** Rule variant configuration. R13 */
export interface RulesConfig {
  /** 'classic' = top-2 bonuses (R9.1-R9.5); 'tycoon' = top-3 (R9.6-R9.8) */
  bonusMode: 'classic' | 'tycoon';
  /** Founder compensation when bank has no shares: cash at current price (R4.3) */
  founderCashWhenNoStock: boolean;
  /** Dead-tile handling: R7.2 (default) or R7.3 */
  deadTileRule: 'exchangeAtDraw' | 'fullHandRedeal';
  /** 2-player phantom investor variant (R12). Classic mode only. */
  phantomInvestor: boolean;
  /** Corporation size at which it becomes safe. R6.1 (11) */
  safeSize: number;
  /** Corporation size that enables end declaration. R10.1 (41) */
  endChainSize: number;
  /** Bank shares per corporation. R1.2 (25) */
  sharesPerCorp: number;
  /** Hand size. R1.6 (6) */
  handSize: number;
  /** Max shares purchasable per turn. R2.2 (3) */
  maxBuysPerTurn: number;
  /** Starting cash. R1.4 (6000) */
  startingCash: number;
}

export interface PlayerSetup {
  id: string;
  name: string;
  /** Marker for UI/orchestration; the engine treats humans and bots identically. */
  isBot?: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  cash: number;
  shares: Record<CorpId, number>;
  /** Hidden from other players (see playerView). */
  hand: TileId[];
}

/** A board cell holds a corporation's tile or a loose (unincorporated) tile. Absent = empty. */
export type Cell = CorpId | 'loose';

/** Exactly one (actor, action-type) pair is legal at any moment. ADR-0001. */
export type Phase =
  | { type: 'placeTile' }
  | { type: 'chooseCorporation'; tile: TileId }
  | { type: 'chooseSurvivor'; options: CorpId[] }
  | { type: 'chooseDefunctNext'; options: CorpId[] }
  | { type: 'disposeShares'; playerIdx: number; corp: CorpId }
  | { type: 'buyAndEnd' }
  | { type: 'gameOver' };

/** In-flight merger bookkeeping (R5). */
export interface MergerContext {
  /** The placed tile that triggered the merger (counts for neither side, R5.1). */
  tile: TileId;
  /** All corporations connected by the tile. */
  involved: CorpId[];
  /** Sizes captured before the merger for all payouts/prices. R5.1 */
  preSizes: Partial<Record<CorpId, number>>;
  survivor: CorpId | null;
  /** Defunct corporations not yet resolved, kept in resolution order as decided. R5.3 */
  defunctRemaining: CorpId[];
  /** Active disposal round for one defunct corporation. R5.5 */
  disposal: {
    corp: CorpId;
    /** Player indexes holding shares, clockwise from the merger-maker. */
    order: number[];
    cursor: number;
  } | null;
}

export type Action =
  | { type: 'placeTile'; tile: TileId }
  | { type: 'skipPlace' } // only when nothing in hand is playable (R7.5)
  | { type: 'redealHand' } // fullHandRedeal variant only (R7.3)
  | { type: 'chooseCorporation'; corp: CorpId }
  | { type: 'chooseSurvivor'; corp: CorpId }
  | { type: 'chooseDefunctNext'; corp: CorpId }
  | {
      type: 'disposeShares';
      /** Shares sold at pre-merger price. Remainder after sell+trade is kept. */
      sell: number;
      /** Shares traded 2-for-1 into the survivor (must be even). */
      trade: number;
    }
  | {
      type: 'buyAndEnd';
      purchases: Partial<Record<CorpId, number>>;
      /** Optional end declaration (R10.1); legal only when an end condition holds. */
      declareEnd?: boolean;
      /** Exchange all permanently-dead tiles before drawing (R7.2). */
      exchangeDead?: boolean;
    };

export type BonusRank = 'primary' | 'secondary' | 'tertiary' | 'sole' | 'tied';

export interface BonusPayment {
  /** Player index, or 'phantom' for the 2-player stock-market investor (R12). */
  to: number | 'phantom';
  amount: number;
  rank: BonusRank;
}

export type GameEvent = { seq: number } & (
  | { t: 'gameStarted'; players: string[]; seed: number; startTiles: { player: number; tile: TileId }[]; first: number }
  | { t: 'turnStarted'; player: number; turn: number }
  | { t: 'tilePlaced'; player: number; tile: TileId }
  | { t: 'placeSkipped'; player: number }
  | { t: 'handRedealt'; player: number; discarded: TileId[] }
  | { t: 'corpFounded'; corp: CorpId; player: number; tiles: TileId[]; founderShare: boolean; founderCash: number }
  | { t: 'corpGrew'; corp: CorpId; tiles: TileId[] }
  | { t: 'mergerStarted'; tile: TileId; corps: CorpId[]; sizes: Partial<Record<CorpId, number>>; mergerMaker: number }
  | { t: 'survivorChosen'; corp: CorpId; by: number | null }
  | { t: 'phantomDrew'; corp: CorpId; tile: TileId; shares: number }
  | { t: 'bonusesPaid'; corp: CorpId; size: number; price: number; payments: BonusPayment[] }
  | { t: 'sharesDisposed'; player: number; corp: CorpId; sold: number; traded: number; kept: number; proceeds: number; survivorSharesGained: number }
  | { t: 'mergerCompleted'; survivor: CorpId; absorbed: CorpId[]; newSize: number }
  | { t: 'sharesBought'; player: number; purchases: Partial<Record<CorpId, number>>; cost: number }
  | { t: 'deadTilesExchanged'; player: number; tiles: TileId[] }
  | { t: 'tilesDrawn'; player: number; count: number }
  | { t: 'endDeclared'; player: number }
  | { t: 'finalBonuses'; corp: CorpId; size: number; price: number; payments: BonusPayment[] }
  | { t: 'finalSale'; player: number; proceeds: number }
  | { t: 'gameEnded'; results: GameResult[] }
);

export interface GameResult {
  playerIdx: number;
  playerId: string;
  name: string;
  money: number;
  /** 1-based; ties share a rank (R10.4 shared victory). */
  rank: number;
}

export interface GameState {
  config: RulesConfig;
  players: PlayerState[];
  /** Index of the player whose turn it is. */
  current: number;
  turn: number;
  board: Record<TileId, Cell>;
  /** Face-down tile pool; draws pop from the end. Hidden from players. */
  pool: TileId[];
  /** Bank shares remaining per corporation. */
  bank: Record<CorpId, number>;
  phase: Phase;
  merger: MergerContext | null;
  /** Tiles permanently removed from the game (dead-tile exchanges). R7.2 */
  removedTiles: TileId[];
  endDeclared: boolean;
  results: GameResult[] | null;
  events: GameEvent[];
  /** Mulberry32 PRNG state. Never use Math.random(). ADR-0001 */
  rng: number;
}

/** Thrown by applyAction on illegal actions; ruleId cites rules-reference.md. */
export class RulesError extends Error {
  constructor(
    message: string,
    public readonly ruleId: string,
  ) {
    super(`${message} [${ruleId}]`);
    this.name = 'RulesError';
  }
}
