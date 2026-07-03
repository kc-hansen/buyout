/**
 * Renderer: builds the game screen, keeps it in sync with GameState, and
 * turns engine events into animations (tile pops, merger cascades, money
 * floats, banners, the event log).
 */
import {
  activeCorps,
  allTiles,
  CORPORATIONS,
  corpInfo,
  corpSize,
  isSafe,
  legalActions,
  sharePrice,
  type CorpId,
  type GameEvent,
  type GameState,
  type TileId,
} from '@buyout/engine';
import { closeDecisionDialogs, corpPicker, disposalDialog, passScreen, resultsDialog } from './dialogs.ts';
import { money, type GameController } from './game.ts';

export class GameScreen {
  private root: HTMLElement;
  private ctrl: GameController;
  private cells = new Map<TileId, HTMLDivElement>();
  private selectedTile: TileId | null = null;
  private buyQty: Partial<Record<CorpId, number>> = {};
  private declareEnd = false;
  private exchangeDead = true;
  private logEl!: HTMLDivElement;
  /** Last human player whose private info was shown (hot-seat privacy). */
  private revealedFor = -1;
  private dialogOpenFor = -1;
  private onExit: () => void;

  constructor(root: HTMLElement, ctrl: GameController, onExit: () => void) {
    this.root = root;
    this.ctrl = ctrl;
    this.onExit = onExit;
    this.mount();
    ctrl.onChange((state, events) => this.update(state, events));
    ctrl.start();
  }

  // -------------------------------------------------------------------------
  // Static skeleton
  // -------------------------------------------------------------------------

  private mount(): void {
    this.root.innerHTML = `
      <div class="game">
        <header class="topbar">
          <div class="logo-small">Buyout!</div>
          <div class="turn-banner" id="turn-banner"></div>
          <div class="pool-pill" id="pool-pill"></div>
          <button class="btn-ghost btn" id="exit-btn" title="Abandon game">Menu</button>
        </header>
        <div class="board-wrap"><div class="board" id="board"></div></div>
        <div class="hand-wrap">
          <span class="hand-label">Your tiles</span>
          <div class="hand" id="hand"></div>
          <div class="hand-actions" id="hand-actions"></div>
        </div>
        <aside class="side">
          <section class="panel market" id="market"></section>
          <section class="panel" id="buy-panel" hidden></section>
          <section class="panel"><h3>Players</h3><div class="players" id="players"></div></section>
          <section class="panel" style="flex:1;display:flex;flex-direction:column;min-height:0">
            <h3>Ticker</h3><div class="log" id="log"></div>
          </section>
        </aside>
      </div>`;

    const board = this.root.querySelector<HTMLDivElement>('#board')!;
    for (const tile of allTiles()) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.tile = tile;
      cell.textContent = tile;
      cell.addEventListener('click', () => this.onCellClick(tile));
      board.appendChild(cell);
      this.cells.set(tile, cell);
    }
    this.logEl = this.root.querySelector<HTMLDivElement>('#log')!;
    this.root.querySelector('#exit-btn')!.addEventListener('click', () => this.onExit());
  }

  // -------------------------------------------------------------------------
  // State sync
  // -------------------------------------------------------------------------

  private update(state: GameState, events: GameEvent[]): void {
    this.animateEvents(state, events);
    this.renderBoard(state);
    this.renderTopbar(state);
    this.renderMarket(state);
    this.renderPlayers(state);
    this.renderHand(state);
    this.renderBuyPanel(state);
    this.maybePrompt(state);
  }

  private renderTopbar(state: GameState): void {
    const banner = this.root.querySelector<HTMLElement>('#turn-banner')!;
    const pool = this.root.querySelector<HTMLElement>('#pool-pill')!;
    pool.textContent = `${state.pool.length} tiles left`;
    if (state.phase.type === 'gameOver') {
      banner.innerHTML = `Game over — <span class="who">${state.results?.filter((r) => r.rank === 1).map((r) => r.name).join(' & ')}</span> wins!`;
      return;
    }
    const actor = state.players[this.ctrl.actor]!;
    const doing = {
      placeTile: 'placing a tile',
      chooseCorporation: 'founding a corporation',
      chooseSurvivor: 'choosing the surviving corporation',
      chooseDefunctNext: 'choosing merger order',
      disposeShares: 'handling defunct shares',
      buyAndEnd: 'buying stock',
      gameOver: '',
    }[state.phase.type];
    const verb = actor.name.toLowerCase() === 'you' ? 'are' : 'is';
    banner.innerHTML = `<span class="who">${actor.name}</span> ${verb} ${doing}${actor.isBot ? ' 🤖' : ''}`;
  }

  private renderBoard(state: GameState): void {
    const legal = legalActions(state);
    const placeableSet =
      !this.ctrl.actorIsBot && legal.phase === 'placeTile' ? new Set(legal.placeable) : new Set<string>();
    for (const [tile, cell] of this.cells) {
      const val = state.board[tile];
      cell.classList.remove('loose', 'corp', 'safe', 'target');
      cell.style.removeProperty('--corp-color');
      cell.style.removeProperty('--corp-glow');
      if (val === 'loose') {
        cell.classList.add('loose');
        cell.textContent = tile;
      } else if (val) {
        const info = corpInfo(val);
        cell.classList.add('corp');
        if (isSafe(state, val)) cell.classList.add('safe');
        cell.style.setProperty('--corp-color', info.color);
        cell.style.setProperty('--corp-glow', `${info.color}55`);
        cell.textContent = info.letter;
        cell.title = `${info.name} — ${corpSize(state.board, val)} tiles`;
      } else {
        cell.textContent = tile;
        if (this.selectedTile === tile && placeableSet.has(tile)) cell.classList.add('target');
      }
    }
  }

  private renderMarket(state: GameState): void {
    const el = this.root.querySelector<HTMLElement>('#market')!;
    const rows = CORPORATIONS.map((c) => {
      const size = corpSize(state.board, c.id);
      const active = size > 0;
      const price = active ? sharePrice(c.id, size) : sharePrice(c.id, 2);
      const safe = active && isSafe(state, c.id);
      return `
        <tr class="${active ? '' : 'inactive'}" data-corp="${c.id}" style="--corp-color:${c.color}">
          <td><span class="corp-chip"><span class="corp-dot"></span>${c.name}${safe ? '<span class="safe-badge">SAFE</span>' : ''}</span></td>
          <td>${active ? size : '—'}</td>
          <td>${money(price)}</td>
          <td>${state.bank[c.id]}</td>
        </tr>`;
    }).join('');
    el.innerHTML = `<h3>Market</h3>
      <table>
        <thead><tr><th>Corporation</th><th>Size</th><th>Price</th><th>Bank</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  private renderPlayers(state: GameState): void {
    const el = this.root.querySelector<HTMLElement>('#players')!;
    el.innerHTML = state.players
      .map((p, idx) => {
        const pips = CORPORATIONS.filter((c) => p.shares[c.id] > 0)
          .map(
            (c) =>
              `<span class="share-pip" style="--corp-color:${c.color}" title="${c.name}">${c.letter}${p.shares[c.id]}</span>`,
          )
          .join('');
        return `
        <div class="player-row ${idx === state.current && state.phase.type !== 'gameOver' ? 'active' : ''}" data-player="${idx}">
          <div class="player-avatar ${p.isBot ? 'bot' : ''}">${p.isBot ? '🤖' : p.name.charAt(0).toUpperCase()}</div>
          <div class="player-info">
            <div class="player-name">${p.name}</div>
            <div class="player-shares">${pips}</div>
          </div>
          <div class="player-cash">${money(p.cash)}</div>
        </div>`;
      })
      .join('');
  }

  // -------------------------------------------------------------------------
  // Hand & placement
  // -------------------------------------------------------------------------

  private humanHandVisible(state: GameState): boolean {
    // Show the hand of the acting human. With multiple humans, only after
    // the pass screen has confirmed the right person is looking.
    if (this.ctrl.actorIsBot) return false;
    return this.ctrl.humanCount <= 1 || this.revealedFor === this.ctrl.actor;
  }

  private renderHand(state: GameState): void {
    const handEl = this.root.querySelector<HTMLElement>('#hand')!;
    const actionsEl = this.root.querySelector<HTMLElement>('#hand-actions')!;
    actionsEl.innerHTML = '';

    if (state.phase.type === 'gameOver') {
      handEl.innerHTML = `<span class="hint">Thanks for playing!</span>`;
      return;
    }
    if (!this.humanHandVisible(state)) {
      const actor = state.players[this.ctrl.actor]!;
      handEl.innerHTML = `<span class="hint">${
        actor.isBot ? `${actor.name} is thinking…` : `Waiting for ${actor.name}…`
      }</span>`;
      return;
    }

    const legal = legalActions(state);
    const me = this.ctrl.actor;
    const player = state.players[me]!;
    const placeable = new Set(legal.phase === 'placeTile' ? legal.placeable : []);
    const dead = new Set(legal.phase === 'buyAndEnd' ? legal.buy!.deadTiles : []);

    handEl.innerHTML = player.hand
      .map((t) => {
        const cls = [
          'hand-tile',
          this.selectedTile === t ? 'selected' : '',
          dead.has(t) ? 'dead' : '',
          legal.phase === 'placeTile' && !placeable.has(t) ? 'unplayable' : '',
        ].join(' ');
        return `<button class="${cls}" data-tile="${t}">${t}</button>`;
      })
      .join('');

    handEl.querySelectorAll<HTMLButtonElement>('.hand-tile').forEach((btn) => {
      btn.addEventListener('click', () => this.onHandTileClick(state, btn.dataset.tile!));
    });

    if (legal.phase === 'placeTile') {
      if (this.selectedTile) {
        const place = document.createElement('button');
        place.className = 'btn btn-primary';
        place.textContent = `Place ${this.selectedTile}`;
        place.addEventListener('click', () => this.confirmPlacement());
        actionsEl.appendChild(place);
      } else if (legal.canSkip) {
        const hint = document.createElement('span');
        hint.className = 'hint';
        hint.textContent = 'No playable tiles.';
        actionsEl.appendChild(hint);
        if (legal.canRedeal) {
          const redeal = document.createElement('button');
          redeal.className = 'btn btn-ghost';
          redeal.textContent = 'Redeal hand';
          redeal.addEventListener('click', () => this.ctrl.dispatch({ type: 'redealHand' }));
          actionsEl.appendChild(redeal);
        }
        const skip = document.createElement('button');
        skip.className = 'btn btn-primary';
        skip.textContent = 'Skip placement';
        skip.addEventListener('click', () => this.ctrl.dispatch({ type: 'skipPlace' }));
        actionsEl.appendChild(skip);
      } else {
        const hint = document.createElement('span');
        hint.className = 'hint';
        hint.textContent = 'Select a tile, then confirm on the board.';
        actionsEl.appendChild(hint);
      }
    }
  }

  private onHandTileClick(state: GameState, tile: TileId): void {
    if (this.ctrl.actorIsBot || state.phase.type !== 'placeTile') return;
    const legal = legalActions(state);
    if (!legal.placeable?.includes(tile)) return;
    this.selectedTile = this.selectedTile === tile ? null : tile;
    this.renderHand(state);
    this.renderBoard(state);
  }

  private onCellClick(tile: TileId): void {
    if (this.selectedTile === tile) this.confirmPlacement();
  }

  private confirmPlacement(): void {
    const tile = this.selectedTile;
    if (!tile) return;
    this.selectedTile = null;
    this.ctrl.dispatch({ type: 'placeTile', tile });
  }

  // -------------------------------------------------------------------------
  // Buy panel
  // -------------------------------------------------------------------------

  private renderBuyPanel(state: GameState): void {
    const el = this.root.querySelector<HTMLElement>('#buy-panel')!;
    const legal = legalActions(state);
    const show = legal.phase === 'buyAndEnd' && !this.ctrl.actorIsBot && this.humanHandVisible(state);
    el.hidden = !show;
    if (!show) return;

    const buy = legal.buy!;
    const me = this.ctrl.actor;
    const corps = activeCorps(state).sort(
      (a, b) => corpInfo(a).tier - corpInfo(b).tier || corpInfo(a).name.localeCompare(corpInfo(b).name),
    );

    let total = 0;
    let cost = 0;
    for (const [corp, qty] of Object.entries(this.buyQty)) {
      total += qty ?? 0;
      cost += (qty ?? 0) * (buy.prices[corp as CorpId] ?? 0);
    }

    const rows = corps
      .map((id) => {
        const info = corpInfo(id);
        const qty = this.buyQty[id] ?? 0;
        const price = buy.prices[id]!;
        const canAdd = total < buy.maxTotal && qty < (buy.bankAvailable[id] ?? 0) && cost + price <= buy.cash;
        return `
        <div class="buy-row" style="--corp-color:${info.color}">
          <span class="corp-chip"><span class="corp-dot"></span>${info.name}</span>
          <span class="price">${money(price)}</span>
          <span class="stepper">
            <button data-buy="${id}" data-d="-1" ${qty === 0 ? 'disabled' : ''}>−</button>
            <span class="qty">${qty}</span>
            <button data-buy="${id}" data-d="1" ${canAdd ? '' : 'disabled'}>+</button>
          </span>
        </div>`;
      })
      .join('');

    el.innerHTML = `
      <h3>Buy stock (up to ${buy.maxTotal})</h3>
      ${corps.length ? rows : '<span class="hint">No corporations on the board yet.</span>'}
      <div class="buy-extras">
        ${
          buy.deadTiles.length > 0
            ? `<label><input type="checkbox" id="opt-exchange" ${this.exchangeDead ? 'checked' : ''}>
               Exchange ${buy.deadTiles.length} dead tile${buy.deadTiles.length > 1 ? 's' : ''} (${buy.deadTiles.join(', ')})</label>`
            : ''
        }
        ${
          buy.canDeclareEnd
            ? `<label><input type="checkbox" id="opt-declare" ${this.declareEnd ? 'checked' : ''}>
               <b>Declare the game over</b> after this turn</label>`
            : ''
        }
      </div>
      <div class="buy-summary">
        <span>Total: <span class="total">${money(cost)}</span></span>
        <span class="hint">${money(state.players[me]!.cash - cost)} left</span>
      </div>
      <button class="btn btn-primary end-turn-btn" id="end-turn">End turn</button>`;

    el.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const corp = btn.dataset.buy as CorpId;
        const delta = Number(btn.dataset.d);
        this.buyQty[corp] = Math.max(0, (this.buyQty[corp] ?? 0) + delta);
        this.renderBuyPanel(state);
      });
    });
    el.querySelector('#opt-exchange')?.addEventListener('change', (e) => {
      this.exchangeDead = (e.target as HTMLInputElement).checked;
    });
    el.querySelector('#opt-declare')?.addEventListener('change', (e) => {
      this.declareEnd = (e.target as HTMLInputElement).checked;
    });
    el.querySelector('#end-turn')!.addEventListener('click', () => {
      const action = {
        type: 'buyAndEnd' as const,
        purchases: { ...this.buyQty },
        declareEnd: this.declareEnd && buy.canDeclareEnd,
        exchangeDead: this.exchangeDead && buy.deadTiles.length > 0,
      };
      this.buyQty = {};
      this.declareEnd = false;
      this.exchangeDead = true;
      this.ctrl.dispatch(action);
    });
  }

  // -------------------------------------------------------------------------
  // Human decision prompts (modals)
  // -------------------------------------------------------------------------

  private static readonly DECISION_PHASES = new Set([
    'chooseCorporation',
    'chooseSurvivor',
    'chooseDefunctNext',
    'disposeShares',
  ]);

  private maybePrompt(state: GameState): void {
    // A decision modal should exist only while a human owes exactly that
    // decision. Any other state (bot acting, resolved, game over) clears it.
    const needsDecision =
      !this.ctrl.actorIsBot && GameScreen.DECISION_PHASES.has(state.phase.type);
    if (!needsDecision) {
      closeDecisionDialogs();
      if (this.dialogOpenFor >= 0) this.dialogOpenFor = -1;
    }

    if (this.ctrl.actorIsBot || state.phase.type === 'gameOver') {
      if (state.phase.type === 'gameOver' && state.results && this.dialogOpenFor !== -99) {
        this.dialogOpenFor = -99;
        setTimeout(() => resultsDialog(state.results!, () => this.onExit()), 900);
      }
      return;
    }

    const me = this.ctrl.actor;

    // Hot-seat privacy gate before revealing a different human's information.
    if (this.ctrl.humanCount > 1 && this.revealedFor !== me) {
      if (this.dialogOpenFor === me) return;
      this.dialogOpenFor = me;
      passScreen(state.players[me]!.name, () => {
        this.revealedFor = me;
        this.dialogOpenFor = -1;
        this.update(state, []);
      });
      return;
    }

    const key = state.events.length * 10 + me;
    if (this.dialogOpenFor === key) return;

    const legal = legalActions(state);
    switch (legal.phase) {
      case 'chooseCorporation':
        this.dialogOpenFor = key;
        corpPicker(
          'Found a corporation',
          'Choose which corporation rises from these tiles. You receive one free founder’s share.',
          legal.foundable!,
          () => 2,
          (corp) => {
            this.dialogOpenFor = -1;
            this.ctrl.dispatch({ type: 'chooseCorporation', corp });
          },
        );
        break;
      case 'chooseSurvivor':
        this.dialogOpenFor = key;
        corpPicker(
          'Merger tie!',
          'The chains are the same size — as merger-maker, you decide which corporation survives.',
          legal.survivorOptions!,
          (c) => corpSize(state.board, c),
          (corp) => {
            this.dialogOpenFor = -1;
            this.ctrl.dispatch({ type: 'chooseSurvivor', corp });
          },
        );
        break;
      case 'chooseDefunctNext':
        this.dialogOpenFor = key;
        corpPicker(
          'Resolution order',
          'These defunct chains are tied in size — choose which one resolves first.',
          legal.defunctOptions!,
          (c) => state.merger?.preSizes[c] ?? 2,
          (corp) => {
            this.dialogOpenFor = -1;
            this.ctrl.dispatch({ type: 'chooseDefunctNext', corp });
          },
        );
        break;
      case 'disposeShares': {
        this.dialogOpenFor = key;
        const d = legal.disposal!;
        disposalDialog(
          {
            corp: d.corp,
            shares: d.shares,
            price: d.price,
            maxTrade: d.maxTrade,
            survivor: d.survivor,
            playerName: state.players[me]!.name,
          },
          (sell, trade) => {
            this.dialogOpenFor = -1;
            this.ctrl.dispatch({ type: 'disposeShares', sell, trade });
          },
        );
        break;
      }
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Event-driven animation & log
  // -------------------------------------------------------------------------

  private animateEvents(state: GameState, events: GameEvent[]): void {
    for (const ev of events) {
      const line = this.describe(state, ev);
      if (line) this.pushLog(line.text, line.cls);
      switch (ev.t) {
        case 'tilePlaced':
          this.animateCells([ev.tile], 'pop');
          break;
        case 'corpFounded': {
          this.animateCells(ev.tiles, 'flip');
          this.showBanner(`${corpInfo(ev.corp).name} founded!`, 'gold');
          break;
        }
        case 'corpGrew':
          this.animateCells(ev.tiles, 'cascade');
          break;
        case 'mergerStarted': {
          const names = ev.corps.map((c) => corpInfo(c).name).join(' × ');
          this.showBanner(`MERGER! ${names}`);
          break;
        }
        case 'mergerCompleted': {
          const cells = Object.entries(state.board)
            .filter(([, c]) => c === ev.survivor)
            .map(([t]) => t);
          this.animateCells(cells, 'cascade', 14);
          break;
        }
        case 'bonusesPaid':
        case 'finalBonuses':
          for (const pay of ev.payments) {
            if (pay.to !== 'phantom') this.floatMoney(pay.to, pay.amount);
          }
          break;
        case 'finalSale':
          this.floatMoney(ev.player, ev.proceeds);
          break;
        case 'sharesBought':
          this.flashMarket(Object.keys(ev.purchases) as CorpId[]);
          break;
        case 'endDeclared':
          this.showBanner('FINAL TURN — the end has been declared!', 'gold');
          break;
        default:
          break;
      }
    }
  }

  private describe(state: GameState, ev: GameEvent): { text: string; cls: string } | null {
    const name = (i: number) => state.players[i]?.name ?? `P${i}`;
    const corp = (c: CorpId) => corpInfo(c).name;
    switch (ev.t) {
      case 'turnStarted':
        return { text: `— ${name(ev.player)}'s turn —`, cls: '' };
      case 'tilePlaced':
        return { text: `${name(ev.player)} placed ${ev.tile}`, cls: '' };
      case 'placeSkipped':
        return { text: `${name(ev.player)} had no playable tile`, cls: '' };
      case 'handRedealt':
        return { text: `${name(ev.player)} redealt an unplayable hand`, cls: '' };
      case 'corpFounded':
        return {
          text: `${name(ev.player)} founded ${corp(ev.corp)} (${ev.tiles.length} tiles)`,
          cls: 'founded',
        };
      case 'mergerStarted':
        return {
          text: `${name(ev.mergerMaker)} triggered a merger: ${ev.corps.map(corp).join(' × ')}`,
          cls: 'merger',
        };
      case 'survivorChosen':
        return { text: `${corp(ev.corp)} survives the merger`, cls: 'merger' };
      case 'phantomDrew':
        return { text: `The stock market holds ${ev.shares} phantom shares of ${corp(ev.corp)}`, cls: '' };
      case 'bonusesPaid':
      case 'finalBonuses': {
        const parts = ev.payments
          .map((p) => `${p.to === 'phantom' ? 'the stock market' : name(p.to)} +${money(p.amount)}`)
          .join(', ');
        return parts ? { text: `${corp(ev.corp)} bonuses: ${parts}`, cls: 'money' } : null;
      }
      case 'sharesDisposed': {
        const bits = [
          ev.sold > 0 ? `sold ${ev.sold} (+${money(ev.proceeds)})` : '',
          ev.traded > 0 ? `traded ${ev.traded}→${ev.survivorSharesGained}` : '',
          ev.kept > 0 ? `kept ${ev.kept}` : '',
        ]
          .filter(Boolean)
          .join(', ');
        return { text: `${name(ev.player)} ${bits || 'held everything'} in ${corp(ev.corp)}`, cls: '' };
      }
      case 'sharesBought': {
        const parts = Object.entries(ev.purchases)
          .map(([c, q]) => `${q}× ${corp(c as CorpId)}`)
          .join(', ');
        return { text: `${name(ev.player)} bought ${parts} for ${money(ev.cost)}`, cls: 'money' };
      }
      case 'deadTilesExchanged':
        return { text: `${name(ev.player)} exchanged dead tiles: ${ev.tiles.join(', ')}`, cls: '' };
      case 'endDeclared':
        return { text: `${name(ev.player)} declared the end of the game!`, cls: 'merger' };
      case 'finalSale':
        return { text: `${name(ev.player)} liquidated holdings for ${money(ev.proceeds)}`, cls: 'money' };
      case 'gameEnded': {
        const w = ev.results.filter((r) => r.rank === 1).map((r) => r.name);
        return { text: `🏆 ${w.join(' & ')} win${w.length === 1 ? 's' : ''}!`, cls: 'money' };
      }
      default:
        return null;
    }
  }

  private pushLog(text: string, cls: string): void {
    const entry = document.createElement('div');
    entry.className = `log-entry ${cls}`;
    entry.textContent = text;
    this.logEl.prepend(entry);
    while (this.logEl.children.length > 80) this.logEl.lastChild?.remove();
  }

  private animateCells(tiles: readonly TileId[], anim: 'pop' | 'flip' | 'cascade', staggerMs = 30): void {
    tiles.forEach((tile, i) => {
      const cell = this.cells.get(tile);
      if (!cell) return;
      setTimeout(() => {
        cell.classList.remove('pop', 'flip', 'cascade');
        void cell.offsetWidth; // restart the animation
        cell.classList.add(anim);
      }, i * staggerMs);
    });
  }

  private showBanner(text: string, variant: '' | 'gold' = ''): void {
    const el = document.createElement('div');
    el.className = `banner ${variant}`;
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }

  private floatMoney(playerIdx: number, amount: number): void {
    const target = this.root.querySelector<HTMLElement>(`.player-row[data-player="${playerIdx}"]`);
    const rect = target?.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'money-float';
    el.textContent = `+${money(amount)}`;
    el.style.left = `${rect ? rect.left + 20 : window.innerWidth / 2}px`;
    el.style.top = `${rect ? rect.top : window.innerHeight / 2}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1700);
  }

  private flashMarket(corps: CorpId[]): void {
    for (const corp of corps) {
      const rowEl = this.root.querySelector(`#market tr[data-corp="${corp}"]`);
      rowEl?.classList.remove('flash');
      if (rowEl) void (rowEl as HTMLElement).offsetWidth;
      rowEl?.classList.add('flash');
    }
  }
}
