/**
 * Heuristic AI player for Buyout! — plays honestly from public information
 * plus its own hand (never reads opponents' hands or the pool).
 *
 * Strategy sketch:
 * - Tiles: found chains when possible, trigger mergers that pay us more than
 *   opponents, grow chains we lead, otherwise develop future founding spots.
 * - Stocks: race for majorities where a dollar buys the most bonus equity.
 * - Disposal: trade into the survivor when contending or when the exchange
 *   rate beats cash, otherwise sell.
 * - Declares the end as soon as it is winning.
 */
import {
  actingPlayerIdx,
  activeCorps,
  classifyPlacement,
  computeBonusPayments,
  corpSize,
  corpTier,
  isSafe,
  legalActions,
  majorityBonus,
  minorityBonus,
  sharePrice,
  survivorCandidates,
  type Action,
  type CorpId,
  type GameState,
  type Holder,
  type TileId,
} from '@buyout/engine';

/** Compute the acting bot's action for the current phase. */
export function botAction(state: GameState): Action {
  const me = actingPlayerIdx(state);
  const legal = legalActions(state);
  switch (legal.phase) {
    case 'placeTile':
      return chooseTile(state, me, legal.placeable ?? []);
    case 'chooseCorporation':
      return { type: 'chooseCorporation', corp: chooseFounding(state, me, legal.foundable!) };
    case 'chooseSurvivor':
      return { type: 'chooseSurvivor', corp: preferOwnedCorp(state, me, legal.survivorOptions!) };
    case 'chooseDefunctNext':
      return { type: 'chooseDefunctNext', corp: preferOwnedCorp(state, me, legal.defunctOptions!) };
    case 'disposeShares':
      return chooseDisposal(state, me, legal.disposal!);
    case 'buyAndEnd':
      return chooseBuys(state, me, legal.buy!);
    case 'gameOver':
      throw new Error('Game is over; no bot action possible');
  }
}

/** Our share count vs the best rival's count for a corporation (public info). */
function shareStanding(
  state: GameState,
  me: number,
  corp: CorpId,
): { mine: number; topOther: number } {
  const mine = state.players[me]!.shares[corp];
  let topOther = 0;
  state.players.forEach((p, idx) => {
    if (idx !== me) topOther = Math.max(topOther, p.shares[corp]);
  });
  return { mine, topOther };
}

// ---------------------------------------------------------------------------
// Tile selection
// ---------------------------------------------------------------------------

function chooseTile(state: GameState, me: number, placeable: TileId[]): Action {
  if (placeable.length === 0) return { type: 'skipPlace' };

  let bestTile = placeable[0]!;
  let bestScore = -Infinity;
  for (const tile of placeable) {
    const score = scoreTile(state, me, tile);
    if (score > bestScore) {
      bestScore = score;
      bestTile = tile;
    }
  }
  return { type: 'placeTile', tile: bestTile };
}

function scoreTile(state: GameState, me: number, tile: TileId): number {
  const placement = classifyPlacement(state, tile);
  switch (placement.kind) {
    case 'found':
      // A free founder's share plus first-mover advantage on the majority race.
      return 900;
    case 'grow': {
      const corp = placement.corp;
      const size = corpSize(state.board, corp);
      const { mine, topOther } = shareStanding(state, me, corp);
      // Growing a chain we lead raises our equity; growing an opponent's helps them.
      let score = 60;
      if (mine > topOther) score += 220 + (size + 1 >= state.config.safeSize ? 180 : 0);
      else if (mine === topOther && mine > 0) score += 90;
      else if (topOther > 0) score -= 130;
      return score;
    }
    case 'merger':
      return scoreMerger(state, me, placement.corps);
    case 'lone':
      return 10;
    default:
      return -Infinity; // dead / eighth are never passed in
  }
}

/** Net expected value of triggering this merger: our payouts minus rivals'. */
function scoreMerger(state: GameState, me: number, corps: CorpId[]): number {
  const survivorPick = survivorCandidates(state, corps);
  const survivor =
    'survivor' in survivorPick
      ? survivorPick.survivor
      : preferOwnedCorp(state, me, survivorPick.tied);

  let myGain = 0;
  let rivalsGain = 0;
  for (const corp of corps) {
    if (corp === survivor) continue;
    const size = corpSize(state.board, corp);
    const price = sharePrice(corp, size);
    const holders: Holder[] = [];
    state.players.forEach((p, idx) => {
      if (p.shares[corp] > 0) holders.push({ who: idx, shares: p.shares[corp] });
    });
    for (const pay of computeBonusPayments(holders, price, state.config.bonusMode)) {
      if (pay.to === me) myGain += pay.amount;
      else rivalsGain += pay.amount;
    }
    // Our defunct shares convert to cash/survivor equity; rivals' do the same.
    const mine = state.players[me]!.shares[corp];
    myGain += mine * price * 0.6;
  }
  return 40 + myGain - rivalsGain * 0.55;
}

// ---------------------------------------------------------------------------
// Founding & merger decisions
// ---------------------------------------------------------------------------

/** Cash-rich bots found premium chains (pricier founder share, richer bonuses); poor bots found cheap ones they can dominate. */
function chooseFounding(state: GameState, me: number, options: CorpId[]): CorpId {
  const cash = state.players[me]!.cash;
  const sorted = [...options].sort((a, b) => corpTier(a) - corpTier(b));
  return cash >= 3500 ? sorted[sorted.length - 1]! : sorted[0]!;
}

/** Prefer the option where we hold the most shares; break ties toward bigger chains. */
function preferOwnedCorp(state: GameState, me: number, options: CorpId[]): CorpId {
  const my = state.players[me]!.shares;
  return [...options].sort(
    (a, b) =>
      my[b] - my[a] || corpSize(state.board, b) - corpSize(state.board, a),
  )[0]!;
}

// ---------------------------------------------------------------------------
// Defunct share disposal
// ---------------------------------------------------------------------------

function chooseDisposal(
  state: GameState,
  me: number,
  d: { corp: CorpId; shares: number; price: number; maxTrade: number; survivor: CorpId },
): Action {
  const survivorSize = corpSize(state.board, d.survivor);
  const survivorPrice = sharePrice(d.survivor, Math.max(survivorSize, 2));
  const { mine, topOther } = shareStanding(state, me, d.survivor);

  // Trade when the exchange rate favors it, or when trading keeps us in the
  // survivor's bonus race.
  const contending = mine + Math.floor(d.maxTrade / 2) >= topOther && topOther > 0;
  const goodRate = survivorPrice > 2 * d.price;
  const trade = goodRate || contending ? d.maxTrade : 0;
  const sell = d.shares - trade; // sell the rest — cash compounds into new majorities
  return { type: 'disposeShares', sell, trade };
}

// ---------------------------------------------------------------------------
// Buying & end declaration
// ---------------------------------------------------------------------------

function chooseBuys(
  state: GameState,
  me: number,
  buy: NonNullable<ReturnType<typeof legalActions>['buy']>,
): Action {
  const purchases: Partial<Record<CorpId, number>> = {};
  let cash = buy.cash;
  let remaining = buy.maxTotal;

  while (remaining > 0) {
    let best: CorpId | null = null;
    let bestValue = 120; // don't buy junk just because we can
    for (const corp of activeCorps(state)) {
      const price = buy.prices[corp]!;
      const bought = purchases[corp] ?? 0;
      if (price > cash || bought >= (buy.bankAvailable[corp] ?? 0)) continue;
      const value = purchaseValue(state, me, corp, bought);
      if (value > bestValue) {
        bestValue = value;
        best = corp;
      }
    }
    if (!best) break;
    purchases[best] = (purchases[best] ?? 0) + 1;
    cash -= buy.prices[best]!;
    remaining--;
  }

  return {
    type: 'buyAndEnd',
    purchases,
    declareEnd: buy.canDeclareEnd && amILeading(state, me),
    exchangeDead: buy.deadTiles.length > 0,
  };
}

/** How much is one more share of `corp` worth to us, roughly? */
function purchaseValue(state: GameState, me: number, corp: CorpId, alreadyBuying: number): number {
  const size = corpSize(state.board, corp);
  const price = sharePrice(corp, size);
  const { mine, topOther } = shareStanding(state, me, corp);
  const after = mine + alreadyBuying + 1;

  let value = 0;
  if (after > topOther) value += majorityBonus(price) / 8; // taking/holding the lead
  else if (after === topOther) value += minorityBonus(price) / 6; // pulling even
  else value += minorityBonus(price) / 14; // long-shot equity

  value += (state.config.safeSize - Math.min(size, state.config.safeSize)) * 22; // room to grow
  value -= price / 12; // cost pressure
  if (isSafe(state, corp)) value -= 80; // no more merger payday, only game-end value
  return value;
}

/** Estimated final wealth if the game ended right now (public info only). */
function netWorth(state: GameState, idx: number): number {
  const p = state.players[idx]!;
  let worth = p.cash;
  for (const corp of activeCorps(state)) {
    const size = corpSize(state.board, corp);
    const price = sharePrice(corp, size);
    worth += p.shares[corp] * price;
    const holders: Holder[] = [];
    state.players.forEach((pl, i) => {
      if (pl.shares[corp] > 0) holders.push({ who: i, shares: pl.shares[corp] });
    });
    for (const pay of computeBonusPayments(holders, price, state.config.bonusMode)) {
      if (pay.to === idx) worth += pay.amount;
    }
  }
  return worth;
}

function amILeading(state: GameState, me: number): boolean {
  const mine = netWorth(state, me);
  return state.players.every((_, idx) => idx === me || netWorth(state, idx) <= mine);
}
