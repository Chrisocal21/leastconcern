/**
 * Mod menu. Press the backtick key (the one under Esc) to open it.
 * Give items, god mode, fly, 3x speed, set the time, teleport.
 * It is a plain DOM panel. The game keeps running while it is open.
 * Nothing here is saved, and the switches reset on reload.
 */
import type { ActionBus } from '../core/actions';
import { ITEM_DEFS, type ItemId } from '../survival/items';
import { countItem } from '../survival/crafting';
import { STRINGS } from '../i18n';
import { cheats } from './cheats';
import { TRADES } from '../survival/trades';

export interface ModApi {
  teleportTo(x: number, z: number): void;
  toSpawn(): void;
  toBeach(): void;
  notify(msg: string): void;
}

/** timeOfDay: 0 = 06:00, 0.25 = noon, 0.5 = 18:00, 0.75 = midnight. */
const TIMES: Array<[string, number]> = [
  ['Dawn', 0.02], ['Noon', 0.25], ['Golden', 0.44], ['Dusk', 0.46], ['Midnight', 0.75],
];

const KITS: Array<[string, Array<[ItemId, number]>]> = [
  ['Builder kit', [['log', 30], ['stick', 60], ['stone', 60], ['sharp_stone', 20], ['fiber', 60], ['rope', 20]]],
  ['Hunter kit', [['bow_wood', 1], ['arrow', 30], ['bow_recurve', 1], ['arrow_sport', 10], ['knife_stone', 1], ['club_wood', 1], ['pickaxe_stone', 1], ['spear_wood', 1], ['shield_wood', 1]]],
  ['Food and water', [['berries', 20], ['meat_cooked', 12], ['container_boiled', 3], ['bandage', 5], ['stew', 5]]],
  ['Pot and sewing', [['clay', 9], ['resin', 5], ['bone', 10], ['clay_pot', 1], ['bone_needle', 1], ['fish_hook', 2]]],
  ['Workspaces', [['workbench_kit', 1], ['drying_rack_kit', 1], ['forge_kit', 1], ['electronics_bench_kit', 1], ['garden_plot_kit', 2], ['fish_trap_kit', 1], ['barricade_kit', 3], ['radio_kit', 1], ['tent_kit', 1], ['cookfire_kit', 1]]],
  ['Metal and salvage', [['iron_ore', 10], ['charcoal', 10], ['iron_ingot', 8], ['nails', 30], ['plank', 12], ['scrap_metal', 10], ['cloth', 8], ['copper_wire', 8], ['battery', 6], ['circuit_board', 3], ['leather', 6]]],
  ['Farm, fish, medicine', [['berry_seeds', 6], ['herbs', 10], ['carrot', 4], ['potato', 4], ['fishing_rod', 1], ['fish_raw', 6], ['cloth_bandage', 3], ['herbal_salve', 3], ['medkit', 1]]],
  ['Iron tools and raft', [['axe_iron', 1], ['pickaxe_iron', 1], ['knife_iron', 1], ['machete', 1], ['hammer_stone', 1], ['solder_kit', 1], ['raft', 1], ['paddle', 1], ['sail', 1], ['repair_kit', 3]]],
];

export class ModMenu {
  private root: HTMLDivElement;
  private open = false;
  private switches = new Map<string, HTMLButtonElement>();

  constructor(private bus: ActionBus, private api: ModApi) {
    this.root = document.createElement('div');
    this.root.id = 'modmenu';
    this.root.hidden = true;
    document.body.appendChild(this.root);
    this.build();
  }

  get isOpen(): boolean {
    return this.open;
  }

  toggle(): void {
    this.open = !this.open;
    this.root.hidden = !this.open;
    if (this.open) {
      document.exitPointerLock();
      this.refresh();
    }
  }

  close(): void {
    if (this.open) this.toggle();
  }

  private el<K extends keyof HTMLElementTagNameMap>(
    tag: K, parent: HTMLElement, text = '', cls = '',
  ): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    parent.appendChild(e);
    return e;
  }

  private button(parent: HTMLElement, label: string, fn: () => void): HTMLButtonElement {
    const b = this.el('button', parent, label);
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      fn();
      this.refresh();
    });
    return b;
  }

  private section(title: string): HTMLDivElement {
    this.el('h3', this.root, title);
    return this.el('div', this.root, '', 'mm-row');
  }

  private toggleSwitch(parent: HTMLElement, id: string, label: string, get: () => boolean, set: (v: boolean) => void): void {
    const b = this.button(parent, label, () => set(!get()));
    b.dataset.on = '0';
    this.switches.set(id, b);
    b.addEventListener('click', () => this.refresh());
    (b as unknown as { _get: () => boolean })._get = get;
  }

  private give(id: ItemId, count: number): void {
    const room = ITEM_DEFS[id].stack - countItem(this.bus.state, id);
    const n = Math.min(count, room);
    if (n > 0) this.bus.dispatch({ type: 'ADD_ITEM', itemId: id, count: n });
  }

  private build(): void {
    const head = this.el('div', this.root, '', 'mm-head');
    this.el('span', head, 'MOD MENU');
    this.el('small', head, 'press ` to close');

    const p = this.section('Player');
    this.toggleSwitch(p, 'god', 'God mode', () => cheats.god, (v) => (cheats.god = v));
    this.toggleSwitch(p, 'fly', 'Fly (Space up, C down)', () => cheats.fly, (v) => (cheats.fly = v));
    this.toggleSwitch(p, 'run3', 'Run 3x faster', () => cheats.speed === 3, (v) => (cheats.speed = v ? 3 : 1));
    this.button(p, 'Low stats (test warnings)', () =>
      this.bus.dispatch({ type: 'MODIFY_STATS', health: -80, hunger: -85, thirst: -92, energy: -92 }));
    this.button(p, 'Fill all stats', () =>
      this.bus.dispatch({ type: 'MODIFY_STATS', health: 100, hunger: 100, thirst: 100, energy: 100 }));

    const t = this.section('Time');
    for (const [name, v] of TIMES) {
      this.button(t, name, () => this.bus.dispatch({ type: 'SET_TIME', timeOfDay: v }));
    }
    this.button(t, '+1 hour', () =>
      this.bus.dispatch({ type: 'SET_TIME', timeOfDay: (this.bus.state.timeOfDay + 1 / 24) % 1 }));
    this.toggleSwitch(t, 'freeze', 'Freeze clock', () => cheats.freezeTime, (v) => (cheats.freezeTime = v));

    const sk = this.section('Skills');
    this.button(sk, 'All skills +40 XP', () => {
      for (const trade of TRADES) this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade, amount: 40 });
      this.api.notify('All skills +40 XP');
    });
    this.button(sk, 'All skills to max', () => {
      for (const trade of TRADES) this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade, amount: 500 });
      this.api.notify('All skills at max');
    });

    const w = this.section('Teleport');
    this.button(w, 'Spawn point', () => this.api.toSpawn());
    this.button(w, 'Beach', () => this.api.toBeach());
    this.button(w, 'Island center', () => this.api.teleportTo(0, 0));

    const k = this.section('Kits');
    for (const [name, items] of KITS) {
      this.button(k, name, () => {
        for (const [id, n] of items) this.give(id, n);
        this.api.notify(`${name} added`);
      });
    }
    this.button(k, 'Fill everything', () => {
      for (const id of Object.keys(ITEM_DEFS) as ItemId[]) this.give(id, ITEM_DEFS[id].stack);
      this.api.notify('Everything added');
    });

    this.el('h3', this.root, 'Give item');
    const list = this.el('div', this.root, '', 'mm-items');
    for (const id of Object.keys(ITEM_DEFS) as ItemId[]) {
      const row = this.el('div', list, '', 'mm-item');
      this.el('span', row, STRINGS.items[id] ?? id);
      const have = this.el('em', row, '');
      have.dataset.item = id;
      this.button(row, '+1', () => this.give(id, 1));
      this.button(row, '+10', () => this.give(id, 10));
      this.button(row, 'Max', () => this.give(id, ITEM_DEFS[id].stack));
    }
  }

  /** Refresh switch highlights and carried counts. */
  private refresh(): void {
    for (const b of this.switches.values()) {
      b.dataset.on = (b as unknown as { _get: () => boolean })._get() ? '1' : '0';
    }
    this.root.querySelectorAll<HTMLElement>('em[data-item]').forEach((e) => {
      const id = e.dataset.item as ItemId;
      e.textContent = String(countItem(this.bus.state, id));
    });
  }
}
