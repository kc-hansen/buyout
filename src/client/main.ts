/**
 * App bootstrap: setup screen (seats, rule options, resume) and game launch.
 */
import './style.css';
import { GameController, type GameSetup, type SeatSetup } from './game.ts';
import { GameScreen } from './render.ts';
import { closeAllDialogs } from './dialogs.ts';

const app = document.getElementById('app')!;
let screen: GameScreen | null = null;
let ctrl: GameController | null = null;

const BOT_NAMES = ['Baron Bot', 'Ms. Ledger', 'Chairman Chip', 'Auto Mogul', 'Penny Wise'];

interface SetupModel {
  seats: SeatSetup[];
  tycoon: boolean;
}

const model: SetupModel = {
  seats: [
    { name: 'You', isBot: false },
    { name: BOT_NAMES[0]!, isBot: true },
    { name: BOT_NAMES[1]!, isBot: true },
  ],
  tycoon: false,
};

function showSetup(): void {
  teardownGame();
  const canResume = GameController.hasSave();
  app.innerHTML = `
    <div class="setup">
      <div class="setup-card">
        <h1 class="logo">Buyout!</h1>
        <p class="tagline">Found corporations. Force mergers. Corner the market.<br>
          A free fan-made game inspired by the classic 1964 merger board game.</p>

        <h2>Players (2–6)</h2>
        <div class="seat-list" id="seats"></div>
        <button class="add-seat" id="add-seat">+ Add player</button>

        <h2>Rules</h2>
        <div class="options">
          <div class="option-row">
            <div>Tycoon Mode<small>Bonuses go to the top three stockholders instead of two.</small></div>
            <span class="toggle"><input type="checkbox" id="opt-tycoon" ${model.tycoon ? 'checked' : ''}><span class="knob"></span></span>
          </div>
        </div>

        <div class="start-row">
          ${canResume ? '<button class="btn btn-ghost" id="resume">Resume game</button>' : ''}
          <button class="btn btn-primary" id="start">Start game</button>
        </div>
        <p class="credit">Open source · no accounts · plays offline · original rules text &amp; artwork</p>
      </div>
    </div>`;

  renderSeats();
  document.getElementById('add-seat')!.addEventListener('click', () => {
    if (model.seats.length >= 6) return;
    const botCount = model.seats.filter((s) => s.isBot).length;
    model.seats.push({ name: BOT_NAMES[botCount % BOT_NAMES.length]!, isBot: true });
    renderSeats();
  });
  document.getElementById('opt-tycoon')!.addEventListener('change', (e) => {
    model.tycoon = (e.target as HTMLInputElement).checked;
  });
  document.getElementById('start')!.addEventListener('click', startGame);
  document.getElementById('resume')?.addEventListener('click', resumeGame);
}

function renderSeats(): void {
  const el = document.getElementById('seats')!;
  el.innerHTML = model.seats
    .map(
      (s, i) => `
      <div class="seat">
        <select data-i="${i}" aria-label="Player type">
          <option value="human" ${s.isBot ? '' : 'selected'}>🧑 Human</option>
          <option value="bot" ${s.isBot ? 'selected' : ''}>🤖 Bot</option>
        </select>
        <input type="text" data-i="${i}" value="${s.name.replace(/"/g, '&quot;')}" maxlength="16" aria-label="Player name" />
        ${model.seats.length > 2 ? `<button class="remove-seat" data-i="${i}" title="Remove">✕</button>` : ''}
      </div>`,
    )
    .join('');

  el.querySelectorAll<HTMLSelectElement>('select').forEach((sel) => {
    sel.addEventListener('change', () => {
      const i = Number(sel.dataset.i);
      const seat = model.seats[i]!;
      seat.isBot = sel.value === 'bot';
      if (seat.isBot && (seat.name === 'You' || seat.name.startsWith('Player'))) {
        seat.name = BOT_NAMES[i % BOT_NAMES.length]!;
      } else if (!seat.isBot && BOT_NAMES.includes(seat.name)) {
        seat.name = `Player ${i + 1}`;
      }
      renderSeats();
    });
  });
  el.querySelectorAll<HTMLInputElement>('input[type="text"]').forEach((input) => {
    input.addEventListener('input', () => {
      model.seats[Number(input.dataset.i)]!.name = input.value.trim() || `Player ${Number(input.dataset.i) + 1}`;
    });
  });
  el.querySelectorAll<HTMLButtonElement>('.remove-seat').forEach((btn) => {
    btn.addEventListener('click', () => {
      model.seats.splice(Number(btn.dataset.i), 1);
      renderSeats();
    });
  });
}

function startGame(): void {
  const setup: GameSetup = {
    seats: model.seats,
    config: { bonusMode: model.tycoon ? 'tycoon' : 'classic' },
  };
  GameController.clearSave();
  launch(GameController.newGame(setup));
}

function resumeGame(): void {
  const resumed = GameController.resume();
  if (resumed) launch(resumed);
  else showSetup();
}

function launch(controller: GameController): void {
  teardownGame();
  ctrl = controller;
  // Exposed for automated UI verification (and the terminally curious).
  (window as unknown as { buyout?: GameController }).buyout = controller;
  screen = new GameScreen(app, controller, () => {
    if (ctrl && ctrl.state.phase.type !== 'gameOver') {
      if (!confirm('Abandon the current game? It stays saved until you start a new one.')) return;
    }
    showSetup();
  });
}

function teardownGame(): void {
  ctrl?.stop();
  ctrl = null;
  screen = null;
  closeAllDialogs();
  document.querySelectorAll('.banner, .money-float, .confetti').forEach((el) => el.remove());
}

showSetup();
