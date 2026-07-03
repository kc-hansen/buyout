/**
 * Modal dialogs and overlays: corporation pickers, defunct-share disposal,
 * hot-seat pass screen, and end-of-game results.
 */
import { corpInfo, sharePrice, type CorpId, type GameResult } from '@buyout/engine';
import { money } from './game.ts';

function overlay(kind: 'decision' | 'other' = 'other'): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'overlay';
  if (kind === 'decision') el.dataset.decision = '1';
  document.body.appendChild(el);
  return el;
}

export function closeAllDialogs(): void {
  document.querySelectorAll('.overlay').forEach((el) => el.remove());
}

/** Remove only in-flight decision modals (founding, merger, disposal) — not
 *  the results screen or the hot-seat pass gate. */
export function closeDecisionDialogs(): void {
  document.querySelectorAll('.overlay[data-decision]').forEach((el) => el.remove());
}

/** Pick a corporation from a set of cards (founding, survivor, defunct order). */
export function corpPicker(
  title: string,
  sub: string,
  corps: CorpId[],
  sizeFor: (corp: CorpId) => number,
  onPick: (corp: CorpId) => void,
): void {
  const root = overlay('decision');
  const cards = corps
    .map((id) => {
      const info = corpInfo(id);
      const size = Math.max(sizeFor(id), 2);
      return `
        <button class="corp-card" data-corp="${id}" style="--corp-color:${info.color}">
          <div class="name">${info.name}</div>
          <div class="meta">Tier ${info.tier} · ${money(sharePrice(id, size))}/share<br>${info.tagline}</div>
        </button>`;
    })
    .join('');
  root.innerHTML = `
    <div class="modal">
      <h2>${title}</h2>
      <p class="sub">${sub}</p>
      <div class="corp-cards">${cards}</div>
    </div>`;
  root.querySelectorAll<HTMLButtonElement>('.corp-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.remove();
      onPick(btn.dataset.corp as CorpId);
    });
  });
}

export interface DisposalInfo {
  corp: CorpId;
  shares: number;
  price: number;
  maxTrade: number;
  survivor: CorpId;
  playerName: string;
}

/** Keep / sell / trade steppers for defunct shares (R5.5). */
export function disposalDialog(
  info: DisposalInfo,
  onConfirm: (sell: number, trade: number) => void,
): void {
  const root = overlay('decision');
  const corp = corpInfo(info.corp);
  const survivor = corpInfo(info.survivor);
  let sell = 0;
  let trade = 0;

  const render = () => {
    const keep = info.shares - sell - trade;
    const proceeds = sell * info.price;
    const gained = trade / 2;
    root.innerHTML = `
      <div class="modal">
        <h2><span style="color:${corp.color}">${corp.name}</span> is defunct</h2>
        <p class="sub">${info.playerName}: dispose of your ${info.shares} share${info.shares === 1 ? '' : 's'} —
          sell at the pre-merger price of ${money(info.price)}, trade two-for-one into
          <b style="color:${survivor.color}">${survivor.name}</b>, or hold on.</p>
        <div class="dispose-grid">
          <div class="dispose-opt">
            <div class="label">Keep</div>
            <div class="qty" style="font-size:1.4rem;font-weight:800">${keep}</div>
            <div class="note">may pay off later</div>
          </div>
          <div class="dispose-opt">
            <div class="label">Sell</div>
            <div class="stepper">
              <button data-a="sell-">−</button>
              <span class="qty">${sell}</span>
              <button data-a="sell+">+</button>
            </div>
            <div class="note">+${money(proceeds)}</div>
          </div>
          <div class="dispose-opt">
            <div class="label">Trade 2→1</div>
            <div class="stepper">
              <button data-a="trade-">−</button>
              <span class="qty">${trade}</span>
              <button data-a="trade+">+</button>
            </div>
            <div class="note">→ ${gained} ${survivor.name}</div>
          </div>
        </div>
        <div class="confirm-row">
          <button class="btn btn-primary" data-a="confirm">Confirm</button>
        </div>
      </div>`;

    root.querySelector('[data-a="sell-"]')!.addEventListener('click', () => {
      sell = Math.max(0, sell - 1);
      render();
    });
    root.querySelector('[data-a="sell+"]')!.addEventListener('click', () => {
      if (sell + trade < info.shares) sell++;
      render();
    });
    root.querySelector('[data-a="trade-"]')!.addEventListener('click', () => {
      trade = Math.max(0, trade - 2);
      render();
    });
    root.querySelector('[data-a="trade+"]')!.addEventListener('click', () => {
      if (trade + 2 <= info.maxTrade && sell + trade + 2 <= info.shares) trade += 2;
      render();
    });
    root.querySelector('[data-a="confirm"]')!.addEventListener('click', () => {
      root.remove();
      onConfirm(sell, trade);
    });
  };
  render();
}

/** Hot-seat privacy: block the view until the next human confirms. */
export function passScreen(name: string, onReady: () => void): void {
  const root = overlay();
  root.innerHTML = `
    <div class="modal pass-screen">
      <p class="sub">Pass the device to</p>
      <div class="big">${name}</div>
      <button class="btn btn-primary">I'm ${name} — show my tiles</button>
    </div>`;
  root.querySelector('button')!.addEventListener('click', () => {
    root.remove();
    onReady();
  });
}

/** Final standings with a confetti drop for the winner(s). */
export function resultsDialog(results: GameResult[], onNewGame: () => void): void {
  confettiBurst();
  const root = overlay();
  const medals = ['🥇', '🥈', '🥉'];
  const rows = results
    .map(
      (r, i) => `
      <div class="podium-row ${r.rank === 1 ? 'winner' : ''}" style="animation-delay:${i * 0.12}s">
        <div class="medal">${medals[r.rank - 1] ?? '·'}</div>
        <div class="p-name">${r.name}</div>
        <div class="p-money">${money(r.money)}</div>
      </div>`,
    )
    .join('');
  const winners = results.filter((r) => r.rank === 1).map((r) => r.name);
  root.innerHTML = `
    <div class="modal">
      <h2>${winners.join(' & ')} win${winners.length === 1 ? 's' : ''} the market!</h2>
      <p class="sub">Final holdings liquidated. The board of directors thanks you for playing.</p>
      <div class="podium">${rows}</div>
      <div class="confirm-row">
        <button class="btn btn-primary">New game</button>
      </div>
    </div>`;
  root.querySelector('button')!.addEventListener('click', () => {
    root.remove();
    onNewGame();
  });
}

const CONFETTI_COLORS = ['#e8b03a', '#3aa0e8', '#2ec97e', '#e84a5f', '#9b5fe8', '#30d5c8'];

export function confettiBurst(count = 90): void {
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length]!;
    piece.style.animationDuration = `${2.2 + Math.random() * 2.2}s`;
    piece.style.animationDelay = `${Math.random() * 0.9}s`;
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 5600);
  }
}
