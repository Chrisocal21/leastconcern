/**
 * Recipe book: a readable page for every combo the player has discovered.
 * Opened with K while the backpack (tarp) is open. Unknown combos never
 * show: the tarp is a silent combo game, the book only records what worked.
 * Reads state through the bus; changes nothing.
 */
import type { ActionBus } from '../core/actions';
import { countItem } from '../survival/crafting';
import { KNOWLEDGE, bookEntries, isHinted, type KnowledgeEntry } from '../survival/knowledge';
import { TRADES, tradeLevel, tradeProgress } from '../survival/trades';
import type { GameState } from '../core/GameState';
import { icon } from './icons';
import { STRINGS } from '../i18n';

/** Icon, title, how-to text, materials and footer for either kind of entry. */
function describe(e: KnowledgeEntry, state: GameState) {
  const K = STRINGS.knowledge;
  const known = state.knowledge[e.id];
  const uses = known?.uses ?? 0;
  if (e.kind === 'recipe') {
    const r = e.recipe;
    const where = r.station ? STRINGS.stationNames[r.station] : STRINGS.knowledge.onTarp;
    return {
      icon: r.result.itemId,
      title: `${STRINGS.items[r.result.itemId]}${r.result.count > 1 ? ` ×${r.result.count}` : ''}`,
      text: (K.recipes as Record<string, string>)[r.id] ?? '',
      sub: `${STRINGS.trades.names[r.trade]} ${r.level} · ${where}`,
      mats: r.ingredients,
      matsLabel: K.needs,
      foot: !known ? K.notMadeYet
        : known.fromManual && uses === 0 ? K.learnedFromManual : `${K.learnedBy} · ${K.madeTimes} ${uses}×`,
    };
  }
  const t = e.def.type;
  return {
    icon: t as string,
    title: STRINGS.build.pieces[t],
    text: (K.structures as Record<string, string>)[t] ?? '',
    sub: '',
    mats: e.def.cost,
    matsLabel: K.cost,
    foot: K.knownFromStart,
  };
}

export class RecipeBook {
  isOpen = false;
  private el: HTMLElement;
  private tab: HTMLButtonElement;
  private tabShown = false;
  private selected: string | null = null;

  constructor(private bus: ActionBus) {
    this.el = document.createElement('div');
    this.el.id = 'recipe-book';
    this.el.className = 'hidden';
    // Clicks on the book must not reach the tarp underneath.
    for (const type of ['mousedown', 'mouseup', 'contextmenu']) {
      this.el.addEventListener(type, (e) => e.stopPropagation());
    }
    document.body.appendChild(this.el);

    // A small clickable tab on the right edge while the tarp is open.
    this.tab = document.createElement('button');
    this.tab.id = 'rb-tab';
    this.tab.className = 'hidden';
    this.tab.innerHTML = `${icon('book')}<span>${STRINGS.knowledge.title}</span><kbd>K</kbd>`;
    for (const type of ['mousedown', 'mouseup', 'contextmenu']) {
      this.tab.addEventListener(type, (e) => e.stopPropagation());
    }
    this.tab.addEventListener('click', () => this.toggle());
    document.body.appendChild(this.tab);
  }

  /** Show the tab only while the backpack is open. */
  setTab(visible: boolean): void {
    if (visible === this.tabShown) return;
    this.tabShown = visible;
    this.syncTab();
  }

  /** The tab hides while the book is open (the book covers that edge). */
  private syncTab(): void {
    this.tab.classList.toggle('hidden', !this.tabShown || this.isOpen);
  }

  open(): void {
    this.isOpen = true;
    const known = bookEntries(this.bus.state);
    if (!known.some((e) => e.id === this.selected)) this.selected = known[0]?.id ?? null;
    this.render();
    this.el.classList.remove('hidden');
    this.syncTab();
  }

  close(): void {
    this.isOpen = false;
    this.el.classList.add('hidden');
    this.syncTab();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** Re-render after a craft (new page, new counts) while the book is open. */
  refresh(): void {
    if (this.isOpen) this.open();
  }

  private render(): void {
    const K = STRINGS.knowledge;
    const state = this.bus.state;
    const known = bookEntries(state);
    const entry = KNOWLEDGE.find((e) => e.id === this.selected);

    const row = (e: KnowledgeEntry) => {
      const d = describe(e, state);
      const hint = isHinted(state, e);
      return `<button class="rb-item${e.id === this.selected ? ' sel' : ''}${hint ? ' hint' : ''}" data-id="${e.id}"${hint ? ` title="${K.notMadeYet}"` : ''}>
        ${icon(d.icon)}<span>${d.title}</span></button>`;
    };
    const group = (label: string, pick: (e: KnowledgeEntry) => boolean) => {
      const rows = known.filter(pick).map(row).join('');
      return rows ? `<div class="rb-group">${label}</div>${rows}` : '';
    };
    const list =
      group(K.craftingGroup, (e) => e.kind === 'recipe' && !isHinted(state, e)) +
      group(K.toTryGroup, (e) => isHinted(state, e)) +
      group(K.buildingGroup, (e) => e.kind === 'structure');

    let page = `<div class="rb-empty">${K.pickEntry}</div>`;
    if (entry && known.includes(entry)) {
      const d = describe(entry, state);
      const mats = d.mats
        .map((i) => {
          const have = countItem(state, i.itemId);
          return `<div class="rb-mat${have >= i.count ? '' : ' short'}">${icon(i.itemId)}
            <span class="rb-mname">${STRINGS.items[i.itemId]}</span>
            <span class="rb-mcount">${have}/${i.count}</span></div>`;
        })
        .join('');
      page = `
        <div class="rb-head">${icon(d.icon, 'ic rb-big')}<h3>${d.title}</h3></div>
        ${d.sub ? `<div class="rb-sub">${d.sub}</div>` : ''}
        <p class="rb-text">${d.text}</p>
        <h4>${d.matsLabel}</h4>
        <div class="rb-mats">${mats}</div>
        <div class="rb-foot">${d.foot}</div>`;
    }

    // Skills: every trade, its level and progress to the next.
    const skills = TRADES.map((t) => {
      const lvl = tradeLevel(state, t);
      const pct = Math.round(tradeProgress(state, t) * 100);
      return `<div class="rb-skill" title="${STRINGS.trades.blurbs[t]}"><span>${STRINGS.trades.names[t]}</span>
        <b>${lvl}</b><i><em style="width:${pct}%"></em></i></div>`;
    }).join('');

    this.el.innerHTML = `
      <div class="rb-skills">${skills}</div>
      <div class="rb-top"><h2>${K.title}</h2>
        <span class="rb-count">${known.filter((e) => e.kind === 'recipe' && !isHinted(state, e)).length} ${K.discovered}</span></div>
      <div class="rb-body"><div class="rb-list">${list}</div><div class="rb-page">${page}</div></div>
      <div class="rb-hint">${K.close}</div>`;

    this.el.querySelectorAll<HTMLButtonElement>('.rb-item').forEach((b) => {
      b.addEventListener('click', () => {
        this.selected = b.dataset.id ?? null;
        this.render();
      });
    });
  }
}
