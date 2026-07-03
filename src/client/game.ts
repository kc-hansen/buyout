/**
 * Game controller: owns the GameState, dispatches actions, schedules bot
 * turns, persists to localStorage, and feeds new events to the renderer.
 */
import {
  actingPlayerIdx,
  applyAction,
  createGame,
  type Action,
  type GameEvent,
  type GameState,
  type RulesConfig,
} from '@buyout/engine';
import { botAction } from '@buyout/bots';

export interface SeatSetup {
  name: string;
  isBot: boolean;
}

export interface GameSetup {
  seats: SeatSetup[];
  config: Partial<RulesConfig>;
}

const SAVE_KEY = 'buyout.save.v1';
const BOT_DELAY_MS = 750;

export type Listener = (state: GameState, newEvents: GameEvent[]) => void;

export class GameController {
  state: GameState;
  private listener: Listener | null = null;
  private seenSeq = 0;
  private botTimer: ReturnType<typeof setTimeout> | null = null;

  private constructor(state: GameState) {
    this.state = state;
    this.seenSeq = state.events.length; // resume: do not replay old animations
  }

  static newGame(setup: GameSetup): GameController {
    const seed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    const players = setup.seats.map((s, i) => ({
      id: `seat-${i}`,
      name: s.name,
      isBot: s.isBot,
    }));
    const ctrl = new GameController(createGame(players, seed, setup.config));
    ctrl.seenSeq = 0; // fresh game: animate everything from the start
    ctrl.save();
    return ctrl;
  }

  static resume(): GameController | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const state = JSON.parse(raw) as GameState;
      if (!state.players || !state.phase) return null;
      return new GameController(state);
    } catch {
      return null;
    }
  }

  static hasSave(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const state = JSON.parse(raw) as GameState;
      return state.phase?.type !== 'gameOver';
    } catch {
      return false;
    }
  }

  static clearSave(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* private mode etc. — persistence is best-effort */
    }
  }

  onChange(listener: Listener): void {
    this.listener = listener;
  }

  /** The player whose decision the game is waiting on. */
  get actor(): number {
    return actingPlayerIdx(this.state);
  }

  get actorIsBot(): boolean {
    return this.state.players[this.actor]!.isBot;
  }

  get humanCount(): number {
    return this.state.players.filter((p) => !p.isBot).length;
  }

  /** Apply a validated action, persist, notify, and keep bots moving. */
  dispatch(action: Action): void {
    this.state = applyAction(this.state, action);
    this.save();
    this.emit();
    this.scheduleBot();
  }

  /** Start bot processing (call once after mounting the UI). */
  start(): void {
    this.emit();
    this.scheduleBot();
  }

  stop(): void {
    if (this.botTimer) clearTimeout(this.botTimer);
    this.botTimer = null;
    this.listener = null;
  }

  private emit(): void {
    const fresh = this.state.events.slice(this.seenSeq);
    this.seenSeq = this.state.events.length;
    this.listener?.(this.state, fresh);
  }

  private scheduleBot(): void {
    if (this.botTimer) clearTimeout(this.botTimer);
    if (this.state.phase.type === 'gameOver' || !this.actorIsBot) return;
    this.botTimer = setTimeout(() => {
      // Recheck: the world may have changed while waiting.
      if (this.state.phase.type !== 'gameOver' && this.actorIsBot) {
        this.dispatch(botAction(this.state));
      }
    }, BOT_DELAY_MS);
  }

  private save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      /* best-effort */
    }
  }

  /**
   * Debug/testing helper: let the bot decide for whoever must act, N times.
   * Used by automated UI verification; harmless if invoked by curious players.
   */
  autoplay(steps: number): void {
    for (let i = 0; i < steps && this.state.phase.type !== 'gameOver'; i++) {
      this.dispatch(botAction(this.state));
    }
  }
}

export function money(n: number): string {
  return `$${n.toLocaleString('en-US')}`;
}
