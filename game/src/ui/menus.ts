/**
 * Game shell overlays: title screen (with cinematic island orbit behind it),
 * intro text on a fresh game, settings panel (persisted device settings),
 * and the death screen. The pause menu stays in hud.ts — these are the
 * screens that frame it into an actual game.
 *
 * Like the HUD, every overlay is built from a template so a language change
 * can rebuild it in place; `applyLocale` restores which screens were open.
 */
import { saveSettings, type Settings } from '../core/settings';
import { QUALITY, presetFor, type QualityChoice } from '../core/quality';
import {
  LOCALES, STRINGS, onLocaleChange, resolveLocale, setLocale, type LocaleId, type LocalePreference,
} from '../i18n';

/** A frame faster than this counts as smooth (20 fps, kind to slow laptops). */
const SMOOTH_FRAME_MS = 50;
/** Smooth frames in a row before the intro fades into play. */
const SETTLE_FRAMES = 5;
/** Never hold the loading screen longer than this. */
const SETTLE_MAX_MS = 12000;
/** How long the loading bar shows before the camera drops to the player. */
const BAR_FIRST_MS = 450;

export class Menus {
  onPlay: (() => void) | null = null;
  onNewGame: (() => void) | null = null;
  /** The settings panel was closed with its own button (the pause menu listens). */
  onSettingsClosed: (() => void) | null = null;
  /**
   * Background shader warm-up for the first gameplay view (set by main).
   * Only its progress is read, to start the loading bar part-way.
   */
  warmup: { progress: number } | null = null;

  private titleEl!: HTMLElement;
  private introEl!: HTMLElement;
  private deathEl!: HTMLElement;
  private settingsEl!: HTMLElement;
  private introDone: (() => void) | null = null;
  private deathRespawn: (() => void) | null = null;
  /** Retained so a locale rebuild can restore these screens verbatim. */
  private hasSave = false;
  /** Settings shown beside the pause menu instead of over the title. */
  private settingsDocked = false;
  private deathDay = 0;
  /** Intro is played one beat (line) per click. */
  private introBeat = 0;
  private introReady = false;
  private introBusy = false;
  private introLeaving = false;
  private introTimers: number[] = [];
  /** Keeps the orbit camera for a moment after the last line, so the loading bar paints before the heavy first gameplay frame. */
  private holdOrbit = false;

  constructor(
    private settings: Settings,
    private applySettings: (s: Settings) => void,
  ) {
    this.build();
    onLocaleChange(() => this.applyLocale());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  private onKey(e: KeyboardEvent): void {
    if (this.introOpen) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.advanceIntro();
      } else if (e.code === 'Escape') {
        // Jump to the last line; the final click starts play, because a
        // pointer lock request needs a real click.
        this.renderBeat(STRINGS.menu.introLines.length - 1, true);
      }
      return;
    }
    if (this.titleEl.classList.contains('hidden') || !this.settingsEl.classList.contains('hidden')) return;
    if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...this.titleEl.querySelectorAll<HTMLButtonElement>('.title-menu button')].filter(
      (b) => b.style.display !== 'none',
    );
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = e.code === 'ArrowDown' ? 1 : -1;
    const next = at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length;
    items[next]?.focus();
  }

  private get introOpen(): boolean {
    return !this.introEl.classList.contains('hidden') && !this.introLeaving;
  }

  private setCinematicChrome(on: boolean): void {
    document.body.classList.toggle('cinematic', on);
  }

  private applyLocale(): void {
    const open = {
      title: !this.titleEl.classList.contains('hidden'),
      intro: this.introOpen,
      death: !this.deathEl.classList.contains('hidden'),
      settings: !this.settingsEl.classList.contains('hidden'),
    };
    this.clearIntroTimers();
    for (const el of [this.titleEl, this.introEl, this.deathEl, this.settingsEl]) el.remove();
    this.introLeaving = false;
    this.build();
    if (open.title) this.showTitle(this.hasSave);
    if (open.intro) {
      this.introEl.classList.remove('hidden');
      this.renderBeat(this.introBeat, true);
    }
    if (open.death) {
      this.deathEl.querySelector('#death-day')!.textContent =
        `${STRINGS.menu.deathSurvived} ${this.deathDay}`;
      this.deathEl.classList.remove('hidden');
    }
    if (open.settings) {
      this.settingsEl.classList.remove('hidden');
      this.settingsEl.classList.toggle('docked', this.settingsDocked);
    }
  }

  private build(): void {
    const settings = this.settings;
    this.titleEl = this.mount(`
      <div id="title-screen" class="menu-overlay cine hidden">
        <div class="cine-bar top"></div><div class="cine-bar bottom"></div>
        <div class="title-block">
          <h1 class="game-title"><span>LEAST</span><span>CONCERN</span></h1>
          <p class="game-subtitle">${STRINGS.menu.subtitle}</p>
          <nav class="menu-buttons title-menu">
            <button id="title-continue">${STRINGS.menu.continue}</button>
            <button id="title-new">${STRINGS.menu.newGame}</button>
            <button id="title-settings">${STRINGS.menu.settings}</button>
          </nav>
        </div>
        <p class="title-studio">${STRINGS.menu.studio}</p>
      </div>`);
    this.introEl = this.mount(`
      <div id="intro-screen" class="menu-overlay cine hidden">
        <div class="cine-bar top"></div><div class="cine-bar bottom"></div>
        <div class="intro-stage"><p class="intro-line"></p></div>
        <div class="intro-foot">
          <div class="intro-ticks">${STRINGS.menu.introLines.map(() => '<i></i>').join('')}</div>
          <p class="intro-hint">${STRINGS.menu.introContinue}</p>
        </div>
        <p class="intro-skip"><kbd>Esc</kbd> ${STRINGS.menu.introSkip}</p>
        <div class="intro-load" aria-live="polite">
          <div class="load-bar"><i></i></div>
          <p class="load-label">${STRINGS.loadingWorld}</p>
        </div>
      </div>`);
    this.deathEl = this.mount(`
      <div id="death-screen" class="menu-overlay hidden">
        <h1 class="death-title">${STRINGS.menu.death}</h1>
        <p id="death-day" class="game-subtitle"></p>
        <div class="menu-buttons"><button id="death-respawn">${STRINGS.menu.respawn}</button></div>
      </div>`);
    this.settingsEl = this.mount(`
      <div id="settings-panel" class="menu-overlay hidden">
        <h2>${STRINGS.menu.settings}</h2>
        <div class="settings-rows">
          <label>${STRINGS.menu.language}
            <select id="set-lang">
              <option value="auto" ${settings.language === 'auto' ? 'selected' : ''}>${STRINGS.menu.languageAuto}</option>
              ${Object.entries(LOCALES)
                .map(
                  ([id, meta]) =>
                    `<option value="${id}" ${settings.language === id ? 'selected' : ''}>${meta.name}</option>`,
                )
                .join('')}
            </select>
          </label>
          <label>${STRINGS.menu.sensitivity}
            <input id="set-sens" type="range" min="0.5" max="2" step="0.05" value="${settings.sensitivity}">
            <span id="set-sens-v"></span>
          </label>
          <label>${STRINGS.menu.fov}
            <input id="set-fov" type="range" min="60" max="90" step="1" value="${settings.fov}">
            <span id="set-fov-v"></span>
          </label>
          <label>${STRINGS.menu.quality}
            <select id="set-quality">
              ${(['auto', 'low', 'medium', 'high', 'custom'] as const)
                .map((q) => `<option value="${q}" ${settings.quality === q ? 'selected' : ''}>${STRINGS.menu.qualityNames[q]}</option>`)
                .join('')}
            </select>
          </label>
          <label>${STRINGS.menu.shadows}
            <input id="set-shadows" type="checkbox" ${settings.shadows ? 'checked' : ''}>
          </label>
          <label>${STRINGS.menu.resolution}
            <select id="set-res">
              <option value="0.75" ${settings.pixelRatio === 0.75 ? 'selected' : ''}>${STRINGS.menu.resolutionLow}</option>
              <option value="1" ${settings.pixelRatio === 1 ? 'selected' : ''}>${STRINGS.menu.resolutionNormal}</option>
            </select>
          </label>
          <label>${STRINGS.menu.hudScale}
            <input id="set-hudscale" type="range" min="0.8" max="1.4" step="0.05" value="${settings.hudScale}">
            <span id="set-hudscale-v"></span>
          </label>
          <label>${STRINGS.menu.hudOpacity}
            <input id="set-hudop" type="range" min="0.4" max="1" step="0.05" value="${settings.hudOpacity}">
            <span id="set-hudop-v"></span>
          </label>
          <label>${STRINGS.menu.reducedMotion}
            <input id="set-motion" type="checkbox" ${settings.reducedMotion ? 'checked' : ''}>
          </label>
          <label>${STRINGS.menu.tutorialHints}
            <input id="set-tutor" type="checkbox" ${settings.tutorialHints ? 'checked' : ''}>
          </label>
          <label>${STRINGS.menu.volume}
            <input id="set-vol" type="range" min="0" max="1" step="0.05" value="${settings.volume}">
            <span id="set-vol-v"></span>
          </label>
        </div>
        <div class="menu-buttons"><button id="settings-close">${STRINGS.menu.close}</button></div>
      </div>`);

    this.titleEl.querySelector('#title-continue')!.addEventListener('click', () => this.onPlay?.());
    this.titleEl.querySelector('#title-new')!.addEventListener('click', () => this.onNewGame?.());
    this.titleEl.querySelector('#title-settings')!.addEventListener('click', () => this.toggleSettings());
    this.introEl.addEventListener('click', () => this.advanceIntro());
    this.deathEl.querySelector('#death-respawn')!.addEventListener('click', () => {
      this.deathEl.classList.add('hidden');
      this.deathRespawn?.();
    });
    this.settingsEl.querySelector('#settings-close')!.addEventListener('click', () => {
      this.setSettings(false);
      this.onSettingsClosed?.();
    });
    this.bindSettingInputs();
  }

  get anyOpen(): boolean {
    return (
      this.introOpen ||
      [this.titleEl, this.deathEl, this.settingsEl].some((el) => !el.classList.contains('hidden'))
    );
  }

  /** Title/intro run the slow island-orbit camera. */
  get cinematic(): boolean {
    return !this.titleEl.classList.contains('hidden') || this.introOpen || this.holdOrbit;
  }

  showTitle(hasSave: boolean): void {
    this.hasSave = hasSave;
    (this.titleEl.querySelector('#title-continue') as HTMLElement).style.display = hasSave
      ? ''
      : 'none';
    this.titleEl.classList.remove('hidden');
    this.setCinematicChrome(true);
  }

  hideTitle(): void {
    this.titleEl.classList.add('hidden');
    if (!this.introOpen) this.setCinematicChrome(false);
  }

  showIntro(onDone: () => void): void {
    this.introDone = onDone;
    this.introLeaving = false;
    this.introEl.classList.remove('hidden', 'leaving', 'fading');
    this.setCinematicChrome(true);
    this.renderBeat(0, false);
  }

  private clearIntroTimers(): void {
    for (const t of this.introTimers) clearTimeout(t);
    this.introTimers = [];
  }

  /** Shows one beat; its sentences fade in one after another. */
  private renderBeat(index: number, instant: boolean): void {
    this.clearIntroTimers();
    this.introBeat = index;
    this.introBusy = false;
    const line = this.introEl.querySelector('.intro-line') as HTMLElement;
    const text = STRINGS.menu.introLines[index] ?? '';
    const parts = text.match(/[^.!?;]+[.!?;]+["'”’]?\s*|[^.!?;]+$/g) ?? [text];
    line.classList.remove('out');
    line.classList.toggle('instant', instant);
    line.innerHTML = parts
      .map((p, i) => `<span style="animation-delay:${0.35 + i * 0.95}s">${p.trim()}</span>`)
      .join(' ');
    this.introEl.querySelectorAll('.intro-ticks i').forEach((t, i) => t.classList.toggle('on', i <= index));
    this.introEl.classList.toggle('last', index === STRINGS.menu.introLines.length - 1);
    this.setIntroReady(instant);
    if (!instant) {
      const ms = (0.35 + (parts.length - 1) * 0.95 + 1.6) * 1000;
      this.introTimers.push(window.setTimeout(() => this.setIntroReady(true), ms));
    }
  }

  private setIntroReady(ready: boolean): void {
    this.introReady = ready;
    this.introEl.classList.toggle('ready', ready);
  }

  private advanceIntro(): void {
    if (!this.introOpen || this.introBusy) return;
    const line = this.introEl.querySelector('.intro-line') as HTMLElement;
    if (!this.introReady) {
      // First click on a beat that is still fading in finishes it.
      this.clearIntroTimers();
      line.classList.add('instant');
      this.setIntroReady(true);
      return;
    }
    if (this.introBeat >= STRINGS.menu.introLines.length - 1) {
      this.leaveIntro();
      return;
    }
    this.introBusy = true;
    this.setIntroReady(false);
    line.classList.add('out');
    this.introTimers.push(window.setTimeout(() => this.renderBeat(this.introBeat + 1, false), 700));
  }

  /**
   * Play starts at once (the click is needed for pointer lock). The loading
   * bar comes up first, then the camera drops to the player, which is when
   * the first gameplay frames can stall. The screen fades off once frames
   * come smoothly again.
   */
  private leaveIntro(): void {
    this.clearIntroTimers();
    const el = this.introEl;
    this.introLeaving = true;
    this.holdOrbit = true;
    el.classList.add('leaving', 'loading');
    this.setCinematicChrome(false);
    this.introDone?.();
    const alive = (): boolean => el === this.introEl && this.introLeaving;
    const fill = el.querySelector('.load-bar i') as HTMLElement;
    const setFill = (f: number): void => {
      fill.style.transform = `scaleX(${Math.max(0.04, Math.min(1, f)).toFixed(3)})`;
    };
    // A finished warm-up means less is left to build, so the bar starts further on.
    const base = 0.15 + 0.5 * (this.warmup?.progress ?? 1);
    setFill(base);
    const finish = (): void => {
      this.holdOrbit = false;
      if (!alive()) return;
      this.clearIntroTimers();
      el.classList.add('hidden');
      el.classList.remove('leaving', 'loading', 'fading');
      fill.style.transform = '';
      this.introLeaving = false;
    };
    el.addEventListener('animationend', function onEnd(e: AnimationEvent) {
      if (e.target !== el || e.animationName !== 'cine-out') return;
      el.removeEventListener('animationend', onEnd);
      finish();
    });
    const startFade = (): void => {
      if (!alive()) return;
      setFill(1);
      el.classList.add('fading');
      this.introTimers.push(window.setTimeout(finish, 3000));
    };
    let frames = 0;
    let smooth = 0;
    let settleStart = 0;
    let last = 0;
    const tick = (now: number): void => {
      if (!alive()) return;
      if (!settleStart) settleStart = now;
      else {
        frames++;
        smooth = now - last < SMOOTH_FRAME_MS ? smooth + 1 : 0;
      }
      last = now;
      setFill(base + (1 - base) * Math.min(1, smooth / SETTLE_FRAMES));
      if ((frames > 4 && smooth >= SETTLE_FRAMES) || now - settleStart > SETTLE_MAX_MS) startFade();
      else requestAnimationFrame(tick);
    };
    // Its own timer (not introTimers) so nothing can cancel the release and
    // leave the camera stuck in the orbit.
    window.setTimeout(() => {
      this.holdOrbit = false;
      if (alive()) requestAnimationFrame(tick);
    }, BAR_FIRST_MS);
  }

  showDeath(day: number, onRespawn: () => void): void {
    this.deathDay = day;
    this.deathRespawn = onRespawn;
    this.deathEl.querySelector('#death-day')!.textContent = `${STRINGS.menu.deathSurvived} ${day}`;
    this.deathEl.classList.remove('hidden');
  }

  toggleSettings(): void {
    this.setSettings(this.settingsEl.classList.contains('hidden'));
  }

  /** Show or hide settings; `docked` puts it beside the pause menu. */
  setSettings(open: boolean, docked = false): void {
    this.settingsDocked = open && docked;
    this.settingsEl.classList.toggle('hidden', !open);
    this.settingsEl.classList.toggle('docked', this.settingsDocked);
  }

  private bindSettingInputs(): void {
    const lang = this.settingsEl.querySelector('#set-lang') as HTMLSelectElement;
    const sens = this.settingsEl.querySelector('#set-sens') as HTMLInputElement;
    const sensV = this.settingsEl.querySelector('#set-sens-v') as HTMLElement;
    const fov = this.settingsEl.querySelector('#set-fov') as HTMLInputElement;
    const fovV = this.settingsEl.querySelector('#set-fov-v') as HTMLElement;
    const quality = this.settingsEl.querySelector('#set-quality') as HTMLSelectElement;
    const shadows = this.settingsEl.querySelector('#set-shadows') as HTMLInputElement;
    const res = this.settingsEl.querySelector('#set-res') as HTMLSelectElement;
    const hudScale = this.settingsEl.querySelector('#set-hudscale') as HTMLInputElement;
    const hudScaleV = this.settingsEl.querySelector('#set-hudscale-v') as HTMLElement;
    const hudOp = this.settingsEl.querySelector('#set-hudop') as HTMLInputElement;
    const hudOpV = this.settingsEl.querySelector('#set-hudop-v') as HTMLElement;
    const motion = this.settingsEl.querySelector('#set-motion') as HTMLInputElement;
    const tutor = this.settingsEl.querySelector('#set-tutor') as HTMLInputElement;
    const vol = this.settingsEl.querySelector('#set-vol') as HTMLInputElement;
    const volV = this.settingsEl.querySelector('#set-vol-v') as HTMLElement;

    const refresh = () => {
      sensV.textContent = `${Math.round(this.settings.sensitivity * 100)}%`;
      fovV.textContent = `${this.settings.fov}°`;
      volV.textContent = `${Math.round(this.settings.volume * 100)}%`;
      hudScaleV.textContent = `${Math.round(this.settings.hudScale * 100)}%`;
      hudOpV.textContent = `${Math.round(this.settings.hudOpacity * 100)}%`;
      // The preset owns these two; on Auto they are set while you play, so they rest greyed out.
      const auto = this.settings.quality === 'auto';
      quality.value = this.settings.quality;
      shadows.checked = this.settings.shadows;
      res.value = String(this.settings.pixelRatio);
      shadows.disabled = auto;
      res.disabled = auto;
    };
    const commit = () => {
      saveSettings(this.settings);
      this.applySettings(this.settings);
      refresh();
    };
    // Language is the one setting that rebuilds these panels; setLocale always
    // yields first, so this handler is long gone by the time that happens.
    lang.addEventListener('change', () => {
      this.settings.language = lang.value as LocalePreference;
      saveSettings(this.settings);
      void setLocale(resolveLocale(this.settings.language) as LocaleId);
    });
    sens.addEventListener('input', () => {
      this.settings.sensitivity = Number(sens.value);
      commit();
    });
    fov.addEventListener('input', () => {
      this.settings.fov = Number(fov.value);
      commit();
    });
    quality.addEventListener('change', () => {
      const q = quality.value as QualityChoice;
      this.settings.quality = q;
      if (q === 'low' || q === 'medium' || q === 'high') {
        this.settings.shadows = QUALITY[q].shadows;
        this.settings.pixelRatio = QUALITY[q].pixelRatio;
      }
      commit();
    });
    shadows.addEventListener('change', () => {
      this.settings.shadows = shadows.checked;
      this.settings.quality = presetFor(this.settings.shadows, this.settings.pixelRatio);
      commit();
    });
    hudScale.addEventListener('input', () => {
      this.settings.hudScale = Number(hudScale.value);
      commit();
    });
    hudOp.addEventListener('input', () => {
      this.settings.hudOpacity = Number(hudOp.value);
      commit();
    });
    motion.addEventListener('change', () => {
      this.settings.reducedMotion = motion.checked;
      commit();
    });
    tutor.addEventListener('change', () => {
      this.settings.tutorialHints = tutor.checked;
      commit();
    });
    vol.addEventListener('input', () => {
      this.settings.volume = Number(vol.value);
      commit();
    });
    res.addEventListener('change', () => {
      this.settings.pixelRatio = Number(res.value);
      this.settings.quality = presetFor(this.settings.shadows, this.settings.pixelRatio);
      commit();
    });
    refresh();
  }

  private mount(html: string): HTMLElement {
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    const el = wrap.firstElementChild as HTMLElement;
    document.body.appendChild(el);
    return el;
  }
}
