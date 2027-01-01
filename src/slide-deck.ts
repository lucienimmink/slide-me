import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { loadComponents } from './components.ts';
import { deckTitle, parseDeck } from './deck.ts';
import { makeEditable } from './editor.ts';
import { highlight } from './highlight.ts';
import { applySteps, renderDeck, renderHtml, type Slide } from './render.ts';
import { load, locate, type DeckLocation } from './source.ts';

type Direction = 'forward' | 'backward';
interface NavigationInfo {
  /** How many steps of the slide to show on arrival. */
  step: number;
  direction: Direction;
}

/** Web components on a slide, and everything in a `data-edit` element, handle clicks and the space bar themselves. */
const isLive = (target: EventTarget) =>
  target instanceof Element &&
  ((target.localName.includes('-') && target.localName !== 'slide-deck') || target.matches('[data-edit]'));

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Presents a Markdown deck. Renders into the light DOM: slides are ordinary page content, so the
 * theme, inline styles and web components in a deck all work without crossing a shadow boundary.
 */
@customElement('slide-deck')
export class SlideDeck extends LitElement {
  /** The name of a deck in `/contents`, or the URL of a Markdown file. */
  @property() deck = '';

  @state() private slides: Slide[] = [];
  @state() private index = 0;
  @state() private step = 0;
  @state() private overview = false;
  @state() private paused = false;
  @state() private error = '';

  @query('dialog') private help!: HTMLDialogElement;

  private listeners?: AbortController;
  /** A change whose view transition has yet to call it. */
  private pending?: () => void;
  /** Whether code was being edited when the pointer went down. */
  private editing = false;
  private swipe?: { x: number; y: number };

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    addEventListener('keydown', this.onKeydown, { signal });
    navigation.addEventListener('navigate', this.onNavigate, { signal });
    void this.open();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
  }

  private async open() {
    try {
      const location = locate(this.deck);
      const source = parseDeck(await load(location));
      const slides = renderDeck(source, location);
      document.title = deckTitle(source) ?? this.deck;
      if (source.meta.lang) document.documentElement.lang = source.meta.lang;
      this.index = Math.max(this.find(window.location.hash, slides), 0);
      this.slides = slides;
      await this.updateComplete;
      for (const code of this.querySelectorAll<HTMLElement>('pre > code')) highlight(code);
      for (const slide of slides) this.makeEditable(slide, location);
      await loadComponents(this, location.folder, source.meta.components);
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  /** Every html code block can be edited; the element with `data-edit` on the same slide shows the result. */
  private makeEditable(slide: Slide, location: DeckLocation) {
    const result = slide.content.querySelector('[data-edit]');
    for (const code of slide.content.querySelectorAll<HTMLElement>('pre > code[data-lang=html]')) {
      makeEditable(
        code,
        (html) => {
          result?.replaceChildren(...renderHtml(html, location).childNodes);
          if (result) void loadComponents(result, location.folder);
        },
        () => applySteps(slide, slide === this.slides[this.index] ? this.step : 0),
      );
    }
  }

  // -------------------------------------------------------------- navigation

  /** `#/3/1` is the second slide in the fourth stack. */
  private find(hash: string, slides = this.slides): number {
    const match = /^#\/(\d+)(?:\/(\d+))?$/.exec(hash);
    return match ? slides.findIndex(({ h, v }) => h === +match[1]! && v === +(match[2] ?? 0)) : hash ? -1 : 0;
  }

  /** Every slide change, be it a key, a link, the address bar or the back button, passes through here. */
  private onNavigate = (event: NavigateEvent) => {
    if (!event.canIntercept || !event.hashChange) return;
    const target = this.find(new URL(event.destination.url).hash);
    if (target < 0) return;
    const info = event.info as NavigationInfo | undefined;
    event.intercept({
      focusReset: 'manual',
      scroll: 'manual',
      handler: () =>
        this.transition(info?.direction ?? (target < this.index ? 'backward' : 'forward'), () => {
          this.index = target;
          this.step = info?.step ?? 0;
          this.overview = false;
        }),
    });
  };

  private async transition(direction: Direction, change: () => void) {
    this.settle();
    this.pending = change;
    const update = async () => {
      if (this.pending === change) this.settle();
      await this.updateComplete;
    };
    if (reducedMotion.matches || document.hidden) return update();
    const transition = document.startViewTransition({ update, types: [direction] });
    // A quick next key press skips the running animation, which is fine.
    transition.ready.catch(() => {});
    transition.finished.catch(() => {});
    await transition.updateCallbackDone;
  }

  /** Applies a pending change at once, so that keys pressed in quick succession all count. */
  private settle() {
    const change = this.pending;
    this.pending = undefined;
    change?.();
  }

  private goTo(index: number, direction: Direction = index < this.index ? 'backward' : 'forward', step = 0) {
    const slide = this.slides[index];
    if (!slide || index === this.index) {
      if (slide) this.overview = false;
      return;
    }
    const info: NavigationInfo = { direction, step };
    const result = navigation.navigate(`#/${slide.h}${slide.v ? `/${slide.v}` : ''}`, { history: 'replace', info });
    // These reject when the next navigation overtakes this one.
    result.committed?.catch(() => {});
    result.finished?.catch(() => {});
  }

  /** @param stacks jump to the next stack instead of the next slide */
  private next(stacks = false) {
    const slide = this.slides[this.index];
    if (!slide) return;
    if (!this.overview && this.step < slide.steps.length) this.step++;
    else this.goTo(stacks ? this.slides.findIndex(({ h }) => h === slide.h + 1) : this.index + 1);
  }

  private previous(stacks = false) {
    const slide = this.slides[this.index];
    if (!slide) return;
    if (!this.overview && this.step > 0) {
      this.step--;
      return;
    }
    const target = stacks ? this.slides.findIndex(({ h }) => h === slide.h - 1) : this.index - 1;
    // Going back shows a slide the way it was left.
    this.goTo(target, 'backward', this.slides[target]?.steps.length);
  }

  private vertical(delta: 1 | -1) {
    const slide = this.slides[this.index];
    if (!slide) return;
    if (this.slides[this.index + delta]?.h === slide.h) delta > 0 ? this.next() : this.previous();
    else if (!this.overview) this.step = Math.min(Math.max(this.step + delta, 0), slide.steps.length);
  }

  // -------------------------------------------------------------- input

  private onKeydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || this.help?.open) return;
    // Keys belong to whatever control is being used on the slide, also inside a web component.
    const path = event.composedPath();
    const target = path[0];
    if (target instanceof HTMLElement && target.isContentEditable) {
      // While editing, all keys are for the text, but for those of a presenter remote and the way out.
      if (event.key === 'Escape') {
        event.preventDefault();
        target.blur();
      }
      if (event.key !== 'PageDown' && event.key !== 'PageUp') return;
    } else if (target instanceof Element) {
      if (target.matches('input, textarea, select, video, audio, [role=tab], [role=slider]')) return;
      const inUse = target.matches('a, button, summary') || path.some(isLive);
      if (inUse && (event.key === ' ' || event.key === 'Enter')) return;
    }

    const actions: Record<string, () => void> = {
      ArrowRight: () => this.next(true),
      ArrowLeft: () => this.previous(true),
      ArrowDown: () => this.vertical(1),
      ArrowUp: () => this.vertical(-1),
      ' ': () => (event.shiftKey ? this.previous() : this.next()),
      Enter: () => (this.overview ? this.toggleOverview() : this.next()),
      PageDown: () => this.next(),
      PageUp: () => this.previous(),
      Home: () => this.goTo(0),
      End: () => this.goTo(this.slides.length - 1),
      Escape: () => this.toggleOverview(),
      o: () => this.toggleOverview(),
      f: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
      b: () => (this.paused = !this.paused),
      '.': () => (this.paused = !this.paused),
      '?': () => this.help.showModal(),
    };
    const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!action || !this.slides.length) return;
    event.preventDefault();
    this.settle();
    action();
  };

  /** A click anywhere on the slide is "next", except on something that has a use for it itself. */
  private onClick = (event: MouseEvent) => {
    // The click that ends editing does just that.
    if (this.overview || this.editing || event.defaultPrevented || !getSelection()?.isCollapsed) return;
    const path = event.composedPath();
    const inUse = path
      .slice(0, path.indexOf(event.currentTarget!))
      .some(
        (target) =>
          isLive(target) ||
          (target instanceof Element &&
            target.matches('a, button, input, select, textarea, label, summary, video, audio, iframe, [contenteditable]')),
      );
    if (inUse) return;
    this.settle();
    this.next();
  };

  private onPointerDown = (event: PointerEvent) => {
    this.editing = document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable;
    this.swipe = event.pointerType === 'touch' && event.isPrimary ? { x: event.clientX, y: event.clientY } : undefined;
  };

  private onPointerUp = (event: PointerEvent) => {
    if (!this.swipe || this.overview) return;
    const x = event.clientX - this.swipe.x;
    const y = event.clientY - this.swipe.y;
    this.swipe = undefined;
    if (Math.max(Math.abs(x), Math.abs(y)) < 50) return;
    if (Math.abs(x) > Math.abs(y)) x < 0 ? this.next(true) : this.previous(true);
    else this.vertical(y < 0 ? 1 : -1);
  };

  private toggleOverview() {
    void this.transition('forward', () => (this.overview = !this.overview));
  }

  // -------------------------------------------------------------- rendering

  protected override updated(changed: PropertyValues) {
    const slide = this.slides[this.index];
    if (!slide) return;
    document.documentElement.dataset.theme = slide.theme;

    const slides = changed.has('slides' as never) ? this.slides : [slide];
    for (const each of slides) applySteps(each, each === slide ? this.step : 0);

    if (changed.has('index' as never) || changed.has('slides' as never)) {
      for (const video of this.querySelectorAll<HTMLVideoElement>('video[data-autoplay]')) {
        if (slide.content.contains(video)) {
          // Browsers refuse sound before the first interaction; without it, playing is always allowed.
          video.play().catch(() => {
            video.muted = true;
            video.play().catch(() => {});
          });
        } else {
          video.pause();
          video.currentTime = 0;
        }
      }
    }
    if (this.overview && (changed.has('overview' as never) || changed.has('index' as never))) {
      this.querySelector('.slide[data-current]')?.scrollIntoView({ block: 'nearest' });
    }
  }

  protected override render() {
    if (this.error) {
      return html`<main class="message">
        <h1>This deck did not open</h1>
        <p role="alert">${this.error}</p>
        <p><a href="./">Choose another deck</a></p>
      </main>`;
    }
    const current = this.slides[this.index];
    if (!current) return html`<main class="message"><p role="status">Loading…</p></main>`;

    return html`
      <main
        class="slides"
        ?data-overview=${this.overview}
        ?inert=${this.paused}
        @click=${this.onClick}
        @pointerdown=${this.onPointerDown}
        @pointerup=${this.onPointerUp}
      >
        ${this.slides.map((slide, i) => this.renderSlide(slide, i))}
      </main>
      <a class="powered-by" href="https://www.teamrockstars.nl" ?hidden=${this.overview}>
        <img src="shared/images/trit.png" alt="Team Rockstars IT" />
      </a>
      <p class="visually-hidden" role="status">${this.label(current, this.index)}</p>
      <div class="blackout" ?hidden=${!this.paused}></div>
      ${this.slides.some(({ data }) => data.clippy)
        ? html`<clippy-element
            .speakText=${current.data.clippy ?? ''}
            ?data-shown=${current.data.clippy && !this.overview}
            ?inert=${!current.data.clippy}
          ></clippy-element>`
        : nothing}
      ${this.renderHelp()}
    `;
  }

  private label({ title }: Slide, i: number) {
    return `Slide ${i + 1} of ${this.slides.length}${title ? `: ${title}` : ''}`;
  }

  private renderSlide(slide: Slide, i: number) {
    const { data, background } = slide;
    return html`<section
      class="slide ${slide.className}"
      data-theme=${slide.theme}
      ?data-current=${i === this.index}
      aria-roledescription="slide"
      aria-label=${this.label(slide, i)}
      style=${data.backgroundColor ? `background-color: ${CSS.supports('color', data.backgroundColor) ? data.backgroundColor : ''}` : nothing}
    >
      ${data.backgroundEmoji
        ? html`<div class="background-emoji" aria-hidden="true">${data.backgroundEmoji}</div>`
        : nothing}
      ${background
        ? html`<img
            class="background-image"
            src=${background}
            alt=${data.backgroundAlt ?? ''}
            ?data-contain=${data.backgroundSize === 'contain'}
          />`
        : nothing}
      <div class="stage" ?inert=${this.overview}>${slide.content}</div>
      ${this.overview
        ? html`<button
            class="pick"
            aria-label="Go to ${this.label(slide, i)}"
            aria-current=${i === this.index ? 'true' : nothing}
            @click=${() => this.goTo(i)}
          ></button>`
        : nothing}
    </section>`;
  }

  private renderHelp() {
    const keys = [
      ['Space, Enter, PageDown, click', 'Next step or slide'],
      ['Shift+Space, PageUp', 'Previous step or slide'],
      ['← →', 'Previous or next slide, skipping vertical ones'],
      ['↑ ↓', 'Previous or next vertical slide'],
      ['Home, End', 'First or last slide'],
      ['Esc, O', 'Overview'],
      ['F', 'Full screen'],
      ['B, .', 'Black screen'],
      ['?', 'This list'],
    ];
    return html`<dialog class="help" closedby="any" aria-labelledby="help-title">
      <h2 id="help-title">Keyboard</h2>
      <dl>
        ${keys.map(([key, action]) => html`<div><dt>${key}</dt><dd>${action}</dd></div>`)}
      </dl>
      <form method="dialog"><button>Close</button></form>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'slide-deck': SlideDeck;
  }
}
