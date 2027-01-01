import { TOKEN_TYPES, tokenize } from './tokenize.ts';

/**
 * Syntax highlighting with the CSS Custom Highlight API: colours are painted on text ranges,
 * so the code stays plain text instead of a pile of `<span>`s, and can be edited while coloured.
 * Colours are in shared/css/code.css.
 */
const highlights = Object.fromEntries(TOKEN_TYPES.map((type) => [type, new Highlight()]));
for (const [type, ranges] of Object.entries(highlights)) CSS.highlights.set(`code-${type}`, ranges);

const painted = new WeakMap<HTMLElement, [Highlight, StaticRange][]>();

/** Colours one code block, replacing what an earlier call did. */
export function highlight(code: HTMLElement): void {
  for (const [ranges, range] of painted.get(code) ?? []) ranges.delete(range);
  const added: [Highlight, StaticRange][] = [];
  painted.set(code, added);

  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  let first = 0;
  let offset = 0;
  for (const { type, start, end } of tokenize(code.textContent, code.dataset.lang)) {
    // Tokens arrive in order, and may span text nodes.
    while (first < nodes.length && offset + nodes[first]!.length <= start) offset += nodes[first++]!.length;
    for (let i = first, at = offset; i < nodes.length && at < end; at += nodes[i++]!.length) {
      const node = nodes[i]!;
      const range = new StaticRange({
        startContainer: node,
        startOffset: Math.max(start - at, 0),
        endContainer: node,
        endOffset: Math.min(end - at, node.length),
      });
      highlights[type]!.add(range);
      added.push([highlights[type]!, range]);
    }
  }
}
