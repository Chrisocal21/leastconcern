/**
 * HUD overlay: crosshair, stats bars, 8-slot hotbar, interaction prompt,
 * in-game clock, dev stats (FPS/backend), and the pause menu shown whenever
 * pointer lock is released.
 *
 * The whole overlay is built from `template()` so a language change can
 * rebuild it in place (`applyLocale`) — the notebook, help and pause screens
 * bake their strings into markup once rather than re-rendering per frame.
 * Everything the per-frame `update()` touches is cached in `bind()`: the HUD
 * runs at display rate, so it must never walk the DOM to find an element.
 */
import type { GameState } from '../core/GameState';
import { HOTBAR_SLOTS, isNight } from '../core/GameState';
import { xpForNextLevel, MAX_LEVEL } from '../survival/quests';
import { getHotbarStacks } from '../survival/crafting';
import type { InteractionTarget } from '../player/interaction';
import type { PlacementHudInfo } from '../building/placement';
import { BUILD_DEFS, buildDefFor, type BuildType } from '../building/pieces';
import { canAfford, countItem } from '../survival/crafting';
import { ITEM_DEFS, armorDamageFactor, WEAPON_DAMAGE, BARE_HANDS_DAMAGE, isBow } from '../survival/items';
import { AUTOSAVE_SLOT, listSaves } from '../save/persistence';
import { STRINGS, localeTag, onLocaleChange } from '../i18n';
import { icon } from './icons';

const STAT_KEYS = ['health', 'hunger', 'thirst', 'energy'] as const;
const CHIP_KEYS = ['regen', 'injured', 'hungry', 'thirsty', 'tired', 'wet', 'fire', 'armor'] as const;
/** Chip icon names (see icons.ts). */
const CHIP_ICONS: Record<string, string> = {
  regen: 'health', injured: 'warn', hungry: 'food', thirsty: 'water', tired: 'energy', wet: 'water', fire: 'fire', armor: 'shield',
};
const STAT_ICONS: Record<string, string> = { health: 'health', hunger: 'food', thirst: 'water', energy: 'energy' };
/** At or below this a stat is LOW, and at or below CRIT it is critical. */
const LOW = 25;
const CRIT = 10;
type ChipKey = (typeof CHIP_KEYS)[number];

export class Hud {
  onResume: (() => void) | null = null;
  /** Set by main after each render: live renderer stats for the dev line. */
  perf: { calls: number; triangles: number } | null = null;
  /** Pause menu asks main to show (docked beside it) or hide the settings panel. */
  onSettings: ((open: boolean) => void) | null = null;
  onMainMenu: (() => void) | null = null;
  onSaveSlot: ((slot: number) => void) | null = null;
  onLoadSlot: ((slot: number) => void) | null = null;
  onDeleteSlot: ((slot: number) => void) | null = null;
  onNewGame: (() => void) | null = null;

  private hudEl: HTMLElement;
  // Cached in bind() so the per-frame HUD update never re-walks the DOM.
  private devStats!: HTMLElement;
  private navText!: HTMLElement;
  private navIcon!: HTMLElement;
  private navCaret!: HTMLElement;
  private itemName!: HTMLElement;
  private itemNameTimer = 0;
  private equipEl!: HTMLElement;
  private equipIcon!: HTMLElement;
  private equipName!: HTMLElement;
  private equipSub!: HTMLElement;
  private lastEquipKey = '';
  private lastNav = '';
  private lastHeading = -1;
  /** A place the compass points to (the current story goal), or null. */
  navTarget: { x: number; z: number } | null = null;
  private navMarker!: HTMLElement;
  private lastHotItems: Array<string | null> = [];
  private lastEquipped: string | null = null;
  private lastVal: Record<string, number> = {};
  private statRows = new Map<string, { row: HTMLElement; lag: SVGElement; val: HTMLElement }>();
  private devVisible = false;
  private pauseMenu!: HTMLElement;
  /** Standing in the rain in the open (set by main from the weather). */
  wet = false;
  /** Which pause submenu is open on the right ('' = none). */
  private pmPanel = '';
  /** Last day and clock seen, for the pause status line (kept across rebuilds). */
  private lastDay = 0;
  private lastClock = '';
  private lastLevel = 1;
  private buildMenu!: HTMLElement;
  private helpMenu!: HTMLElement;
  private prompt!: HTMLElement;
  private toast!: HTMLElement;
  private saveRows!: HTMLElement;
  private pickupFeed!: HTMLElement;
  private damageVignette!: HTMLElement;
  private sleepFadeEl!: HTMLElement;
  private levelNum!: HTMLElement;
  private xpFill!: HTMLElement;
  private statFills = new Map<string, SVGElement>();
  private chips = new Map<ChipKey, HTMLElement>();
  private hotbarSlots: HTMLElement[] = [];
  private hotbarIcons: HTMLElement[] = [];
  private hotbarCounts: HTMLElement[] = [];
  private compassLabels: HTMLElement[] = [];
  private buildRows: { el: HTMLElement; type: string }[] = [];
  /** Last string written to #prompt — skips a DOM write on unchanged frames. */
  private lastPromptText = '';
  private frames = 0;
  private fpsTimer = 0;
  /** Always-on fps next to the day and level, for play-testers. */
  private fpsText!: HTMLElement;
  private toastTimer = 0;
  private backend: string;

  constructor(root: HTMLElement, backend: string) {
    this.backend = backend;
    this.hudEl = document.createElement('div');
    this.hudEl.id = 'hud';
    root.appendChild(this.hudEl);
    this.build();
    onLocaleChange(() => this.applyLocale());
    window.addEventListener('keydown', (e) => this.onPauseKey(e));
  }

  /** Rebuild the markup in the active language, preserving what was open. */
  private applyLocale(): void {
    const paused = !this.pauseMenu.classList.contains('hidden');
    const helpOpen = this.helpOpen;
    const panel = this.pmPanel;
    this.build();
    this.pauseMenu.classList.toggle('hidden', !paused);
    this.helpMenu.classList.toggle('hidden', !helpOpen);
    if (paused) {
      this.refreshSaves();
      this.refreshPauseStatus();
      // Menus rebuilds the settings panel itself, so only restore the look here.
      this.setPanel(panel, false);
    }
    // The prompt is dirty-checked; force the next frame to repaint it.
    this.lastPromptText = '';
    this.toastTimer = 0;
  }

  private build(): void {
    this.hudEl.innerHTML = this.template();
    this.bind();
  }

  private template(): string {
    return `
      <div id="crosshair"></div>
      <div id="dev-stats" class="hidden"></div>
      <div id="nav">
        <div id="nav-mods"></div>
        <div id="nav-compass" class="nav-mod">
        <div id="nav-caret"></div>
        <div id="nav-tape">${Array.from({ length: 24 }, (_, i) => i * 15)
          .map((deg) => deg % 45 === 0
            ? `<span class="nt-label" data-deg="${deg}">${STRINGS.compass[deg / 45]}</span>`
            : `<span class="nt-tick" data-deg="${deg}"></span>`)
          .join('')}<span id="nav-marker" class="nt-label nt-marker"></span></div>
        </div>
      </div>
      <div id="prompt"></div>
      <div id="toast"></div>
      <div id="sleep-fade"></div>
      <div id="damage-vignette"></div>
      <div id="pickup-feed"></div>
      <div id="vitals">
        <div id="v-rings">
          ${STAT_KEYS.map(
            (key) => `
            <div class="v-row v-${key}" data-row="${key}" title="${STRINGS.stats[key]}">
              <svg class="v-ring" viewBox="0 0 44 44" aria-hidden="true">
                <circle class="v-track" cx="22" cy="22" r="19.5" pathLength="100"/>
                <circle class="v-lag" cx="22" cy="22" r="19.5" pathLength="100"/>
                <circle class="v-fill" data-stat="${key}" cx="22" cy="22" r="19.5" pathLength="100"/>
              </svg>
              ${icon(STAT_ICONS[key], 'ic v-icon')}
              <span class="v-label">${STRINGS.stats[key]}</span>
              <span class="v-val"></span>
            </div>`,
          ).join('')}
          <div id="v-conditions">
            ${CHIP_KEYS.map((k) => `<span class="v-chip" data-chip="${k}">${icon(CHIP_ICONS[k])}<span>${STRINGS.chips[k]}</span></span>`).join('')}
          </div>
        </div>
        <div id="v-info">
          <span id="nav-info"><span id="nav-icon"></span><span id="nav-text"></span></span>
          <span id="v-level"><span class="v-level-text">${STRINGS.hud.level} <b id="level-num">1</b></span><span id="xp-mini"><span id="xp-mini-fill"></span></span></span>
          <span id="v-fps" class="v-level-text">— fps</span>
        </div>
      </div>
      <div id="equip" class="hidden"><span class="eq-icon"></span><div class="eq-text"><span class="eq-name"></span><span class="eq-sub"></span></div></div>
      <div id="item-name"></div>
      <div id="hotbar">
        ${Array.from({ length: HOTBAR_SLOTS }, (_, i) => `
          <div class="hotbar-slot"><span class="slot-key">${i + 1}</span><span class="slot-icon"></span><span class="slot-count"></span></div>`).join('')}
      </div>
      <div id="build-menu" class="hidden">
        <h2>${STRINGS.build.title}</h2>
        <div class="nb-pages">
          <div class="nb-page">
            <h3>${STRINGS.build.buildsPage}</h3>
            <div id="build-rows">
              ${BUILD_DEFS.map(
                (d, i) => `
                <div class="build-row" data-type="${d.type}">
                  <kbd>${i + 1}</kbd>
                  <span class="b-name">${STRINGS.build.pieces[d.type]}</span>
                  <span class="b-cost">${d.cost.map((c) => `${c.count}× ${STRINGS.items[c.itemId]}`).join(', ')}</span>
                </div>`,
              ).join('')}
            </div>
            <div class="menu-hint">${STRINGS.build.stairsHint}</div>
          </div>
          <div class="nb-page">
            <h3>${STRINGS.build.recipesPage}</h3>
            <div class="nb-recipes"><div class="menu-hint">${STRINGS.knowledge.recipes_pointer}</div></div>
            <div class="menu-hint">${STRINGS.build.recipesHint}</div>
          </div>
        </div>
        <div class="menu-hint nb-close">${STRINGS.build.menuHint}</div>
      </div>
      <div id="help-menu" class="hidden">
        <h2>${STRINGS.help.title}</h2>
        <h3>${STRINGS.help.recipes}</h3>
        <div class="help-lines"><div>${STRINGS.knowledge.recipes_pointer}</div></div>
        <h3>${STRINGS.help.building}</h3>
        <div class="help-grid">
          ${BUILD_DEFS.map(
            (d) => `
            <span>${STRINGS.build.pieces[d.type]}</span>
            <span>${d.cost.map((c) => `${c.count}× ${STRINGS.items[c.itemId]}`).join(' + ')}</span>`,
          ).join('')}
        </div>
        <h3>${STRINGS.help.sources}</h3>
        <div class="help-lines">
          ${STRINGS.help.sourceLines.map((l) => `<div>${l}</div>`).join('')}
        </div>
        <div class="menu-hint">${STRINGS.help.closeHint}</div>
      </div>
      <div id="pause-menu">
        <div class="pm-side">
          <p class="pm-kicker">Least Concern</p>
          <h1>${STRINGS.paused}</h1>
          <p class="pm-status" id="pm-status"></p>
          <nav class="pm-menu">
            <button data-pm="resume">${STRINGS.resume}</button>
            <button data-pm="saves">${STRINGS.pause.saves}</button>
            <button data-pm="controls">${STRINGS.pause.controls}</button>
            <button data-pm="settings">${STRINGS.menu.settings}</button>
            <button data-pm="mods">${STRINGS.pause.mods}<em>${STRINGS.pause.soon}</em></button>
            <button data-pm="mainmenu">${STRINGS.menu.mainMenu}</button>
          </nav>
          <p class="pm-hint"><kbd>&uarr;</kbd><kbd>&darr;</kbd> ${STRINGS.pause.hintMove} <kbd>Esc</kbd> ${STRINGS.pause.hintBack}</p>
        </div>
        <section class="pm-panel" data-panel="saves">
          <h2>${STRINGS.pause.saves}</h2>
          <div id="save-rows"></div>
          <button id="new-game-btn">${STRINGS.saves.newGame}</button>
        </section>
        <section class="pm-panel" data-panel="controls">
          <h2>${STRINGS.pause.controls}</h2>
          <div class="pm-controls">${this.controlGroups()}</div>
        </section>
        <section class="pm-panel" data-panel="mods">
          <h2>${STRINGS.pause.mods}</h2>
          <p class="pm-soon">${STRINGS.pause.soon}</p>
          <p class="pm-body">${STRINGS.pause.modsBody}</p>
        </section>
      </div>`;
  }

  private bind(): void {
    const hud = this.hudEl;
    this.devStats = hud.querySelector('#dev-stats')!;
    this.navText = hud.querySelector('#nav-text')!;
    this.navIcon = hud.querySelector('#nav-icon')!;
    this.fpsText = hud.querySelector('#v-fps')!;
    this.itemName = hud.querySelector('#item-name')!;
    this.equipEl = hud.querySelector('#equip')!;
    this.equipIcon = hud.querySelector('.eq-icon')!;
    this.equipName = hud.querySelector('.eq-name')!;
    this.equipSub = hud.querySelector('.eq-sub')!;
    this.lastEquipKey = '';
    this.navCaret = hud.querySelector('#nav-caret')!;
    this.navCaret.innerHTML = '<svg viewBox="0 0 12 8" width="12" height="8"><path d="M1 1l5 5 5-5z" fill="currentColor"/></svg>';
    this.lastNav = '';
    this.lastHeading = -1;
    this.lastHotItems = [];
    this.lastEquipped = null;
    this.lastVal = {};
    this.pauseMenu = hud.querySelector('#pause-menu')!;
    this.buildMenu = hud.querySelector('#build-menu')!;
    this.helpMenu = hud.querySelector('#help-menu')!;
    this.prompt = hud.querySelector('#prompt')!;
    this.toast = hud.querySelector('#toast')!;
    this.saveRows = hud.querySelector('#save-rows')!;
    this.pickupFeed = hud.querySelector('#pickup-feed')!;
    this.damageVignette = hud.querySelector('#damage-vignette')!;
    this.sleepFadeEl = hud.querySelector('#sleep-fade')!;
    this.levelNum = hud.querySelector('#level-num')!;
    this.xpFill = hud.querySelector('#xp-mini-fill')!;

    this.statFills.clear();
    this.statRows.clear();
    for (const el of hud.querySelectorAll<SVGElement>('.v-fill')) {
      const row = el.closest<HTMLElement>('.v-row')!;
      this.statFills.set(el.dataset.stat!, el);
      this.statRows.set(el.dataset.stat!, {
        row, lag: row.querySelector<SVGElement>('.v-lag')!, val: row.querySelector<HTMLElement>('.v-val')!,
      });
    }
    this.chips.clear();
    for (const el of hud.querySelectorAll<HTMLElement>('.v-chip')) {
      this.chips.set(el.dataset.chip as ChipKey, el);
    }
    this.hotbarSlots = [...hud.querySelectorAll<HTMLElement>('.hotbar-slot')];
    this.hotbarIcons = this.hotbarSlots.map((s) => s.querySelector<HTMLElement>('.slot-icon')!);
    this.hotbarCounts = this.hotbarSlots.map((s) => s.querySelector<HTMLElement>('.slot-count')!);
    this.compassLabels = [...hud.querySelectorAll<HTMLElement>('#nav-tape [data-deg]')];
    this.navMarker = hud.querySelector('#nav-marker')!;
    this.buildRows = [...hud.querySelectorAll<HTMLElement>('.build-row')].map((el) => ({
      el,
      type: el.dataset.type!,
    }));
    this.devStats.textContent = `— fps · ${this.backend}`;
    this.devStats.classList.toggle('hidden', !this.devVisible);

    this.pmPanel = '';
    hud.querySelector('.pm-menu')!.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('button[data-pm]');
      if (!btn) return;
      const id = btn.dataset.pm!;
      if (id === 'resume') this.onResume?.();
      else if (id === 'mainmenu') this.onMainMenu?.();
      else this.setPanel(this.pmPanel === id ? '' : id); // a second click closes it
    });
    hud.querySelector('#new-game-btn')!.addEventListener('click', () => this.onNewGame?.());
    this.saveRows.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('button[data-act]');
      if (!btn) return;
      const slot = Number(btn.closest<HTMLElement>('.save-row')!.dataset.slot);
      if (btn.dataset.act === 'save') this.onSaveSlot?.(slot);
      else if (btn.dataset.act === 'load') this.onLoadSlot?.(slot);
      else if (btn.dataset.act === 'del') this.onDeleteSlot?.(slot);
    });
  }

  setPaused(paused: boolean): void {
    this.pauseMenu.classList.toggle('hidden', !paused);
    if (paused) {
      this.refreshSaves();
      this.refreshPauseStatus();
    } else {
      this.setPanel('');
    }
  }

  /** The settings panel was closed from its own button. */
  settingsClosed(): void {
    if (this.pmPanel === 'settings') this.setPanel('', false);
  }

  /** Open one pause submenu on the right, or none. Settings lives in menus.ts. */
  private setPanel(id: string, notify = true): void {
    if (notify && this.pmPanel === 'settings' && id !== 'settings') this.onSettings?.(false);
    this.pmPanel = id;
    for (const el of this.pauseMenu.querySelectorAll<HTMLElement>('.pm-panel')) {
      el.classList.toggle('open', el.dataset.panel === id);
    }
    for (const b of this.pauseMenu.querySelectorAll<HTMLElement>('.pm-menu button')) {
      b.classList.toggle('active', b.dataset.pm === id);
    }
    if (notify && id === 'settings') this.onSettings?.(true);
  }

  /** Arrows move through the pause menu; Esc closes the open submenu. */
  private onPauseKey(e: KeyboardEvent): void {
    if (this.pauseMenu.classList.contains('hidden')) return;
    if (e.code === 'Escape') {
      if (this.pmPanel) {
        e.preventDefault();
        this.setPanel('');
      }
      return;
    }
    if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
    if ((e.target as HTMLElement)?.tagName === 'SELECT' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
    e.preventDefault();
    const items = [...this.pauseMenu.querySelectorAll<HTMLButtonElement>('.pm-menu button')];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = e.code === 'ArrowDown' ? 1 : -1;
    const next = at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length;
    items[next]?.focus();
  }

  /** Day, time and level under the PAUSED title. */
  private refreshPauseStatus(): void {
    const status = this.pauseMenu.querySelector('#pm-status')!;
    status.textContent =
      `${STRINGS.day} ${this.lastDay} · ${this.lastClock} · ${STRINGS.pause.level} ${this.lastLevel}`;
  }

  /** The controls list, split into small groups with key caps. */
  private controlGroups(): string {
    const groups: Array<[string, number[]]> = [
      [STRINGS.pause.groups.move, [0, 1, 2, 17, 3]],
      [STRINGS.pause.groups.act, [4, 5, 8, 9]],
      [STRINGS.pause.groups.menus, [6, 7, 10, 11, 12, 13]],
      [STRINGS.pause.groups.dev, [14, 15, 16]],
    ];
    return groups
      .map(([title, rows]) => {
        const keys = rows
          .map((i) => STRINGS.controls[i])
          .filter(Boolean)
          .concat(title === STRINGS.pause.groups.menus ? [['M', STRINGS.brochure.control]] : [])
          .map(([key, label]) => `<div class="pm-key"><kbd>${key}</kbd><span>${label}</span></div>`)
          .join('');
        return `<div class="pm-group"><h3>${title}</h3>${keys}</div>`;
      })
      .join('');
  }

  refreshSaves(): void {
    const tag = localeTag();
    this.saveRows.innerHTML = listSaves()
      .map((meta, i) => {
        const slot = i + 1;
        const auto = slot === AUTOSAVE_SLOT ? `<i>${STRINGS.saves.autoLabel}</i>` : '';
        const label = meta
          ? `${STRINGS.saves.day} ${meta.day} · ${meta.savedAt ? new Date(meta.savedAt).toLocaleString(tag) : ''}`
          : STRINGS.saves.empty;
        return `
          <div class="save-row${meta ? '' : ' empty'}" data-slot="${slot}">
            <span class="save-info"><b>${STRINGS.saves.slot} ${slot}${auto}</b><span>${label}</span></span>
            <span class="save-actions">
              <button data-act="save">${STRINGS.saves.save}</button>
              <button data-act="load" ${meta ? '' : 'disabled'}>${STRINGS.saves.load}</button>
              <button data-act="del" ${meta ? '' : 'disabled'}>${STRINGS.saves.del}</button>
            </span>
          </div>`;
      })
      .join('');
  }

  /** Transient center-screen message (death, warnings). */
  showToast(text: string): void {
    this.toast.textContent = text;
    this.toastTimer = 4;
  }

  /** F4: show or hide the speed readout (fps, draw calls, triangles). */
  toggleDevStats(): void {
    this.devVisible = !this.devVisible;
    this.devStats.classList.toggle('hidden', !this.devVisible);
  }

  /** H toggles the recipes/materials help overlay. */
  toggleHelp(): void {
    this.helpMenu.classList.toggle('hidden');
  }

  get helpOpen(): boolean {
    return !this.helpMenu.classList.contains('hidden');
  }

  closeHelp(): void {
    this.helpMenu.classList.add('hidden');
  }

  private lastPickup: { itemId: string; count: number; el: HTMLElement; at: number } | null = null;

  /** "+2 Stone" feed above the hotbar — rapid same-item gains merge into one line. */
  pushPickup(itemId: string, label: string, count: number): void {
    const now = performance.now();
    if (this.lastPickup && this.lastPickup.itemId === itemId && now - this.lastPickup.at < 1800 && this.lastPickup.el.isConnected) {
      this.lastPickup.count += count;
      this.lastPickup.at = now;
      this.lastPickup.el.textContent = `+${this.lastPickup.count} ${label}`;
      this.lastPickup.el.classList.remove('pickup-entry');
      void this.lastPickup.el.offsetWidth; // restart the fade animation
      this.lastPickup.el.classList.add('pickup-entry');
      return;
    }
    const el = document.createElement('div');
    el.className = 'pickup-entry';
    el.textContent = `+${count} ${label}`;
    this.pickupFeed.appendChild(el);
    this.lastPickup = { itemId, count, el, at: now };
    while (this.pickupFeed.children.length > 5) this.pickupFeed.firstChild!.remove();
    setTimeout(() => el.remove(), 2600);
  }

  /** Red edge flash when the player takes a hit. */
  damageFlash(): void {
    const el = this.damageVignette;
    el.classList.remove('active');
    // restart the CSS animation
    void el.offsetWidth;
    el.classList.add('active');
  }

  /** Quick black fade for sleeping through the night. */
  sleepFade(): void {
    const el = this.sleepFadeEl;
    el.classList.add('active');
    setTimeout(() => el.classList.remove('active'), 900);
  }

  update(
    renderDt: number,
    clockText: string,
    state: GameState,
    target: InteractionTarget,
    canSleep = false,
    placement: PlacementHudInfo | null = null,
    nearFire = false,
  ): void {
    this.frames++;
    this.fpsTimer += renderDt;
    if (this.fpsTimer >= 0.5) {
      const fps = Math.round(this.frames / this.fpsTimer);
      const ms = ((this.fpsTimer / this.frames) * 1000).toFixed(1);
      this.frames = 0;
      this.fpsTimer = 0;
      this.fpsText.textContent = `${fps} fps`;
      if (this.devVisible) {
        let line = `${fps} fps · ${ms}ms · ${this.backend}`;
        if (this.perf) {
          line += ` · ${this.perf.calls} calls · ${Math.round(this.perf.triangles / 1000)}k tris`;
        }
        this.devStats.textContent = line;
      }
    }
    const night = isNight(state);
    this.damageVignette.classList.toggle('low', state.survival.health < 20);
    this.lastDay = state.day;
    this.lastClock = clockText;
    const navKey = `${night ? 'n' : 'd'}|${state.day}|${clockText}`;
    if (navKey !== this.lastNav) {
      this.lastNav = navKey;
      this.navIcon.innerHTML = icon(night ? 'moon' : 'sun');
      this.navText.textContent = `${STRINGS.day} ${state.day} · ${clockText}`;
    }
    this.renderCompass(state.player.yaw);
    this.renderMarker(state.player.yaw, state.player.pos[0], state.player.pos[2]);
    this.renderChips(state, night, nearFire);
    this.renderLevel(state);

    for (const key of STAT_KEYS) {
      const value = Math.round(state.survival[key]);
      if (value === this.lastVal[key]) continue; // only touch the DOM when the number changed
      this.lastVal[key] = value;
      const r = this.statRows.get(key)!;
      // Rings use pathLength 100, so the offset is simply the missing percent.
      this.statFills.get(key)!.style.strokeDashoffset = String(100 - value);
      r.lag.style.strokeDashoffset = String(100 - value);
      r.val.textContent = String(value);
      r.row.dataset.state = value <= CRIT ? 'crit' : value <= LOW ? 'low' : '';
    }

    const hotbar = getHotbarStacks(state);
    for (let i = 0; i < this.hotbarSlots.length; i++) {
      const slotEl = this.hotbarSlots[i];
      const slot = hotbar[i];
      slotEl.classList.toggle('filled', !!slot);
      slotEl.classList.toggle('consumable', !!slot && !!ITEM_DEFS[slot.itemId].consumable);
      slotEl.classList.toggle('equipped', !!slot && slot.itemId === state.player.equippedWeapon);
      const id = slot ? slot.itemId : null;
      if (id !== this.lastHotItems[i]) {
        this.lastHotItems[i] = id;
        this.hotbarIcons[i].innerHTML = id ? icon(id) : '';
      }
      this.hotbarCounts[i].textContent = slot && slot.count > 1 ? String(slot.count) : '';
    }
    // Show the equipped item's name briefly when it changes.
    const eq = state.player.equippedWeapon;
    if (eq !== this.lastEquipped) {
      this.lastEquipped = eq;
      if (eq) {
        this.itemName.textContent = STRINGS.items[eq];
        this.itemName.classList.add('show');
        this.itemNameTimer = 1.6;
      }
    }
    if (this.itemNameTimer > 0) {
      this.itemNameTimer -= renderDt;
      if (this.itemNameTimer <= 0) this.itemName.classList.remove('show');
    }

    this.renderEquip(state);

    const promptText = this.promptText(target, canSleep, placement, state);
    if (promptText !== this.lastPromptText) {
      // "E — Harvest" becomes a key chip plus the action.
      const m = /^(E(?:\/\S+)?) — (.*)$/.exec(promptText);
      this.prompt.innerHTML = m ? `<kbd>${m[1]}</kbd><span>${m[2]}</span>` : '';
      if (!m) this.prompt.textContent = promptText;
      this.lastPromptText = promptText;
    }
    this.updateBuildMenu(placement?.kind === 'menu', state);

    if (this.toastTimer > 0) {
      this.toastTimer -= renderDt;
      this.toast.style.opacity = String(Math.min(1, this.toastTimer / 1.5));
    }
  }

  /** Bottom-right panel: only shows while something is held. */
  private renderEquip(state: GameState): void {
    const eq = state.player.equippedWeapon;
    const arrows = isBow(eq) ? countItem(state, 'arrow') + countItem(state, 'arrow_sport') : 0;
    const key = `${eq}|${arrows}`;
    if (key === this.lastEquipKey) return;
    this.lastEquipKey = key;
    this.equipEl.classList.toggle('hidden', !eq);
    if (!eq) return;
    this.equipIcon.innerHTML = icon(eq);
    this.equipName.textContent = STRINGS.items[eq];
    let sub = '';
    if (isBow(eq)) sub = `${STRINGS.prompts.arrows} ${arrows}`;
    else {
      const w = WEAPON_DAMAGE.find((d) => d.itemId === eq);
      if (w) sub = `${STRINGS.hud.damage} ${w.damage}`;
      else if (eq === 'torch') sub = STRINGS.hud.light;
      else sub = `${STRINGS.hud.damage} ${BARE_HANDS_DAMAGE}`;
    }
    this.equipSub.textContent = sub;
    this.equipSub.classList.toggle('warn', isBow(eq) && arrows === 0);
  }

  /** The story marker on the compass tape: a small diamond, no distance. */
  private renderMarker(yaw: number, px: number, pz: number): void {
    const t = this.navTarget;
    if (!t || Math.hypot(t.x - px, t.z - pz) < 8) {
      this.navMarker.style.opacity = '0';
      return;
    }
    const heading = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    const targetYaw = Math.atan2(-(t.x - px), -(t.z - pz));
    const bearing = (((-targetYaw * 180) / Math.PI) % 360 + 360) % 360;
    const rel = ((bearing - heading + 540) % 360) - 180;
    // Off the tape: pin to the nearest edge so the player knows which way to turn.
    const shown = Math.max(-46, Math.min(46, rel));
    this.navMarker.style.transform = `translateX(${shown * 2}px)`;
    this.navMarker.style.opacity = Math.abs(rel) > 46 ? '0.45' : '1';
  }

  /** Sliding cardinal tape driven by the player's heading. */
  private renderCompass(yaw: number): void {
    const heading = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    // Skip the work unless the heading moved by at least a quarter of a degree.
    if (Math.abs(heading - this.lastHeading) < 0.25) return;
    this.lastHeading = heading;
    const pxPerDeg = 2;
    for (const el of this.compassLabels) {
      const deg = Number(el.dataset.deg);
      const rel = ((deg - heading + 540) % 360) - 180; // -180..180
      el.style.transform = `translateX(${rel * pxPerDeg}px)`;
      // Only a cone ahead of the player shows (about 45 degrees each way).
      el.style.opacity = Math.abs(rel) > 48 ? '0' : String(Math.min(1, 1.15 - Math.abs(rel) / 55));
    }
  }

  /** Status/buff chips: light up only when relevant. */
  private renderChips(state: GameState, _night: boolean, nearFire: boolean): void {
    const s = state.survival;
    const set = (key: ChipKey, on: boolean, critical = false) => {
      const el = this.chips.get(key)!;
      el.classList.toggle('active', on);
      el.classList.toggle('critical', on && critical);
    };
    set('regen', s.hunger > 60 && s.thirst > 60 && s.health < 100);
    set('injured', s.health < LOW, s.health < CRIT);
    set('hungry', s.hunger < 20, s.hunger <= 0);
    set('thirsty', s.thirst < 20, s.thirst <= 0);
    set('tired', s.energy < 10, s.energy <= 2);
    set('fire', nearFire);
    set('wet', this.wet);
    set('armor', armorDamageFactor(state.inventory) < 1);
  }

  private renderLevel(state: GameState): void {
    const p = state.progress;
    this.lastLevel = p.level;
    this.levelNum.textContent = String(p.level);
    const next = p.level >= MAX_LEVEL ? null : xpForNextLevel(p.level);
    this.xpFill.style.width = next ? `${Math.min(100, (p.xp / next) * 100)}%` : '100%';
  }

  private updateBuildMenu(open: boolean, state: GameState): void {
    this.buildMenu.classList.toggle('hidden', !open);
    if (!open) return;
    for (const row of this.buildRows) {
      const def = BUILD_DEFS.find((d) => d.type === row.type)!;
      row.el.classList.toggle('unaffordable', !canAfford(state, def.cost));
    }
  }

  private promptText(
    target: InteractionTarget,
    canSleep: boolean,
    placement: PlacementHudInfo | null,
    state?: GameState,
  ): string {
    if (placement?.kind === 'menu') return '';
    if (placement?.kind === 'ghost') {
      if (placement.buildType === 'campfire') return STRINGS.prompts.place;
      if (placement.buildType === 'cookfire') return `${STRINGS.stations.cookfire} · ${STRINGS.prompts.place}`;
      if (!BUILD_DEFS.some((d) => d.type === placement.buildType)) {
        // A workspace kit from the hotbar.
        const kit = placement.buildType as keyof typeof STRINGS.stations;
        let text = `${STRINGS.stations[kit]} · ${STRINGS.prompts.place} · R — ${STRINGS.prompts.rotate}`;
        if (!placement.valid) text += ` — ${kit === 'fish_trap' ? STRINGS.prompts.needShallows : STRINGS.prompts.noRoom}`;
        return text;
      }
      const def = buildDefFor(placement.buildType as BuildType);
      const cost = def.cost.map((c) => `${c.count}× ${STRINGS.items[c.itemId]}`).join(', ');
      let text = `${STRINGS.build.pieces[def.type]} · ${STRINGS.build.cost} ${cost} · ${STRINGS.build.ghostControls}`;
      if (!placement.affordable) text += ` — ${STRINGS.build.missingMaterials}`;
      else if (!placement.valid && placement.buildType !== 'foundation') {
        text += ` — ${STRINGS.build.needsSocket}`;
      }
      return text;
    }
    if (!target) {
      if (canSleep) return STRINGS.prompts.sleep;
      if (state && isBow(state.player.equippedWeapon)) {
        const n = countItem(state, 'arrow') + countItem(state, 'arrow_sport');
        return `${STRINGS.prompts.arrows} ×${n} · ${STRINGS.prompts.shoot}`;
      }
      return '';
    }
    switch (target.kind) {
      case 'drink':
        return `E — ${STRINGS.prompts.drink}`;
      case 'fill':
        return `E — ${STRINGS.prompts.fill}`;
      case 'dig':
        return `E — ${STRINGS.prompts.dig}`;
      case 'campfire':
        if (target.canBoil) return `E — ${STRINGS.prompts.boil} · ${STRINGS.prompts.demolish}`;
        if (target.canStew) return `E — ${STRINGS.prompts.stew} · ${STRINGS.prompts.demolish}`;
        if (target.canCook) return `E — ${STRINGS.prompts.cook} · ${STRINGS.prompts.demolish}`;
        if (target.canFire) return `E — ${STRINGS.prompts.firePot} · ${STRINGS.prompts.demolish}`;
        if (target.needsPot) return `${STRINGS.prompts.needPot} · ${STRINGS.prompts.demolish}`;
        return canSleep ? STRINGS.prompts.sleep : `${STRINGS.prompts.campfire} · ${STRINGS.prompts.demolish}`;
      case 'animal':
        return `E/${STRINGS.keys.click} — ${STRINGS.prompts.attack} ${STRINGS.animals[target.animal]}`;
      case 'hollow':
        return `E/${STRINGS.keys.click} — ${STRINGS.prompts.attack} ${STRINGS.hollow}`;
      case 'raider':
        return `E/${STRINGS.keys.click} — ${STRINGS.prompts.attack} ${STRINGS.raider}`;
      case 'door':
        return `E — ${target.open ? STRINGS.prompts.doorClose : STRINGS.prompts.doorOpen} · ${STRINGS.prompts.demolish}`;
      case 'chest':
        return `E — ${STRINGS.prompts.chest} · ${STRINGS.prompts.demolish}`;
      case 'bed':
        return `E — ${STRINGS.prompts.bed} · ${STRINGS.prompts.demolish}`;
      case 'piece':
        if (target.damaged) return `E — ${STRINGS.prompts.repair} · ${STRINGS.prompts.demolish}`;
        return STRINGS.prompts.demolish;
      case 'station': {
        const name = STRINGS.stations[target.station as keyof typeof STRINGS.stations] ?? '';
        if (target.damaged) return `${name} · E — ${STRINGS.prompts.repairKit} · ${STRINGS.prompts.demolish}`;
        const hint = target.station === 'barricade' ? STRINGS.prompts.barricade : STRINGS.prompts.workspace;
        return `${name} · ${hint} · ${STRINGS.prompts.demolish}`;
      }
      case 'garden':
        if (target.ready) return `E — ${STRINGS.prompts.harvestPlot} ${STRINGS.items[target.crop!]} · ${STRINGS.prompts.demolish}`;
        if (target.crop) return `${STRINGS.prompts.growing} ${STRINGS.items[target.crop]} · ${STRINGS.prompts.demolish}`;
        if (target.canPlant) return `E — ${STRINGS.prompts.plant} ${STRINGS.items[target.canPlant]} · ${STRINGS.prompts.demolish}`;
        return `${STRINGS.stations.garden_plot} · ${STRINGS.prompts.needSeeds} · ${STRINGS.prompts.demolish}`;
      case 'trap':
        return target.fish > 0
          ? `E — ${STRINGS.prompts.emptyTrap} (${target.fish}) · ${STRINGS.prompts.demolish}`
          : `${STRINGS.stations.fish_trap} · ${STRINGS.prompts.trapWaiting} · ${STRINGS.prompts.demolish}`;
      case 'radio':
        return `E — ${STRINGS.prompts.radio} · ${STRINGS.prompts.demolish}`;
      case 'find':
        return `E — ${STRINGS.prompts.pickUp} ${STRINGS.items[target.item]}`;
      case 'crate':
        return target.daysLeft > 0
          ? `${STRINGS.prompts.crateEmpty} · ${STRINGS.prompts.crateRefill} ${target.daysLeft} ${target.daysLeft === 1 ? STRINGS.prompts.day : STRINGS.prompts.days}`
          : `E — ${STRINGS.prompts.crate}`;
      case 'sign':
        return target.text;
      case 'fish':
        switch (target.phase) {
          case 'idle': return `E/${STRINGS.keys.click} — ${STRINGS.prompts.cast}`;
          case 'bite': return `E — ${STRINGS.fishing.strike}`;
          case 'catch': return '';
          default: return STRINGS.prompts.waitingBite;
        }
      case 'harvest': {
        if (target.missingItem) {
          return target.big ? STRINGS.prompts.bigRock : `${STRINGS.prompts.hold} ${STRINGS.items[target.missingItem]}`;
        }
        const progress = target.hp > 1 ? ` (${target.hits}/${target.hp})` : '';
        return `E — ${STRINGS.prompts[target.objectKind]}${progress}`;
      }
    }
  }
}
