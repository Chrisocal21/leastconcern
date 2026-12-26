/**
 * Level-up banner: a short gold card near the top of the screen.
 * Player levels and trade levels both use it. Several at once queue up
 * so they never stack on top of each other.
 */

interface Banner {
  label: string;
  title: string;
  line: string;
  big: boolean;
  chime: boolean;
}

/** Seconds a banner stays fully shown (fade in and out are CSS). */
const HOLD = 3.4;
const FADE = 0.6;

export class LevelBanner {
  private el: HTMLElement;
  private labelEl: HTMLElement;
  private titleEl: HTMLElement;
  private lineEl: HTMLElement;
  private queue: Banner[] = [];
  private t = 0;
  private showing = false;
  /** Called the moment a banner appears (plays the chime). */
  onShow: (big: boolean) => void = () => {};

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'level-banner';
    this.labelEl = document.createElement('div');
    this.labelEl.className = 'lb-label';
    const rule = document.createElement('div');
    rule.className = 'lb-rule';
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'lb-title';
    this.lineEl = document.createElement('div');
    this.lineEl.className = 'lb-line';
    this.el.append(this.labelEl, this.titleEl, rule, this.lineEl);
    document.body.appendChild(this.el);
  }

  push(label: string, title: string, line: string, big: boolean, chime = true): void {
    this.queue.push({ label, title, line, big, chime });
  }

  /** Per render frame. `active` is false in menus and cutscenes: the banner waits. */
  update(dt: number, active: boolean): void {
    if (!active) return;
    if (this.showing) {
      this.t += dt;
      if (this.t > HOLD) this.el.classList.remove('on');
      if (this.t > HOLD + FADE) this.showing = false;
      return;
    }
    const next = this.queue.shift();
    if (!next) return;
    this.labelEl.textContent = next.label;
    this.titleEl.textContent = next.title;
    this.lineEl.textContent = next.line;
    this.el.classList.toggle('big', next.big);
    // Restart the CSS entrance even when one banner follows another.
    this.el.classList.remove('on');
    void this.el.offsetWidth;
    this.el.classList.add('on');
    this.t = 0;
    this.showing = true;
    if (next.chime) this.onShow(next.big);
  }
}
