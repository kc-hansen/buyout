/**
 * The engine's action layer: legality summaries and the pure applyAction
 * state transition. ADR-0001: explicit phase machine, no mutation of input.
 */
import {
  activeCorps,
  connectedLoose,
  corpSize,
  isSafe,
  neighbors,
  parseTile,
} from './board.ts';
import { computeBonusPayments, type Holder } from './bonuses.ts';
import { CORP_IDS } from './corporations.ts';
import {
  classifyPlacement,
  deadTilesInHand,
  foundableCorps,
  playableTiles,
  survivorCandidates,
} from './placement.ts';
import { sharePrice } from './price-table.ts';
import type { Action, CorpId, GameEvent, GameState, Phase, TileId } from './types.ts';
import { RulesError } from './types.ts';

/** Whose input the current phase is waiting on. */
export function actingPlayerIdx(state: GameState): number {
  return state.phase.type === 'disposeShares' ? state.phase.playerIdx : state.current;
}

/** Everything the acting player may legally do right now (for UI and bots). */
export interface LegalSummary {
  phase: Phase['type'];
  player: number;
  /** placeTile phase */
  placeable?: TileId[];
  canSkip?: boolean;
  canRedeal?: boolean;
  /** chooseCorporation phase */
  foundable?: CorpId[];
  /** merger decision phases */
  survivorOptions?: CorpId[];
  defunctOptions?: CorpId[];
  /** disposeShares phase */
  disposal?: { corp: CorpId; shares: number; price: number; maxTrade: number; survivor: CorpId };
  /** buyAndEnd phase */
  buy?: {
    maxTotal: number;
    canDeclareEnd: boolean;
    deadTiles: TileId[];
    prices: Partial<Record<CorpId, number>>;
    bankAvailable: Partial<Record<CorpId, number>>;
    cash: number;
  };
}

export function legalActions(state: GameState): LegalSummary {
  const player = actingPlayerIdx(state);
  const phase = state.phase;
  switch (phase.type) {
    case 'placeTile': {
      const placeable = playableTiles(state, player);
      const canSkip = placeable.length === 0;
      const canRedeal =
        state.config.deadTileRule === 'fullHandRedeal' &&
        placeable.length === 0 &&
        state.players[player]!.hand.length > 0;
      return { phase: phase.type, player, placeable, canSkip, canRedeal };
    }
    case 'chooseCorporation':
      return { phase: phase.type, player, foundable: foundableCorps(state) };
    case 'chooseSurvivor':
      return { phase: phase.type, player, survivorOptions: phase.options };
    case 'chooseDefunctNext':
      return { phase: phase.type, player, defunctOptions: phase.options };
    case 'disposeShares': {
      const merger = state.merger!;
      const corp = phase.corp;
      const survivor = merger.survivor!;
      const shares = state.players[player]!.shares[corp];
      const price = sharePrice(corp, merger.preSizes[corp]!);
      // Largest even number of shares we could trade, capped by survivor supply.
      const maxTrade = Math.min(2 * state.bank[survivor], shares - (shares % 2));
      return {
        phase: phase.type,
        player,
        disposal: { corp, shares, price, maxTrade, survivor },
      };
    }
    case 'buyAndEnd': {
      const prices: Partial<Record<CorpId, number>> = {};
      const bankAvailable: Partial<Record<CorpId, number>> = {};
      for (const corp of activeCorps(state)) {
        prices[corp] = sharePrice(corp, corpSize(state.board, corp));
        bankAvailable[corp] = state.bank[corp];
      }
      return {
        phase: phase.type,
        player,
        buy: {
          maxTotal: state.config.maxBuysPerTurn,
          canDeclareEnd: endConditionMet(state),
          deadTiles:
            state.config.deadTileRule === 'exchangeAtDraw' ? deadTilesInHand(state, player) : [],
          prices,
          bankAvailable,
          cash: state.players[player]!.cash,
        },
      };
    }
    case 'gameOver':
      return { phase: phase.type, player };
  }
}

/** R10.1: any active corporation at endChainSize+, or all active corporations safe. */
export function endConditionMet(state: GameState): boolean {
  const active = activeCorps(state);
  if (active.some((c) => corpSize(state.board, c) >= state.config.endChainSize)) return true;
  return active.length > 0 && active.every((c) => isSafe(state, c));
}

/**
 * Validate and apply an action, returning a new state. Throws RulesError on
 * illegal input. The input state is never mutated.
 */
export function applyAction(state: GameState, action: Action): GameState {
  const s: GameState = structuredClone(state);
  switch (action.type) {
    case 'placeTile':
      requirePhase(s, 'placeTile');
      doPlaceTile(s, action.tile);
      break;
    case 'skipPlace':
      requirePhase(s, 'placeTile');
      doSkipPlace(s);
      break;
    case 'redealHand':
      requirePhase(s, 'placeTile');
      doRedealHand(s);
      break;
    case 'chooseCorporation':
      requirePhase(s, 'chooseCorporation');
      doChooseCorporation(s, action.corp);
      break;
    case 'chooseSurvivor':
      requirePhase(s, 'chooseSurvivor');
      doChooseSurvivor(s, action.corp);
      break;
    case 'chooseDefunctNext':
      requirePhase(s, 'chooseDefunctNext');
      doChooseDefunctNext(s, action.corp);
      break;
    case 'disposeShares':
      requirePhase(s, 'disposeShares');
      doDisposeShares(s, action.sell, action.trade);
      break;
    case 'buyAndEnd':
      requirePhase(s, 'buyAndEnd');
      doBuyAndEnd(s, action);
      break;
  }
  return s;
}

function requirePhase(state: GameState, expected: Phase['type']): void {
  if (state.phase.type !== expected) {
    throw new RulesError(`Action requires phase ${expected}, but phase is ${state.phase.type}`, 'ADR-0001');
  }
}

/** Omit that distributes over each member of the event union. */
type NewEvent = GameEvent extends infer E ? (E extends GameEvent ? Omit<E, 'seq'> : never) : never;

function pushEvent(state: GameState, ev: NewEvent): void {
  state.events.push({ ...ev, seq: state.events.length } as GameEvent);
}

// ---------------------------------------------------------------------------
// Tile placement (R2.1, R3)
// ---------------------------------------------------------------------------

function doPlaceTile(state: GameState, tile: TileId): void {
  const player = state.players[state.current]!;
  const handIdx = player.hand.indexOf(tile);
  if (handIdx === -1) throw new RulesError(`Tile ${tile} is not in your hand`, 'R2.1');
  parseTile(tile); // validates format
  const placement = classifyPlacement(state, tile);
  if (placement.kind === 'dead') {
    throw new RulesError('That tile would merge two safe corporations', 'R7.1');
  }
  if (placement.kind === 'eighth') {
    throw new RulesError('All seven corporations are active; that tile cannot found an eighth', 'R4.4');
  }

  player.hand.splice(handIdx, 1);
  pushEvent(state, { t: 'tilePlaced', player: state.current, tile });

  switch (placement.kind) {
    case 'lone':
      state.board[tile] = 'loose';
      state.phase = { type: 'buyAndEnd' };
      break;
    case 'found':
      state.board[tile] = 'loose';
      state.phase = { type: 'chooseCorporation', tile };
      break;
    case 'grow': {
      growCorp(state, placement.corp, tile);
      state.phase = { type: 'buyAndEnd' };
      break;
    }
    case 'merger':
      state.board[tile] = 'loose'; // visually placed; counts for neither side (R5.1)
      startMerger(state, tile, placement.corps);
      break;
  }
}

/** R3.3: the corporation absorbs the placed tile and every connected loose tile. */
function growCorp(state: GameState, corp: CorpId, tile: TileId): void {
  const absorbed: TileId[] = [tile];
  state.board[tile] = corp;
  for (const n of neighbors(tile)) {
    if (state.board[n] === 'loose') {
      for (const t of connectedLoose(state.board, n)) {
        state.board[t] = corp;
        absorbed.push(t);
      }
    }
  }
  pushEvent(state, { t: 'corpGrew', corp, tiles: absorbed });
}

function doSkipPlace(state: GameState): void {
  if (playableTiles(state, state.current).length > 0) {
    throw new RulesError('You have a playable tile; placement is mandatory', 'R7.5');
  }
  pushEvent(state, { t: 'placeSkipped', player: state.current });
  state.phase = { type: 'buyAndEnd' };
}

/** R7.3 variant: with no legal play, reveal the hand, set it aside, draw fresh. */
function doRedealHand(state: GameState): void {
  if (state.config.deadTileRule !== 'fullHandRedeal') {
    throw new RulesError('Hand redeal is not enabled in this ruleset', 'R7.3');
  }
  if (playableTiles(state, state.current).length > 0) {
    throw new RulesError('You have a playable tile; redeal is not allowed', 'R7.3');
  }
  const player = state.players[state.current]!;
  const discarded = player.hand.splice(0, player.hand.length);
  state.removedTiles.push(...discarded);
  drawTiles(state, state.current);
  pushEvent(state, { t: 'handRedealt', player: state.current, discarded });
  // Player continues their turn; if the fresh hand is also unplayable they may skip.
}

// ---------------------------------------------------------------------------
// Founding (R4)
// ---------------------------------------------------------------------------

function doChooseCorporation(state: GameState, corp: CorpId): void {
  const phase = state.phase as Extract<Phase, { type: 'chooseCorporation' }>;
  if (!foundableCorps(state).includes(corp)) {
    throw new RulesError(`${corp} is already active`, 'R4.1');
  }
  const tiles = connectedLoose(state.board, phase.tile);
  for (const t of tiles) state.board[t] = corp;

  const player = state.players[state.current]!;
  let founderShare = false;
  let founderCash = 0;
  if (state.bank[corp] > 0) {
    state.bank[corp]--;
    player.shares[corp]++;
    founderShare = true; // R4.2
  } else if (state.config.founderCashWhenNoStock) {
    founderCash = sharePrice(corp, tiles.length); // R4.3 variant
    player.cash += founderCash;
  }
  pushEvent(state, {
    t: 'corpFounded',
    corp,
    player: state.current,
    tiles,
    founderShare,
    founderCash,
  });
  state.phase = { type: 'buyAndEnd' };
}

// ---------------------------------------------------------------------------
// Mergers (R5)
// ---------------------------------------------------------------------------

function startMerger(state: GameState, tile: TileId, corps: CorpId[]): void {
  const preSizes: Partial<Record<CorpId, number>> = {};
  for (const c of corps) preSizes[c] = corpSize(state.board, c);
  state.merger = {
    tile,
    involved: corps,
    preSizes,
    survivor: null,
    defunctRemaining: [],
    disposal: null,
  };
  pushEvent(state, {
    t: 'mergerStarted',
    tile,
    corps,
    sizes: preSizes,
    mergerMaker: state.current,
  });

  const result = survivorCandidates(state, corps);
  if ('survivor' in result) {
    setSurvivor(state, result.survivor, null);
  } else {
    state.phase = { type: 'chooseSurvivor', options: result.tied }; // R5.2
  }
}

function doChooseSurvivor(state: GameState, corp: CorpId): void {
  const phase = state.phase as Extract<Phase, { type: 'chooseSurvivor' }>;
  if (!phase.options.includes(corp)) {
    throw new RulesError(`${corp} is not one of the tied corporations`, 'R5.2');
  }
  setSurvivor(state, corp, state.current);
}

function setSurvivor(state: GameState, corp: CorpId, chosenBy: number | null): void {
  const merger = state.merger!;
  merger.survivor = corp;
  merger.defunctRemaining = merger.involved
    .filter((c) => c !== corp)
    .sort((a, b) => merger.preSizes[b]! - merger.preSizes[a]!); // R5.3 largest first
  pushEvent(state, { t: 'survivorChosen', corp, by: chosenBy });
  advanceMerger(state);
}

/** Drive the merger forward: next defunct corporation, or completion. */
function advanceMerger(state: GameState): void {
  const merger = state.merger!;
  if (merger.defunctRemaining.length === 0) {
    completeMerger(state);
    return;
  }
  const topSize = merger.preSizes[merger.defunctRemaining[0]!]!;
  const tied = merger.defunctRemaining.filter((c) => merger.preSizes[c] === topSize);
  if (tied.length > 1) {
    state.phase = { type: 'chooseDefunctNext', options: tied }; // R5.3
    return;
  }
  resolveDefunct(state, merger.defunctRemaining[0]!);
}

function doChooseDefunctNext(state: GameState, corp: CorpId): void {
  const phase = state.phase as Extract<Phase, { type: 'chooseDefunctNext' }>;
  if (!phase.options.includes(corp)) {
    throw new RulesError(`${corp} is not one of the tied defunct corporations`, 'R5.3');
  }
  resolveDefunct(state, corp);
}

/** Pay bonuses for one defunct corporation and open its disposal round. R5.5 */
function resolveDefunct(state: GameState, corp: CorpId): void {
  const merger = state.merger!;
  merger.defunctRemaining = merger.defunctRemaining.filter((c) => c !== corp);

  const size = merger.preSizes[corp]!;
  const price = sharePrice(corp, size);

  const holders: Holder[] = [];
  state.players.forEach((p, idx) => {
    if (p.shares[corp] > 0) holders.push({ who: idx, shares: p.shares[corp] });
  });

  // R12: 2-player phantom investor ranks (and collects) but never owns real shares.
  if (state.config.phantomInvestor && state.players.length === 2 && state.pool.length > 0) {
    const drawn = state.pool.pop()!;
    state.removedTiles.push(drawn);
    const phantomShares = parseTile(drawn).col;
    pushEvent(state, { t: 'phantomDrew', corp, tile: drawn, shares: phantomShares });
    if (phantomShares > 0) holders.push({ who: 'phantom', shares: phantomShares });
  }

  const payments = computeBonusPayments(holders, price, state.config.bonusMode);
  for (const pay of payments) {
    if (pay.to !== 'phantom') state.players[pay.to]!.cash += pay.amount;
  }
  pushEvent(state, { t: 'bonusesPaid', corp, size, price, payments });

  // Disposal round, clockwise from the merger-maker. R5.5.3
  const order: number[] = [];
  const n = state.players.length;
  for (let i = 0; i < n; i++) {
    const idx = (state.current + i) % n;
    if (state.players[idx]!.shares[corp] > 0) order.push(idx);
  }
  if (order.length === 0) {
    advanceMerger(state);
    return;
  }
  merger.disposal = { corp, order, cursor: 0 };
  state.phase = { type: 'disposeShares', playerIdx: order[0]!, corp };
}

function doDisposeShares(state: GameState, sell: number, trade: number): void {
  const merger = state.merger!;
  const disposal = merger.disposal!;
  const phase = state.phase as Extract<Phase, { type: 'disposeShares' }>;
  const playerIdx = phase.playerIdx;
  const player = state.players[playerIdx]!;
  const corp = disposal.corp;
  const survivor = merger.survivor!;
  const owned = player.shares[corp];

  if (!Number.isInteger(sell) || !Number.isInteger(trade) || sell < 0 || trade < 0) {
    throw new RulesError('Sell and trade counts must be non-negative integers', 'R5.5');
  }
  if (trade % 2 !== 0) {
    throw new RulesError('Trades convert exactly two defunct shares into one survivor share', 'R5.5');
  }
  if (sell + trade > owned) {
    throw new RulesError(`You only hold ${owned} shares to dispose of`, 'R5.5');
  }
  const gained = trade / 2;
  if (gained > state.bank[survivor]) {
    throw new RulesError(`The bank has only ${state.bank[survivor]} ${survivor} shares left`, 'R5.5');
  }

  const price = sharePrice(corp, merger.preSizes[corp]!); // pre-merger price, R5.1
  const proceeds = sell * price;
  player.cash += proceeds;
  player.shares[corp] -= sell + trade;
  state.bank[corp] += sell + trade;
  player.shares[survivor] += gained;
  state.bank[survivor] -= gained;

  pushEvent(state, {
    t: 'sharesDisposed',
    player: playerIdx,
    corp,
    sold: sell,
    traded: trade,
    kept: player.shares[corp],
    proceeds,
    survivorSharesGained: gained,
  });

  disposal.cursor++;
  if (disposal.cursor < disposal.order.length) {
    state.phase = { type: 'disposeShares', playerIdx: disposal.order[disposal.cursor]!, corp };
  } else {
    merger.disposal = null;
    advanceMerger(state);
  }
}

/** Recolor the board and hand the turn back to the merger-maker's buy step. */
function completeMerger(state: GameState): void {
  const merger = state.merger!;
  const survivor = merger.survivor!;
  const absorbed = merger.involved.filter((c) => c !== survivor);

  for (const [tile, cell] of Object.entries(state.board)) {
    if (cell !== 'loose' && absorbed.includes(cell)) state.board[tile] = survivor;
  }
  // The merging tile plus any loose tiles it connects join the survivor.
  for (const t of connectedLoose(state.board, merger.tile)) state.board[t] = survivor;

  pushEvent(state, {
    t: 'mergerCompleted',
    survivor,
    absorbed,
    newSize: corpSize(state.board, survivor),
  });
  state.merger = null;
  state.phase = { type: 'buyAndEnd' };
}

// ---------------------------------------------------------------------------
// Buy, declare end, draw, advance (R2.2, R2.3, R7.2, R10)
// ---------------------------------------------------------------------------

function doBuyAndEnd(
  state: GameState,
  action: Extract<Action, { type: 'buyAndEnd' }>,
): void {
  const player = state.players[state.current]!;
  const active = activeCorps(state);

  // Validate and apply purchases (R2.2).
  let total = 0;
  let cost = 0;
  const purchases: Partial<Record<CorpId, number>> = {};
  for (const [corpKey, qty] of Object.entries(action.purchases)) {
    const corp = corpKey as CorpId;
    if (!CORP_IDS.includes(corp)) throw new RulesError(`Unknown corporation ${corpKey}`, 'R2.2');
    if (qty === undefined || qty === 0) continue;
    if (!Number.isInteger(qty) || qty < 0) {
      throw new RulesError('Purchase quantities must be positive integers', 'R2.2');
    }
    if (!active.includes(corp)) {
      throw new RulesError(`${corp} is not on the board; its stock cannot be bought`, 'R2.2');
    }
    if (qty > state.bank[corp]) {
      throw new RulesError(`The bank has only ${state.bank[corp]} ${corp} shares left`, 'R2.2');
    }
    total += qty;
    cost += sharePrice(corp, corpSize(state.board, corp)) * qty;
    purchases[corp] = qty;
  }
  if (total > state.config.maxBuysPerTurn) {
    throw new RulesError(`You may buy at most ${state.config.maxBuysPerTurn} shares per turn`, 'R2.2');
  }
  if (cost > player.cash) {
    throw new RulesError(`That costs $${cost} but you have $${player.cash}`, 'R11.1');
  }
  if (total > 0) {
    player.cash -= cost;
    for (const [corpKey, qty] of Object.entries(purchases)) {
      const corp = corpKey as CorpId;
      player.shares[corp] += qty!;
      state.bank[corp] -= qty!;
    }
    pushEvent(state, { t: 'sharesBought', player: state.current, purchases, cost });
  }

  // Optional end declaration (R10.1).
  if (action.declareEnd) {
    if (!endConditionMet(state)) {
      throw new RulesError('Neither end condition holds; the game cannot be declared over', 'R10.1');
    }
    state.endDeclared = true;
    pushEvent(state, { t: 'endDeclared', player: state.current });
  }

  // Dead-tile exchange at the draw step (R7.2).
  if (action.exchangeDead) {
    if (state.config.deadTileRule !== 'exchangeAtDraw') {
      throw new RulesError('Dead-tile exchange is not enabled in this ruleset', 'R7.2');
    }
    const dead = deadTilesInHand(state, state.current);
    if (dead.length === 0) {
      throw new RulesError('You have no permanently unplayable tiles to exchange', 'R7.2');
    }
    player.hand = player.hand.filter((t) => !dead.includes(t));
    state.removedTiles.push(...dead);
    pushEvent(state, { t: 'deadTilesExchanged', player: state.current, tiles: dead });
  }

  if (state.endDeclared) {
    finishGame(state);
    return;
  }

  drawTiles(state, state.current);

  // House rule (rules-reference Open Items): if every tile has been drawn and
  // played, no further board change is possible — auto-end instead of stalling.
  const tilesExhausted =
    state.pool.length === 0 && state.players.every((p) => p.hand.length === 0);
  if (tilesExhausted) {
    finishGame(state);
    return;
  }

  state.current = (state.current + 1) % state.players.length;
  state.turn++;
  pushEvent(state, { t: 'turnStarted', player: state.current, turn: state.turn });
  state.phase = { type: 'placeTile' };
}

/** Refill a hand to handSize from the pool (covers the R2.3 draw and R7.2 replacements). */
function drawTiles(state: GameState, playerIdx: number): void {
  const player = state.players[playerIdx]!;
  let drawn = 0;
  while (player.hand.length < state.config.handSize && state.pool.length > 0) {
    player.hand.push(state.pool.pop()!);
    drawn++;
  }
  if (drawn > 0) pushEvent(state, { t: 'tilesDrawn', player: playerIdx, count: drawn });
}

// ---------------------------------------------------------------------------
// Final scoring (R10.3, R10.4)
// ---------------------------------------------------------------------------

function finishGame(state: GameState): void {
  const active = [...activeCorps(state)].sort();

  for (const corp of active) {
    const size = corpSize(state.board, corp);
    const price = sharePrice(corp, size);
    const holders: Holder[] = [];
    state.players.forEach((p, idx) => {
      if (p.shares[corp] > 0) holders.push({ who: idx, shares: p.shares[corp] });
    });
    const payments = computeBonusPayments(holders, price, state.config.bonusMode);
    for (const pay of payments) {
      if (pay.to !== 'phantom') state.players[pay.to]!.cash += pay.amount;
    }
    pushEvent(state, { t: 'finalBonuses', corp, size, price, payments });
  }

  state.players.forEach((p, idx) => {
    let proceeds = 0;
    for (const corp of active) {
      const n = p.shares[corp];
      if (n > 0) proceeds += n * sharePrice(corp, corpSize(state.board, corp));
    }
    // Shares in corporations not on the board are worthless (R10.3).
    if (proceeds > 0) {
      p.cash += proceeds;
      pushEvent(state, { t: 'finalSale', player: idx, proceeds });
    }
  });

  // Standard competition ranking; money ties share a rank (R10.4).
  const byMoney = state.players
    .map((p, idx) => ({ playerIdx: idx, playerId: p.id, name: p.name, money: p.cash }))
    .sort((a, b) => b.money - a.money);
  const results = byMoney.map((r, i) => ({
    ...r,
    rank: i > 0 && byMoney[i - 1]!.money === r.money ? 0 : i + 1,
  }));
  for (let i = 1; i < results.length; i++) {
    if (results[i]!.rank === 0) results[i]!.rank = results[i - 1]!.rank;
  }

  state.results = results;
  state.phase = { type: 'gameOver' };
  pushEvent(state, { t: 'gameEnded', results });
}
