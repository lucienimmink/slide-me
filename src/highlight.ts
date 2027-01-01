import { TOKEN_TYPES, tokenize } from './tokenize.ts';

/**
 * Syntax highlighting with the CSS Custom Highlight API: colours are painted on text ranges,
 * so the code stays plain text instead of a pile of `<span>`s. Colours are in shared/css/code.css.
 */
export function highlight(root: ParentNode): void {
  const highlights = Object.fromEntries(TOKEN_TYPES.map((type) => [type, new Highlight()]));

  for (const code of root.querySelectorAll<HTMLElement>('code[data-lang]')) {
    // splitLines() left one text node per line.
    const nodes = Array.from(code.children, (line) => line.firstChild as Text);
    let line = 0;
    let offset = 0;
    for (const { type, start, end } of tokenize(code.textContent, code.dataset.lang)) {
      // Tokens arrive in order, and may span lines.
      while (line < nodes.length && offset + nodes[line]!.length <= start) offset += nodes[line++]!.length;
      for (let i = line, at = offset; i < nodes.length && at < end; at += nodes[i++]!.length) {
        const node = nodes[i]!;
        highlights[type]!.add(
          new StaticRange({
            startContainer: node,
            startOffset: Math.max(start - at, 0),
            endContainer: node,
            endOffset: Math.min(end - at, node.length),
          }),
        );
      }
    }
  }
  for (const [type, ranges] of Object.entries(highlights)) CSS.highlights.set(`code-${type}`, ranges);
}
