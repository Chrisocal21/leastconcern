/**
 * Recipe book: a readable page for every combo the player has discovered.
 * Opened with R while the backpack (tarp) is open. Unknown combos never
 * show: the tarp is a silent combo game, the book only records what worked.
 * Reads state through the bus; changes nothing.
 */
import type { ActionBus } from '../core/actions';
import { countItem } from '../survival/crafting';
import { KNOWLEDGE, knownEntries } from '../survival/knowledge';
import { icon } from './icons';
import { STRINGS } from '../i18n';

export class RecipeBook {
  isOpen = false;
  private el: HTMLElement;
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
  }

  open(): void {
    this.isOpen = true;
    const known = knownEntries(this.bus.state);
    if (!known.some((e) => e.id === this.selected)) this.selected = known[0]?.id ?? null;
    this.render();
    this.el.classList.remove('hidden');
  }

  close(): void {
    this.isOpen = false;
    this.el.classList.add('hidden');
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
    const known = knownEntries(state);
    const entry = KNOWLEDGE.find((e) => e.id === this.selected);

    const list = known
      .map(
        (e) => `<button class="rb-item${e.id === this.selected ? ' sel' : ''}" data-id="${e.id}">
          ${icon(e.recipe.result.itemId)}<span>${STRINGS.items[e.recipe.result.itemId]}</span></button>`,
      )
      .join('');

    let page = `<div class="rb-empty">${known.length === 0 ? K.empty : K.pickEntry}</div>`;
    if (entry && state.knowledge[entry.id]) {
      const r = entry.recipe;
      const text = (K.recipes as Record<string, string>)[r.id] ?? '';
      const mats = r.ingredients
        .map((i) => {
          const have = countItem(state, i.itemId);
          return `<div class="rb-mat${have >= i.count ? '' : ' short'}">${icon(i.itemId)}
            <span class="rb-mname">${STRINGS.items[i.itemId]}</span>
            <span class="rb-mcount">${have}/${i.count}</span></div>`;
        })
        .join('');
      page = `
        <div class="rb-head">${icon(r.result.itemId, 'ic rb-big')}
          <h3>${STRINGS.items[r.result.itemId]}${r.result.count > 1 ? ` ×${r.result.count}` : ''}</h3></div>
        <p class="rb-text">${text}</p>
        <h4>${K.needs}</h4>
        <div class="rb-mats">${mats}</div>
        <div class="rb-foot">${K.learnedBy} · ${K.madeTimes} ${state.knowledge[entry.id].uses}×</div>`;
    }

    this.el.innerHTML = `
      <div class="rb-top"><h2>${K.title}</h2>
        <span class="rb-count">${known.length} ${K.discovered}</span></div>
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
