/**
 * Board geometry: 9 rows (A-I) x 12 columns (1-12) = 108 tiles. R1.1
 * Adjacency is orthogonal only (R3).
 */
import type { Cell, CorpId, GameState, TileId } from './types.ts';

export const ROWS = 'ABCDEFGHI' as const;
export const NUM_COLS = 12;
export const NUM_ROWS = ROWS.length; // 9
export const TILE_COUNT = NUM_COLS * NUM_ROWS; // 108

export function tileId(col: number, row: number): TileId {
  return `${col}${ROWS[row]}`;
}

export function parseTile(tile: TileId): { col: number; row: number } {
  const match = /^(\d{1,2})([A-I])$/.exec(tile);
  if (!match) throw new Error(`Bad tile id: ${tile}`);
  const col = Number(match[1]);
  const row = ROWS.indexOf(match[2]!);
  if (col < 1 || col > NUM_COLS) throw new Error(`Bad tile id: ${tile}`);
  return { col, row };
}

/** All 108 tile ids in row-major order. */
export function allTiles(): TileId[] {
  const tiles: TileId[] = [];
  for (let row = 0; row < NUM_ROWS; row++) {
    for (let col = 1; col <= NUM_COLS; col++) {
      tiles.push(tileId(col, row));
    }
  }
  return tiles;
}

/** Orthogonal neighbors on the board. R3 */
export function neighbors(tile: TileId): TileId[] {
  const { col, row } = parseTile(tile);
  const result: TileId[] = [];
  if (col > 1) result.push(tileId(col - 1, row));
  if (col < NUM_COLS) result.push(tileId(col + 1, row));
  if (row > 0) result.push(tileId(col, row - 1));
  if (row < NUM_ROWS - 1) result.push(tileId(col, row + 1));
  return result;
}

/**
 * Setup turn-order comparison (R1.5): closer to 1A wins; row letter compares
 * first, then column number ("9A" beats "1B").
 */
export function compareTilesForTurnOrder(a: TileId, b: TileId): number {
  const pa = parseTile(a);
  const pb = parseTile(b);
  if (pa.row !== pb.row) return pa.row - pb.row;
  return pa.col - pb.col;
}

/** Unique active corporations orthogonally adjacent to a tile. */
export function adjacentCorps(board: Record<TileId, Cell>, tile: TileId): CorpId[] {
  const corps = new Set<CorpId>();
  for (const n of neighbors(tile)) {
    const cell = board[n];
    if (cell && cell !== 'loose') corps.add(cell);
  }
  return [...corps];
}

/** Does the tile touch at least one loose (unincorporated) tile? */
export function touchesLoose(board: Record<TileId, Cell>, tile: TileId): boolean {
  return neighbors(tile).some((n) => board[n] === 'loose');
}

/**
 * Flood-fill the loose group connected to `start` (which must be loose or
 * about to become part of a group). Returns all connected loose tiles
 * including `start` if loose.
 */
export function connectedLoose(board: Record<TileId, Cell>, start: TileId): TileId[] {
  const seen = new Set<TileId>();
  const queue: TileId[] = [start];
  const result: TileId[] = [];
  while (queue.length > 0) {
    const t = queue.pop()!;
    if (seen.has(t)) continue;
    seen.add(t);
    if (board[t] !== 'loose') continue;
    result.push(t);
    for (const n of neighbors(t)) {
      if (!seen.has(n) && board[n] === 'loose') queue.push(n);
    }
  }
  return result;
}

/** Current size (tile count) of a corporation on the board. */
export function corpSize(board: Record<TileId, Cell>, corp: CorpId): number {
  let n = 0;
  for (const cell of Object.values(board)) {
    if (cell === corp) n++;
  }
  return n;
}

/** Corporations currently on the board. */
export function activeCorps(state: GameState): CorpId[] {
  const active = new Set<CorpId>();
  for (const cell of Object.values(state.board)) {
    if (cell !== 'loose') active.add(cell);
  }
  return [...active];
}

/** A corporation of safeSize+ tiles can never go defunct. R6.1 */
export function isSafe(state: GameState, corp: CorpId): boolean {
  return corpSize(state.board, corp) >= state.config.safeSize;
}
