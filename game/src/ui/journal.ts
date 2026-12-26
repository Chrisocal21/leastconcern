/**
 * The player's journal (J): replaces the old objectives list.
 * - The panel shows the current stage's entry, its beats written as plain
 *   intentions (crossed out when done) and optional side notes.
 * - A small line on the HUD shows the current intention; it fades out after a
 *   few seconds and comes back whenever the intention changes.
 * - Scripted moments ("Still here.") play as a quiet center-screen line.
 * No numbers anywhere: skill XP from beats is paid silently by the reducer.
 */
import type { GameState } from '../core/GameState';
import { STAGES, beatDone, currentStage, nextBeat, type MomentId } from '../survival/story';
import { STRINGS } from '../i18n';
import { SPECIES } from '../player/fishing';

/** Journal pages, turned with the arrow keys while it is open. */
const PAGES = ['story', 'fish'] as const;
type Page = (typeof PAGES)[number];

const INTENTION_SHOW = 7;

/** One stage's text in the locale file (each stage names its own beats). */
interface StageText {
  title: string;
  entry: string;
  beats: Record<string, string>;
  notes?: Record<string, string[]>;
  side: string;
}
const MOMENT_IN = 1.6;
const MOMENT_HOLD = 3.2;
const MOMENT_OUT = 2.4;

export class Journal {
  private panel: HTMLElement;
  private intention: HTMLElement;
  private intentText: HTMLElement;
  private intentNote: HTMLElement;
  private moment: HTMLElement;
  private shownIntent: string | null = null;
  private intentTimer = 0;
  private momentT = 0;
  private momentOn = false;
  private page: Page = 'story';

  constructor() {
    this.panel = document.createElement('div');
    this.panel.id = 'journal';
    this.panel.classList.add('hidden');
    document.body.appendChild(this.panel);

    this.intention = document.createElement('div');
    this.intention.id = 'intention';
    this.intentNote = document.createElement('div');
    this.intentNote.className = 'intent-note';
    this.intentText = document.createElement('div');
    this.intentText.className = 'intent-text';
    this.intention.append(this.intentNote, this.intentText);
    document.body.appendChild(this.intention);

    this.moment = document.createElement('div');
    this.moment.id = 'moment';
    document.body.appendChild(this.moment);
  }

  get isOpen(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  close(): void {
    this.panel.classList.add('hidden');
  }

  toggle(state: GameState): void {
    if (this.isOpen) {
      this.close();
      return;
    }
    this.render(state);
    this.panel.classList.remove('hidden');
  }

  /** Turn to the next (+1) or previous (-1) page. */
  turnPage(dir: number, state: GameState): void {
    const i = PAGES.indexOf(this.page);
    this.page = PAGES[(i + dir + PAGES.length) % PAGES.length];
    this.render(state);
  }

  /** A beat was just finished: re-show the HUD line with a small note. */
  noteUpdated(): void {
    this.shownIntent = null;
    this.intentNote.textContent = STRINGS.journal.updated;
  }

  /** Play a scripted moment line after `delay` seconds. */
  showMoment(id: MomentId, delay = 0): void {
    this.moment.textContent = STRINGS.story.moments[id];
    this.momentT = -delay;
    this.momentOn = true;
  }

  /** Per render frame. `active` is false on the title screen and in menus. */
  update(dt: number, state: GameState, active: boolean): void {
    // Current intention line.
    const beat = nextBeat(state);
    const stage = currentStage(state);
    const text = beat && stage ? (STRINGS.story.stages[stage.id] as StageText).beats[beat.id] : '';
    if (active && text !== this.shownIntent) {
      this.shownIntent = text;
      this.intentText.textContent = text;
      this.intentTimer = text ? INTENTION_SHOW : 0;
    }
    if (this.intentTimer > 0) this.intentTimer -= dt;
    const vis = active && !this.isOpen && this.intentTimer > 0;
    this.intention.style.opacity = vis ? String(Math.min(1, this.intentTimer / 1.5)) : '0';
    if (this.intentTimer <= 0) this.intentNote.textContent = '';

    // Scripted moment: fade in, hold, fade out.
    if (this.momentOn) {
      this.momentT += dt;
      const t = this.momentT;
      let o = 0;
      if (t < 0) o = 0;
      else if (t < MOMENT_IN) o = t / MOMENT_IN;
      else if (t < MOMENT_IN + MOMENT_HOLD) o = 1;
      else if (t < MOMENT_IN + MOMENT_HOLD + MOMENT_OUT) o = 1 - (t - MOMENT_IN - MOMENT_HOLD) / MOMENT_OUT;
      else this.momentOn = false;
      this.moment.style.opacity = String(o);
    }

    if (this.isOpen) this.render(state);
  }

  private lastHtml = '';

  private render(state: GameState): void {
    const body = this.page === 'fish' ? this.fishPage(state) : this.storyPage(state);
    const j = STRINGS.journal;
    const tabs = PAGES.map((p) => `<span class="${p === this.page ? 'on' : ''}">${j.pages[p]}</span>`).join('');
    const html = `
      <h2>${j.title}</h2>
      <div class="j-tabs">${tabs}</div>
      ${body}
      <div class="j-hint">${j.turnHint} · ${j.closeHint}</div>`;
    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.panel.innerHTML = html;
    }
  }

  /** What you caught, your best of each kind, and what you used. */
  private fishPage(state: GameState): string {
    const f = STRINGS.fishing;
    const j = STRINGS.journal;
    const total = Object.values(state.fishLog).reduce((a, e) => a + e.n, 0);
    const kinds = SPECIES.filter((sp) => state.fishLog[sp.id]).length;
    const summary = j.fishSummary
      .replace('{n}', String(total))
      .replace('{kinds}', String(kinds))
      .replace('{all}', String(SPECIES.length));
    const list = (water: 'lake' | 'sea') =>
      SPECIES.filter((sp) => sp.water === water)
        .map((sp) => {
          const e = state.fishLog[sp.id];
          if (!e) return `<li class="unknown"><span>${j.notYet}</span><em></em></li>`;
          return `<li><span>${f.names[sp.id as keyof typeof f.names]}${sp.rare ? ` <b>${j.rare}</b>` : ''}</span>`
            + `<em>${j.caughtTimes.replace('{n}', String(e.n))} · ${f.best} ${e.best.toFixed(1)} kg</em></li>`;
        })
        .join('');
    const recent = state.fishCatches
      .map((c) => {
        const when = j.when.replace('{day}', String(c.day)).replace('{time}', c.night ? j.night : j.dayTime);
        const used = `${STRINGS.items[c.rod] ?? c.rod}, ${c.bait ? STRINGS.items[c.bait] ?? c.bait : j.noBait}`;
        return `<li><span>${f.names[c.species as keyof typeof f.names] ?? c.species} · ${c.kg.toFixed(1)} kg</span>`
          + `<em>${when} · ${j.waters[c.water]} · ${j.used} ${used}</em></li>`;
      })
      .join('');
    return `
      <section class="j-page j-fish">
        <h3>${j.pages.fish}</h3>
        <p class="j-entry">${total ? summary : j.fishEmpty}</p>
        <h4>${j.waters.lake}</h4><ul class="j-fishlist">${list('lake')}</ul>
        <h4>${j.waters.sea}</h4><ul class="j-fishlist">${list('sea')}</ul>
        ${recent ? `<h4>${j.recent}</h4><ul class="j-fishlist recent">${recent}</ul>` : ''}
      </section>`;
  }

  private storyPage(state: GameState): string {
    const pages: string[] = [];
    const last = Math.min(state.story.stage, STAGES.length - 1);
    for (let i = last; i >= 0; i--) {
      const def = STAGES[i];
      const txt = STRINGS.story.stages[def.id] as StageText;
      const current = i === state.story.stage;
      const beats = def.beats
        .map((b) => {
          const done = beatDone(state, b.id);
          // A beat can carry a line that changes as it moves along ("Maybe tomorrow.").
          const note = done ? '' : txt.notes?.[b.id]?.[state.progress.counters[b.counter] ?? 0] ?? '';
          return `<li class="${done ? 'done' : ''}">${txt.beats[b.id]}${note ? `<em class="j-note">${note}</em>` : ''}</li>`;
        })
        .join('');
      pages.push(`
        <section class="j-page${current ? '' : ' past'}">
          <h3>${txt.title}</h3>
          <p class="j-entry">${txt.entry}</p>
          <ul class="j-beats">${beats}</ul>
          ${current ? `<p class="j-side"><span>${STRINGS.journal.sideNotes}</span>${txt.side}</p>` : ''}
        </section>`);
      if (i === last && state.story.stage >= STAGES.length) {
        pages.unshift(`<p class="j-end">${STRINGS.story.end}</p>`);
      }
    }
    if (pages.length > 1 && state.story.stage < STAGES.length) {
      pages.splice(1, 0, `<h4 class="j-earlier">${STRINGS.journal.earlier}</h4>`);
    }
    return pages.join('');
  }
}
