/**
 * @buyout/engine — pure deterministic rules engine for Buyout!
 * Rules source of truth: docs/research/rules-reference.md (rule IDs R1-R13).
 * Architecture: docs/architecture/ADR-0001-engine-state-machine.md.
 */
export * from './types.ts';
export { CORPORATIONS, CORP_IDS, corpInfo, corpTier, type CorpInfo } from './corporations.ts';
export { sharePrice, majorityBonus, minorityBonus, tycoonBonuses, ceilTo100 } from './price-table.ts';
export {
  ROWS,
  NUM_COLS,
  NUM_ROWS,
  TILE_COUNT,
  tileId,
  parseTile,
  allTiles,
  neighbors,
  compareTilesForTurnOrder,
  adjacentCorps,
  touchesLoose,
  connectedLoose,
  corpSize,
  activeCorps,
  isSafe,
} from './board.ts';
export { nextRandom, nextInt, shuffle } from './rng.ts';
export {
  classifyPlacement,
  isPlayable,
  playableTiles,
  deadTilesInHand,
  foundableCorps,
  survivorCandidates,
  type Placement,
} from './placement.ts';
export { computeBonusPayments, type Holder } from './bonuses.ts';
export { createGame, DEFAULT_CONFIG } from './setup.ts';
export {
  applyAction,
  legalActions,
  actingPlayerIdx,
  endConditionMet,
  type LegalSummary,
} from './actions.ts';
export { playerView, type PlayerView, type PublicPlayer } from './views.ts';
