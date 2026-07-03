/**
 * Tile placement classification and legality. R3, R4.4, R7.
 */
import { adjacentCorps, corpSize, isSafe, touchesLoose } from './board.ts';
import { CORP_IDS } from './corporations.ts';
import { activeCorps } from './board.ts';
import type { CorpId, GameState, TileId } from './types.ts';

export type Placement =
  | { kind: 'lone' } // R3.1
  | { kind: 'found' } // R3.2 — engine then asks chooseCorporation
  | { kind: 'grow'; corp: CorpId } // R3.3
  | { kind: 'merger'; corps: CorpId[] } // R3.4
  | { kind: 'dead' } // R7.1 — would merge 2+ safe corporations, permanently unplayable
  | { kind: 'eighth' }; // R4.4 — would found an 8th corporation, temporarily unplayable

/** Classify what placing `tile` would do right now. */
export function classifyPlacement(state: GameState, tile: TileId): Placement {
  if (state.board[tile] !== undefined) {
    throw new Error(`Tile ${tile} is already on the board`);
  }
  const corps = adjacentCorps(state.board, tile);
  if (corps.length >= 2) {
    const safeCount = corps.filter((c) => isSafe(state, c)).length;
    if (safeCount >= 2) return { kind: 'dead' };
    return { kind: 'merger', corps };
  }
  if (corps.length === 1) {
    return { kind: 'grow', corp: corps[0]! };
  }
  if (touchesLoose(state.board, tile)) {
    const inactive = CORP_IDS.filter((c) => !activeCorps(state).includes(c));
    if (inactive.length === 0) return { kind: 'eighth' };
    return { kind: 'found' };
  }
  return { kind: 'lone' };
}

export function isPlayable(state: GameState, tile: TileId): boolean {
  const kind = classifyPlacement(state, tile).kind;
  return kind !== 'dead' && kind !== 'eighth';
}

/** Permanently unplayable tiles in a player's hand (exchangeable, R7.2). */
export function deadTilesInHand(state: GameState, playerIdx: number): TileId[] {
  const player = state.players[playerIdx]!;
  return player.hand.filter((t) => classifyPlacement(state, t).kind === 'dead');
}

/** Playable tiles in a player's hand. */
export function playableTiles(state: GameState, playerIdx: number): TileId[] {
  const player = state.players[playerIdx]!;
  return player.hand.filter((t) => isPlayable(state, t));
}

/** Inactive corporations available to found. R4.1 */
export function foundableCorps(state: GameState): CorpId[] {
  const active = new Set(activeCorps(state));
  return CORP_IDS.filter((c) => !active.has(c));
}

/**
 * Merger survivor determination (R5.2): strictly largest survives; ties are
 * decided by the merger-maker. Returns either the survivor or the tied set.
 */
export function survivorCandidates(
  state: GameState,
  corps: CorpId[],
): { survivor: CorpId } | { tied: CorpId[] } {
  let best = -1;
  for (const c of corps) best = Math.max(best, corpSize(state.board, c));
  const top = corps.filter((c) => corpSize(state.board, c) === best);
  if (top.length === 1) return { survivor: top[0]! };
  return { tied: top };
}
