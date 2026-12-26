/**
 * The tutorial key: a small box in the top-right corner that shows ONE control
 * hint at a time, only when it is useful right now (near water, holding raw
 * meat by a fire, night has fallen...). It stays until the player actually
 * does the thing, ticks, fades, and the next hint that fits comes in.
 * Learned hints are stored in the save (state.tutorial) and never come back.
 * Settings has an off switch for players who know the game already.
 */
import type { GameState } from '../core/GameState';
import type { ActionBus } from '../core/actions';
import { beatDone } from '../survival/story';
import { hasItem } from '../survival/crafting';
import { STRINGS } from '../i18n';

/** What the main loop knows that the state does not. */
export interface TipContext {
  /** Metres walked this session. */
  moved: number;
  nearFire: boolean;
  canSleep: boolean;
  /** True while looking at a lake or the sea in reach. */
  lookingAtWater: boolean;
  /** Within reach of a workspace (workbench, drying rack, forge, bench). */
  nearStation: boolean;
  /** Sitting on the beach at the start of a new game. */
  seated: boolean;
  /** Seconds sat looking at the sea so far. */
  seatedFor: number;
}

export type TipId =
  | 'getup' | 'map' | 'move' | 'gather' | 'backpack' | 'drink' | 'place' | 'cook' | 'eat'
  | 'sleep' | 'strike' | 'journal' | 'build' | 'help' | 'fish' | 'workspace';

interface TipDef {
  id: TipId;
  keys: string[];
  /** Show only while this is true (the situation fits). */
  when: (s: GameState, c: TipContext) => boolean;
  /** Learned from play itself (others are learned by `learn()` on a key press). */
  learned?: (s: GameState, c: TipContext) => boolean;
}

const n = (s: GameState, k: string) => s.progress.counters[k] ?? 0;
const known = (s: GameState, id: TipId) => s.tutorial.includes(id);

/** Order = priority: the first unlearned tip whose `when` fits is shown. */
const TIPS: TipDef[] = [
  // A new game opens sitting on the sand: a few quiet seconds of sea first, then get up, then the map.
  { id: 'getup', keys: ['Space'], when: (_s, c) => c.seated && c.seatedFor > SIT_QUIET, learned: (_s, c) => !c.seated },
  { id: 'map', keys: ['M'], when: (_s, c) => !c.seated },
  { id: 'move', keys: ['W', 'A', 'S', 'D'], when: (s, c) => !c.seated && known(s, 'map'), learned: (_s, c) => c.moved > 12 },
  { id: 'gather', keys: ['E'], when: (s) => known(s, 'move'), learned: (s) => n(s, 'items') >= 3 },
  { id: 'drink', keys: ['E'], when: (s, c) => c.lookingAtWater && !beatDone(s, 'water'), learned: (s) => n(s, 'drink') >= 1 },
  { id: 'backpack', keys: ['Tab'], when: (s) => known(s, 'gather') },
  { id: 'place', keys: ['1–8'], when: (s) => hasItem(s, 'campfire_kit'), learned: (s) => n(s, 'campfire') >= 1 },
  {
    id: 'cook', keys: ['E'],
    when: (s, c) => c.nearFire && (hasItem(s, 'meat_raw') || hasItem(s, 'fish_raw')),
    learned: (s) => n(s, 'cook') >= 1,
  },
  {
    id: 'eat', keys: ['1–8'],
    when: (s) => hasItem(s, 'meat_cooked') || hasItem(s, 'fish_cooked'),
    learned: (s) => n(s, 'eat_hot') >= 1,
  },
  { id: 'sleep', keys: ['R'], when: (_s, c) => c.canSleep, learned: (s) => s.day >= 2 },
  {
    id: 'strike', keys: ['Click'],
    when: (s) => s.player.equippedWeapon != null,
    learned: (s) => n(s, 'tree') >= 1 || n(s, 'kill_any') >= 1,
  },
  { id: 'journal', keys: ['J'], when: (s) => s.story.done.length >= 1 },
  { id: 'build', keys: ['B'], when: (s) => s.day >= 2, learned: (s) => n(s, 'build') >= 1 },
  { id: 'fish', keys: ['E'], when: (s) => hasItem(s, 'fishing_rod'), learned: (s) => n(s, 'fish') >= 1 },
  { id: 'workspace', keys: ['Tab'], when: (_s, c) => c.nearStation },
  { id: 'help', keys: ['H'], when: (s) => s.day >= 2 && known(s, 'journal') },
];

/** Seconds of just sitting and looking at the sea before the first hint. */
export const SIT_QUIET = 6;
const DONE_HOLD = 1.3;
const GAP = 2.5;
/** Leave a tip up at least this long even if the situation passes. */
const MIN_SHOW = 4;
const CHECK_EVERY = 0.25;

export class Tutorial {
  enabled = true;
  private box: HTMLElement;
  private keysEl: HTMLElement;
  private textEl: HTMLElement;
  private current: TipDef | null = null;
  private shownFor = 0;
  private doneT = -1;
  private gap = 1.5;
  private checkT = 0;

  constructor(private bus: ActionBus) {
    this.box = document.createElement('div');
    this.box.id = 'tutor';
    const label = document.createElement('div');
    label.className = 'tutor-label';
    label.textContent = STRINGS.tutorial.label;
    this.keysEl = document.createElement('div');
    this.keysEl.className = 'tutor-keys';
    this.textEl = document.createElement('div');
    this.textEl.className = 'tutor-text';
    this.box.append(label, this.keysEl, this.textEl);
    document.body.appendChild(this.box);
  }

  /** A control was used (Tab, J, H, B): that tip is learned. */
  learn(id: TipId): void {
    if (!known(this.bus.state, id)) this.bus.dispatch({ type: 'LEARN_TIP', id });
  }

  /** Per render frame. `active` is false on the title screen and in menus. */
  update(dt: number, ctx: TipContext, active: boolean): void {
    const s = this.bus.state;
    const show = active && this.enabled;
    this.box.classList.toggle('on', show && this.current !== null);
    if (!show) return;

    this.checkT -= dt;
    const tick = this.checkT <= 0;
    if (tick) {
      this.checkT = CHECK_EVERY;
      // Learn quietly in the background, shown or not.
      for (const t of TIPS) if (!known(s, t.id) && t.learned?.(s, ctx)) this.learn(t.id);
    }

    if (this.current) {
      this.shownFor += dt;
      if (this.doneT < 0 && known(s, this.current.id)) {
        this.doneT = 0;
        this.box.classList.add('done');
      }
      if (this.doneT >= 0) this.doneT += dt;
      const lost = this.doneT < 0 && this.shownFor > MIN_SHOW && !this.current.when(s, ctx);
      if (this.doneT > DONE_HOLD || lost) {
        this.current = null;
        this.box.classList.remove('on');
        this.gap = GAP;
      }
      return;
    }

    this.gap -= dt;
    if (this.gap > 0) return;
    if (!tick) return; // pick at the check rate
    const next = TIPS.find((t) => !known(s, t.id) && t.when(s, ctx));
    if (next) this.show(next);
  }

  private show(t: TipDef): void {
    this.current = t;
    this.shownFor = 0;
    this.doneT = -1;
    this.box.classList.remove('done');
    this.keysEl.innerHTML = '';
    for (const k of t.keys) {
      const key = document.createElement('span');
      key.className = 'tutor-key';
      key.textContent = STRINGS.tutorial.keyNames[k as keyof typeof STRINGS.tutorial.keyNames] ?? k;
      this.keysEl.appendChild(key);
    }
    this.textEl.textContent = STRINGS.tutorial.tips[t.id];
    // Restart the fade-in.
    void this.box.offsetWidth;
    this.box.classList.add('on');
  }
}
