/**
 * Fire panel: E at a fire. Left, the fire: how long its wood lasts, the pot
 * place, what is cooking (with how far along) and what is ready. Right, the
 * things in your bag that burn or cook. Clicking a stack moves it across.
 * The game keeps running while it is open, so the bars move as you watch.
 * E/Esc closes and main re-locks the pointer (like the chest panel).
 */
import type { ActionBus } from '../core/actions';
import { canStew, DAY_LENGTH_SECONDS } from '../core/actions';
import type { InventorySlot } from '../core/GameState';
import type { ItemId } from '../survival/items';
import { COOKS, COOK_SLOTS, cookWait, FIRE_MAX_FUEL, FUEL_SECONDS, POTS } from '../survival/fire';
import { STRINGS } from '../i18n';

/** How often the open panel redraws its bars (seconds). */
const REDRAW = 0.25;

export class FirePanel {
  isOpen = false;
  onClose: (() => void) | null = null;
  /** Wood went on a fire that was out: it lights (main plays the sound). */
  onRelight: (() => void) | null = null;

  private fireId: string | null = null;
  private el: HTMLElement;
  private shape = '';
  private since = 0;

  /** For main to close the panel if the fire is taken down or destroyed. */
  get currentFireId(): string | null {
    return this.fireId;
  }

  constructor(private bus: ActionBus) {
    this.el = document.createElement('div');
    this.el.id = 'fire-panel';
    this.el.classList.add('hidden');
    document.body.appendChild(this.el);
    // pointerdown, not click: the rows are rebuilt when a stack moves, and a
    // rebuild between press and release would swallow a click.
    this.el.addEventListener('pointerdown', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      const fireId = this.fireId;
      if (!row || !fireId) return;
      const item = row.dataset.item as ItemId | undefined;
      const wasLit = (this.bus.state.world.fires[fireId]?.fuel ?? 0) > 0;
      switch (row.dataset.act) {
        case 'fuel': if (item) this.bus.dispatch({ type: 'FIRE_FUEL', fireId, itemId: item }); break;
        case 'put': if (item) this.bus.dispatch({ type: 'FIRE_PUT', fireId, itemId: item }); break;
        case 'cook': if (item) this.bus.dispatch({ type: 'FIRE_TAKE', fireId, part: 'cook', itemId: item }); break;
        case 'done': if (item) this.bus.dispatch({ type: 'FIRE_TAKE', fireId, part: 'done', itemId: item }); break;
        case 'pot': if (item) this.bus.dispatch({ type: 'FIRE_TAKE', fireId, part: 'pot', itemId: item }); break;
        case 'stew': this.bus.dispatch({ type: 'FIRE_STEW', fireId }); break;
      }
      if (!wasLit && (this.bus.state.world.fires[fireId]?.fuel ?? 0) > 0) this.onRelight?.();
      this.render();
    });
  }

  open(fireId: string): void {
    this.fireId = fireId;
    this.isOpen = true;
    this.shape = '';
    this.render();
    this.el.classList.remove('hidden');
    document.exitPointerLock();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.fireId = null;
    this.el.classList.add('hidden');
    this.onClose?.();
  }

  /** Per render frame while open: keep the bars moving. */
  update(dt: number): void {
    if (!this.isOpen) return;
    this.since += dt;
    if (this.since < REDRAW) return;
    this.since = 0;
    this.render();
  }

  /**
   * Rebuild the rows only when what is on the fire or in the bag changes
   * (so a click never lands on a row being replaced), and move the bars and
   * the time left in place every redraw.
   */
  private render(): void {
    const id = this.fireId;
    const state = this.bus.state;
    const fire = id ? state.world.fires[id] : undefined;
    if (!id || !fire) return;
    const cookfire = state.world.placedObjects.some((o) => o.id === id && o.type === 'cookfire');
    const room = FIRE_MAX_FUEL - fire.fuel;
    const shape = [
      fire.fuel > 0, fire.fuel < 60, cookfire, fire.pot, canStew(state, id),
      fire.cook.map((c) => `${c.itemId}${c.count}${cookWait(state, id, c)}`).join(),
      fire.done.map((d) => `${d.itemId}${d.count}`).join(),
      state.inventory.map((s) => `${s.itemId}${s.count}${(FUEL_SECONDS[s.itemId] ?? 0) > room}`).join(),
    ].join('|');
    if (shape !== this.shape) {
      this.shape = shape;
      this.el.innerHTML = this.build(id, cookfire);
    }
    this.fill(id);
  }

  /** The moving parts: time left, the wood bar, and each cooking bar. */
  private fill(id: string): void {
    const fire = this.bus.state.world.fires[id];
    if (!fire) return;
    const F = STRINGS.fire;
    const status = this.el.querySelector<HTMLElement>('.fire-status');
    if (status) {
      status.textContent = fire.fuel <= 0 ? F.out
        : (fire.fuel < 60 ? F.low : F.burning).replace('{time}', gameTime(fire.fuel));
    }
    const fuel = this.el.querySelector<HTMLElement>('.fire-fuel i');
    if (fuel) fuel.style.width = `${Math.round((fire.fuel / FIRE_MAX_FUEL) * 100)}%`;
    for (const c of fire.cook) {
      const row = this.el.querySelector<HTMLElement>(`.fire-cook[data-item="${c.itemId}"]`);
      const rule = COOKS[c.itemId];
      if (!row || !rule) continue;
      const pct = `${Math.min(100, Math.round((c.progress / rule.seconds) * 100))}%`;
      const label = row.querySelector<HTMLElement>('.fire-pct');
      if (label) label.textContent = pct;
      const bar = row.querySelector<HTMLElement>('.fire-bar i');
      if (bar) bar.style.width = pct;
    }
  }

  private build(id: string, cookfire: boolean): string {
    const state = this.bus.state;
    const fire = state.world.fires[id]!;
    const F = STRINGS.fire;
    const name = (i: ItemId) => STRINGS.items[i];

    const pot = cookfire
      ? `<div class="chest-empty">${F.potBuiltIn}</div>`
      : fire.pot
        ? `<div class="chest-row" data-act="pot" data-item="${fire.pot}"><span>${name(fire.pot)}</span><span>×1</span></div>`
        : `<div class="chest-empty">${F.potNone}</div>`;

    const cooking = fire.cook.length
      ? fire.cook.map((c) => {
          const rule = COOKS[c.itemId];
          const wait = cookWait(state, id, c);
          const note = wait === 'fire' ? F.waitFire : wait === 'pot' ? F.waitPot : wait === 'full' ? F.waitFull : '';
          return `
            <div class="chest-row fire-cook" data-act="cook" data-item="${c.itemId}">
              <span>${name(c.itemId)} ×${c.count}${rule ? ` → ${name(rule.into)}` : ''}</span><span class="fire-pct"></span>
              <div class="fire-bar"><i></i></div>
              ${note ? `<div class="fire-note">${note}</div>` : ''}
            </div>`;
        }).join('')
      : `<div class="chest-empty">${F.cookingNone}</div>`;

    const ready = fire.done.length
      ? fire.done.map((d) => this.row('done', d)).join('')
      : `<div class="chest-empty">${F.readyNone}</div>`;

    const stew = canStew(state, id) ? `<div class="fire-button" data-act="stew">${F.stew}</div>` : '';

    // The bag: only what this fire can use, each with what a click does.
    const room = FIRE_MAX_FUEL - fire.fuel;
    const bag = state.inventory
      .map((s) => {
        const wood = FUEL_SECONDS[s.itemId];
        if (wood) {
          const full = room < wood;
          return `
            <div class="chest-row${full ? ' fire-off' : ''}" ${full ? '' : `data-act="fuel" data-item="${s.itemId}"`}>
              <span>${name(s.itemId)} ×${s.count}</span><span>${full ? F.full : F.burn}</span>
            </div>`;
        }
        if (POTS.includes(s.itemId) && !cookfire && !fire.pot) {
          return `
            <div class="chest-row" data-act="put" data-item="${s.itemId}">
              <span>${name(s.itemId)} ×${s.count}</span><span>${F.usePot}</span>
            </div>`;
        }
        if (COOKS[s.itemId]) {
          // All three cooking places taken: shown, but greyed, so it is clear why.
          const room = fire.cook.length < COOK_SLOTS || fire.cook.some((c) => c.itemId === s.itemId);
          return `
            <div class="chest-row${room ? '' : ' fire-off'}" ${room ? `data-act="put" data-item="${s.itemId}"` : ''}>
              <span>${name(s.itemId)} ×${s.count}</span><span>${room ? F.cook : F.noRoom}</span>
            </div>`;
        }
        return '';
      })
      .join('');

    return `
      <div class="chest-cols">
        <div class="chest-col">
          <h3>${cookfire ? F.cookfire : F.campfire}</h3>
          <div class="fire-status${fire.fuel > 0 ? '' : ' fire-out'}"></div>
          <div class="fire-bar fire-fuel"><i></i></div>
          <h4>${F.pot}</h4>
          ${pot}
          <h4>${F.cooking} <small>${fire.cook.length}/${COOK_SLOTS}</small></h4>
          ${cooking}
          <h4>${F.ready}</h4>
          ${ready}
          ${stew}
        </div>
        <div class="chest-col">
          <h3>${F.bag}</h3>
          ${bag || `<div class="chest-empty">${F.bagNone}</div>`}
        </div>
      </div>
      <div class="menu-hint">${F.hint}</div>`;
  }

  private row(act: string, s: InventorySlot): string {
    return `
      <div class="chest-row" data-act="${act}" data-item="${s.itemId}">
        <span>${STRINGS.items[s.itemId]}</span><span>×${s.count}</span>
      </div>`;
  }
}

/** Real seconds of burning as game time on the clock: "2 h 30 min" or "40 min". */
function gameTime(seconds: number): string {
  const minutes = Math.max(1, Math.round((seconds / DAY_LENGTH_SECONDS) * 24 * 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0
    ? STRINGS.fire.hours.replace('{h}', String(h)).replace('{m}', String(m))
    : STRINGS.fire.minutes.replace('{m}', String(m));
}
