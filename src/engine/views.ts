/**
 * Redacted per-player view of the game (rules-reference §14, ADR-0001).
 * Hidden: other players' hands, pool order, RNG state.
 */
import type { CorpId, GameEvent, GameResult, GameState, MergerContext, Phase, PlayerState, TileId } from './types.ts';

export interface PublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  cash: number;
  shares: Record<CorpId, number>;
  handCount: number;
}

export interface PlayerView {
  you: number; // your player index, -1 for spectators
  config: GameState['config'];
  players: PublicPlayer[];
  current: number;
  turn: number;
  board: Record<TileId, GameState['board'][string]>;
  poolCount: number;
  bank: Record<CorpId, number>;
  phase: Phase;
  merger: MergerContext | null;
  hand: TileId[]; // your hand only
  endDeclared: boolean;
  results: GameResult[] | null;
  events: GameEvent[];
}

export function playerView(state: GameState, playerId: string): PlayerView {
  const you = state.players.findIndex((p) => p.id === playerId);
  return {
    you,
    config: state.config,
    players: state.players.map(publicPlayer),
    current: state.current,
    turn: state.turn,
    board: state.board,
    poolCount: state.pool.length,
    bank: state.bank,
    phase: state.phase,
    merger: state.merger,
    hand: you >= 0 ? [...state.players[you]!.hand] : [],
    endDeclared: state.endDeclared,
    results: state.results,
    events: state.events,
  };
}

function publicPlayer(p: PlayerState): PublicPlayer {
  return {
    id: p.id,
    name: p.name,
    isBot: p.isBot,
    cash: p.cash,
    shares: p.shares,
    handCount: p.hand.length,
  };
}
