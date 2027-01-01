/** Splits a Markdown file into slides. No DOM in here, so this also runs in Node. */

export interface SlideSource {
  /** Horizontal position, zero-based. */
  h: number;
  /** Position within a vertical stack, zero-based. */
  v: number;
  markdown: string;
  notes: string;
}

export interface DeckSource {
  /** `key: value` pairs from an optional front matter block. */
  meta: Record<string, string>;
  slides: SlideSource[];
}

const SEPARATOR = /^---\s*$/;
const VERTICAL_SEPARATOR = /^--\s*$/;
const NOTES = /^notes?:\s*/i;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

export function parseDeck(source: string): DeckSource {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const meta = frontMatter(lines);

  const slides: SlideSource[] = [];
  let h = 0;
  let v = 0;
  let body: string[] = [];
  let notes: string[] | undefined;
  let fence: string | undefined;

  const flush = () => {
    slides.push({ h, v, markdown: body.join('\n').trim(), notes: notes?.join('\n').trim() ?? '' });
    body = [];
    notes = undefined;
  };

  for (const line of lines) {
    const marker = FENCE.exec(line);
    if (marker) {
      if (!fence) fence = marker[1]!;
      else if (marker[1]!.startsWith(fence) && !marker[2]!.trim()) fence = undefined;
    }
    if (!fence && SEPARATOR.test(line)) {
      flush();
      h++;
      v = 0;
    } else if (!fence && VERTICAL_SEPARATOR.test(line)) {
      flush();
      v++;
    } else if (!fence && !notes && NOTES.test(line)) {
      notes = [line.replace(NOTES, '')];
    } else {
      (notes ?? body).push(line);
    }
  }
  flush();

  // A separator at the very end of a file is no reason for an empty last slide.
  const last = slides.at(-1)!;
  if (slides.length > 1 && !last.markdown && !last.notes) slides.pop();
  return { meta, slides };
}

/** Removes a leading front matter block from `lines` and returns its values. */
function frontMatter(lines: string[]): Record<string, string> {
  if (!SEPARATOR.test(lines[0] ?? '')) return {};
  const end = lines.findIndex((line, i) => i > 0 && SEPARATOR.test(line));
  const pairs = lines.slice(1, Math.max(end, 1)).map((line) => /^([\w-]+):\s*(.*?)\s*$/.exec(line));
  if (end < 2 || pairs.some((pair, i) => !pair && lines[i + 1]!.trim())) return {};
  lines.splice(0, end + 1);
  return Object.fromEntries(
    pairs.filter((pair) => pair !== null).map((pair) => [pair[1]!, pair[2]!.replace(/^(["'])(.*)\1$/, '$2')]),
  );
}

/** The deck's title: front matter first, then the first heading. */
export function deckTitle({ meta, slides }: DeckSource): string | undefined {
  if (meta.title) return meta.title;
  for (const { markdown } of slides) {
    const heading = /^#{1,6}\s+(.+)$/m.exec(markdown)?.[1];
    if (heading) {
      return heading
        .replace(/<!--.*?-->|<[^>]*>/g, '')
        .replace(/[*_`]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }
  }
  return undefined;
}
