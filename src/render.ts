import type { DeckSource } from './deck.ts';
import { markdown } from './markdown.ts';
import type { DeckLocation } from './source.ts';

/** One press of "next": reveals elements, or moves a code block on to its next lines. */
export type Step = Element[] | { code: HTMLElement; range: number };

export interface Slide {
  h: number;
  v: number;
  title: string;
  /** The `data-*` values of the `.slide` comment. */
  data: DOMStringMap;
  className: string;
  theme: string;
  background?: string;
  notes: string;
  content: HTMLElement;
  steps: Step[];
}

const ELEMENT_COMMENT = /^\s*\.element:\s*([\s\S]*)$/;
const SLIDE_COMMENT = /^\s*\.slide:\s*([\s\S]*)$/;
const ATTRIBUTE = /([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
const URL_ATTRIBUTES = ['src', 'href', 'poster'];

export function renderDeck(deck: DeckSource, location: DeckLocation): Slide[] {
  let theme = deck.meta.theme ?? 'black';
  return deck.slides.map(({ h, v, markdown: source, notes }) => {
    const body = renderHtml(markdown(source), location);
    const { dataset: data, className } = body;
    theme = data.theme ?? theme;
    const background = data.backgroundImage && resolve(data.backgroundImage, location);
    const content = document.createElement('div');
    content.className = 'content';
    content.append(...body.childNodes);

    for (const video of content.querySelectorAll('video')) video.preload = 'metadata';
    for (const code of content.querySelectorAll<HTMLElement>('pre > code')) splitLines(code);

    const heading = content.querySelector('h1, h2, h3, h4, h5, h6')?.textContent;
    const title = (heading ?? data.backgroundAlt ?? content.querySelector('img')?.alt ?? '').replace(/\s+/g, ' ').trim();
    return { h, v, title, data, className, theme, background, notes, content, steps: collectSteps(content) };
  });
}

/** HTML from a deck, safe to put on the page. */
export function renderHtml(html: string, location: DeckLocation): HTMLElement {
  const body = parse(html, location.trusted);
  resolveUrls(body, location);
  return body;
}

/**
 * Parses into an inert document: no scripts run and nothing loads until the nodes are adopted.
 * The `.slide` attributes end up on the returned `<body>`.
 */
function parse(html: string, trusted: boolean): HTMLElement {
  // Not Document.parseHTMLUnsafe(): in Chromium 156 that drops comments, and with them all attributes.
  // Without an explicit <body>, a leading comment or <style> would end up outside of it.
  const { body } = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');
  applyComments(body);
  if (trusted) return body;

  // A deck from elsewhere gets sanitised, after its comments are applied since those set attributes too.
  const parser = Document as unknown as DocumentConstructor;
  if (!parser.parseHTML) {
    throw new Error('This browser lacks the HTML Sanitizer API, which is needed to open decks from elsewhere safely.');
  }
  // A blocklist, as web components must survive. Scripts, handlers and frames are always removed.
  const sanitizer = new Sanitizer({
    removeElements: ['style', 'link', 'meta', 'base', 'form', 'template'],
    removeAttributes: ['name'],
  });
  const safe = parser.parseHTML(`<!doctype html><body>${body.innerHTML}`, { sanitizer }).body;
  for (const { name, value } of body.attributes) {
    if (name === 'class' || name.startsWith('data-')) safe.setAttribute(name, value);
  }
  return safe;
}

/** Applies and removes `<!-- .element: … -->` and `<!-- .slide: … -->` comments. */
function applyComments(body: HTMLElement): void {
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
  const comments: Comment[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode as Comment);

  for (const comment of comments) {
    const slide = SLIDE_COMMENT.exec(comment.data)?.[1];
    const element = ELEMENT_COMMENT.exec(comment.data)?.[1];
    const target = slide !== undefined ? body : commentTarget(comment);
    for (const [, name, double, single] of (slide ?? element ?? '').matchAll(ATTRIBUTE)) {
      const value = double ?? single ?? '';
      if (name === 'class') target.classList.add(...value.split(/\s+/).filter(Boolean));
      else target.setAttribute(name!, value);
    }
    comment.remove();
  }
}

/** The element right before the comment (`<br>` aside), or the parent when text precedes it. */
function commentTarget(comment: Comment): Element {
  let node = comment.previousSibling;
  while (node && ((node.nodeType === Node.TEXT_NODE && !node.nodeValue!.trim()) || node.nodeName === 'BR')) {
    node = node.previousSibling;
  }
  return node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : comment.parentElement!;
}

function resolve(url: string, { base, root, shared }: DeckLocation): string {
  if (shared && url.startsWith('/shared/')) return new URL(url.slice('/shared/'.length), shared).href;
  if (/^\/(?!\/)/.test(url)) return new URL(url.slice(1), root).href;
  return URL.canParse(url, base) ? new URL(url, base).href : url;
}

function resolveUrls(body: HTMLElement, location: DeckLocation): void {
  for (const name of URL_ATTRIBUTES) {
    for (const element of body.querySelectorAll(`[${name}]`)) {
      const value = element.getAttribute(name)!.trim();
      // `#/3` links to a slide.
      if (value && !value.startsWith('#')) element.setAttribute(name, resolve(value, location));
    }
  }
}

/** Wraps every line in an element, so that lines can be dimmed and scrolled to. */
export function splitLines(code: HTMLElement): void {
  const lines = code.textContent.replace(/\n$/, '').split('\n').map((text) => {
    const line = document.createElement('span');
    line.className = 'line';
    line.textContent = `${text}\n`;
    return line;
  });
  code.replaceChildren(...lines);
}

/** Undoes splitLines(). @returns whether there was something to undo */
export function joinLines(code: HTMLElement): boolean {
  if (!code.querySelector('.line')) return false;
  code.textContent = code.textContent;
  return true;
}

/** `"0|5,9|12-14"` → the line numbers per step; an empty set means "everything". */
export const lineSteps = (code: HTMLElement): Set<number>[] =>
  (code.dataset.lines ?? '').split('|').map((step) => {
    const numbers = step.split(',').flatMap((part) => {
      const [from = 0, to = from] = part.split('-').map(Number);
      return Array.from({ length: Math.min(Math.max(to - from + 1, 0), 10_000) }, (_, i) => from + i);
    });
    return new Set(numbers.filter((n) => n > 0));
  });

function collectSteps(content: HTMLElement): Step[] {
  const steps: { order: number; step: Step }[] = [];
  const groups = new Map<string, Element[]>();
  let order = 0;
  for (const element of content.querySelectorAll<HTMLElement>('.fragment, code[data-lines]')) {
    if (element.classList.contains('fragment')) {
      const color = /(?:^|\s)highlight-(?:current-)?([a-z]+)(?:\s|$)/.exec(element.className)?.[1];
      if (color) element.style.setProperty('--highlight', `var(--highlight-${color}, ${color})`);

      const index = element.dataset.fragmentIndex;
      const group = index === undefined ? undefined : groups.get(index);
      if (group) group.push(element);
      else {
        const step = [element];
        if (index !== undefined) groups.set(index, step);
        steps.push({ order: index === undefined ? order : Number(index), step });
      }
    }
    if (element.matches('code[data-lines]')) {
      lineSteps(element).forEach((_, range) => range && steps.push({ order, step: { code: element, range } }));
    }
    order++;
  }
  return steps.sort((a, b) => a.order - b.order).map(({ step }) => step);
}

/** Shows a slide as it is after `count` steps. */
export function applySteps({ steps, content }: Slide, count: number): void {
  const ranges = new Map<HTMLElement, number>();
  steps.forEach((step, i) => {
    if (Array.isArray(step)) {
      const state = i >= count ? 'pending' : i === count - 1 ? 'current' : 'past';
      for (const element of step) element.setAttribute('data-step', state);
    } else if (i < count) ranges.set(step.code, step.range);
  });
  for (const code of content.querySelectorAll<HTMLElement>('code[data-lines]')) {
    const active = lineSteps(code)[ranges.get(code) ?? 0]!;
    const lines = [...code.children] as HTMLElement[];
    lines.forEach((line, i) => line.classList.toggle('dimmed', active.size > 0 && !active.has(i + 1)));

    const first = lines[Math.min(...active) - 1];
    const last = lines[Math.min(Math.max(...active), lines.length) - 1];
    if (first && last) {
      const middle = (first.offsetTop + last.offsetTop + last.offsetHeight) / 2;
      const top = Math.min(middle - code.clientHeight / 2, first.offsetTop);
      code.scrollTo({ top, behavior: 'smooth' });
    } else code.scrollTo({ top: 0 });
  }
}
