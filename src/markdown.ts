/**
 * A small Markdown-to-HTML converter covering what slides need: headings, paragraphs, lists,
 * quotes, fenced code, tables, emphasis, links, images and raw HTML (including web components).
 *
 * It does NOT sanitise: raw HTML passes through. See render.ts for how untrusted decks are handled.
 */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPES[c]!);

/** Like escapeHtml, but leaves existing entities such as `&lt;` alone. */
const escapeText = (text: string) =>
  text.replace(/&(?!#?\w+;)/g, '&amp;').replace(/[<>"]/g, (c) => ESCAPES[c]!);

// ---------------------------------------------------------------- inline

const ATOM = new RegExp(
  [
    String.raw`\\(?<escaped>[!-\/:-@\[-\x60{-~])`,
    String.raw`(?<hardBreak>\\\n| {2,}\n)`,
    '(?<ticks>`+)(?<code>[^`]|[^`][\\s\\S]*?[^`])\\k<ticks>(?!`)',
    String.raw`(?<comment><!--[\s\S]*?-->)`,
    String.raw`<(?<autolink>(?:https?:\/\/|mailto:)[^\s<>]+)>`,
    String.raw`(?<tag><\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^'">])*>)`,
  ].join('|'),
  'g',
);

const TARGET =
  /\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*(<[^>\n]*>|(?:[^\s()]|\([^\s()]*\))*)(?:\s+(?:"([^"]*)"|'([^']*)'))?\s*\)/.source;
const IMAGE = new RegExp(`!${TARGET}`, 'g');
const LINK = new RegExp(`(?<!!)${TARGET}`, 'g');

const WORD = String.raw`[\p{L}\p{N}_]`;
const EMPHASIS: [RegExp, string][] = [
  [/\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*(?!\*)/g, 'strong'],
  [new RegExp(String.raw`(?<!${WORD})__(?=\S)([\s\S]+?)(?<=\S)__(?!${WORD})`, 'gu'), 'strong'],
  [/\*(?=[^\s*])([^*]*[^\s*])\*/g, 'em'],
  [new RegExp(String.raw`(?<!${WORD})_(?=\S)([\s\S]*?[^\s_])_(?!${WORD})`, 'gu'), 'em'],
  [/~~(?=\S)([\s\S]+?)(?<=\S)~~/g, 'del'],
];

export function inline(source: string): string {
  // Finished HTML is stashed behind private-use characters, so later passes cannot touch it.
  const stash: string[] = [];
  const keep = (html: string) => `\uE000${stash.push(html) - 1}\uE001`;
  const restore = (text: string): string =>
    text.replace(/\uE000(\d+)\uE001/g, (_, i) => restore(stash[+i]!));

  let text = source.replace(/[\uE000\uE001]/g, '').replace(ATOM, (match, ...args) => {
    const g = args.at(-1) as Record<string, string | undefined>;
    if (g.escaped) return keep(escapeHtml(g.escaped));
    if (g.hardBreak) return keep('<br>\n');
    if (g.code !== undefined) {
      const code = g.code.replace(/\n/g, ' ').replace(/^ (.*\S.*) $/, '$1');
      return keep(`<code>${escapeHtml(code)}</code>`);
    }
    if (g.autolink) return keep(`<a href="${escapeHtml(g.autolink)}">${escapeHtml(g.autolink)}</a>`);
    return keep(match);
  });

  const attributes = (name: string, url: string, title?: string) =>
    `${name}="${escapeText(url.replace(/^<|>$/g, ''))}"` + (title ? ` title="${escapeText(title)}"` : '');

  text = text.replace(IMAGE, (_, label: string, url: string, t1?: string, t2?: string) => {
    const alt = escapeText(restore(label).replace(/<[^>]*>/g, ''));
    return keep(`<img ${attributes('src', url, t1 ?? t2)} alt="${alt}">`);
  });
  text = text.replace(LINK, (_, label: string, url: string, t1?: string, t2?: string) =>
    `${keep(`<a ${attributes('href', url, t1 ?? t2)}>`)}${label}${keep('</a>')}`);

  text = escapeText(text);
  for (const [pattern, tag] of EMPHASIS) text = text.replace(pattern, `<${tag}>$1</${tag}>`);
  return restore(text);
}

// ---------------------------------------------------------------- blocks

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`]*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])(?:( +)(.*)|\s*)$/;
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/** `[comment]: <> (text)` and `[//]: # (text)`: a link definition to nowhere, used as a comment. */
const MARKDOWN_COMMENT = /^ {0,3}\[[^\]]+\]:\s*(?:<>|#)(?:\s.*)?$/;

const HTML_RAW = /^ {0,3}<(script|pre|style|textarea)\b/i;
const HTML_COMMENT = /^ {0,3}<!--/;
const HTML_BLOCK =
  /^ {0,3}<\/?(?:address|article|aside|blockquote|center|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|iframe|li|main|menu|nav|ol|p|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)(?=[\s/>]|$)/i;
/** A line holding just tags, e.g. `<my-chart data="…"></my-chart>` or an opening tag spanning lines. */
const HTML_CUSTOM = /^ {0,3}<\/?[a-z][a-z0-9]*-[\w.-]*(?:[^>]*$|.*>\s*$)/;
const HTML_LONE_TAG = /^ {0,3}<\/?[a-zA-Z][\w-]*(?:"[^"]*"|'[^']*'|[^'">])*>\s*$/;

const blank = (line: string | undefined) => line === undefined || !line.trim();

const interruptsParagraph = (line: string) => {
  const item = ITEM.exec(line);
  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    RULE.test(line) ||
    QUOTE.test(line) ||
    HTML_RAW.test(line) ||
    HTML_COMMENT.test(line) ||
    HTML_BLOCK.test(line) ||
    (item !== null && Boolean(item[4]) && (!/\d/.test(item[2]!) || parseInt(item[2]!) === 1))
  );
};

export const markdown = (source: string): string =>
  blocks(source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'), false);

/** @param tight render paragraphs without `<p>`, as in compact lists */
function blocks(lines: string[], tight: boolean): string {
  const out: string[] = [];
  let i = 0;

  /** Consumes lines up to and including the first one matching `end`. */
  const takeThrough = (end: RegExp) => {
    const start = i;
    while (i < lines.length && !end.test(lines[i]!)) i++;
    return lines.slice(start, ++i).join('\n');
  };
  const takeUntilBlank = () => {
    const start = i;
    while (!blank(lines[i])) i++;
    return lines.slice(start, i).join('\n');
  };

  while (i < lines.length) {
    const line = lines[i]!;
    let match: RegExpExecArray | null;

    if (blank(line) || MARKDOWN_COMMENT.test(line)) {
      i++;
    } else if ((match = FENCE.exec(line))) {
      const indent = line.search(/\S/);
      const close = new RegExp(`^ {0,3}${match[1]![0]}{${match[1]!.length},}\\s*$`);
      const body: string[] = [];
      for (i++; i < lines.length && !close.test(lines[i]!); i++) {
        body.push(lines[i]!.replace(new RegExp(`^ {0,${indent}}`), ''));
      }
      i++;
      out.push(codeBlock(match[2]!, body.join('\n')));
    } else if ((match = HEADING.exec(line))) {
      const level = match[1]!.length;
      out.push(`<h${level}>${inline(match[2] ?? '')}</h${level}>`);
      i++;
    } else if (RULE.test(line)) {
      out.push('<hr>');
      i++;
    } else if (QUOTE.test(line)) {
      const body: string[] = [];
      while (!blank(lines[i]) && (QUOTE.test(lines[i]!) || !interruptsParagraph(lines[i]!))) {
        body.push(lines[i++]!.replace(QUOTE, ''));
      }
      out.push(`<blockquote>\n${blocks(body, false)}\n</blockquote>`);
    } else if (ITEM.test(line)) {
      out.push(list());
    } else if ((match = HTML_RAW.exec(line))) {
      out.push(takeThrough(new RegExp(`</${match[1]}>`, 'i')));
    } else if (HTML_COMMENT.test(line)) {
      out.push(takeThrough(/-->/));
    } else if (HTML_BLOCK.test(line) || HTML_CUSTOM.test(line) || HTML_LONE_TAG.test(line)) {
      out.push(takeUntilBlank());
    } else if (line.includes('|') && lines[i + 1]?.includes('-') && TABLE_DELIMITER.test(lines[i + 1]!)) {
      out.push(table());
    } else {
      const start = i++;
      while (!blank(lines[i]) && !interruptsParagraph(lines[i]!)) i++;
      const text = inline(lines.slice(start, i).map((l) => l.trimStart()).join('\n').trimEnd());
      out.push(tight ? text : `<p>${text}</p>`);
    }
  }
  return out.join('\n');

  function list(): string {
    const first = ITEM.exec(lines[i]!)!;
    const ordered = /\d/.test(first[2]!);
    const delimiter = first[2]!.at(-1);
    const items: string[][] = [];
    let loose = false;

    while (i < lines.length) {
      const item = ITEM.exec(lines[i]!);
      if (!item || item[2]!.at(-1) !== delimiter || RULE.test(lines[i]!)) break;
      const spaces = item[3]?.length ?? 1;
      const indent = item[1]!.length + item[2]!.length + (spaces > 4 ? 1 : spaces);
      const body = [item[4] ?? ''];
      i++;
      while (i < lines.length) {
        const next = lines[i]!;
        if (blank(next)) {
          // A blank line only belongs to this item when indented content follows.
          let ahead = i;
          while (ahead < lines.length && blank(lines[ahead])) ahead++;
          if (ahead === lines.length || lines[ahead]!.search(/\S/) < indent) break;
          body.push('');
          loose = true;
          i++;
        } else if (next.search(/\S/) >= indent) {
          body.push(next.slice(indent));
          i++;
        } else if (!blank(lines[i - 1]) && !ITEM.test(next) && !interruptsParagraph(next)) {
          body.push(next.trimStart());
          i++;
        } else break;
      }
      items.push(body);

      let ahead = i;
      while (ahead < lines.length && blank(lines[ahead])) ahead++;
      const following = lines[ahead] === undefined ? null : ITEM.exec(lines[ahead]!);
      if (ahead > i && following && following[2]!.at(-1) === delimiter) {
        loose = true;
        i = ahead;
      }
    }

    const tag = ordered ? 'ol' : 'ul';
    const start = ordered && parseInt(first[2]!) !== 1 ? ` start="${parseInt(first[2]!)}"` : '';
    return `<${tag}${start}>\n${items.map((body) => `<li>${blocks(body, !loose)}</li>`).join('\n')}\n</${tag}>`;
  }

  function table(): string {
    const cells = (row: string) =>
      row
        .trim()
        .replace(/^\||(?<!\\)\|$/g, '')
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim().replaceAll('\\|', '|'));
    const head = cells(lines[i]!);
    const align = cells(lines[i + 1]!).map((cell) =>
      cell.endsWith(':') ? (cell.startsWith(':') ? 'center' : 'end') : '',
    );
    const row = (tag: string, values: string[]) =>
      `<tr>${head
        .map((_, n) => {
          const style = align[n] ? ` style="text-align: ${align[n]}"` : '';
          return `<${tag}${style}>${inline(values[n] ?? '')}</${tag}>`;
        })
        .join('')}</tr>`;
    const body: string[] = [];
    for (i += 2; !blank(lines[i]) && !interruptsParagraph(lines[i]!); i++) {
      body.push(row('td', cells(lines[i]!)));
    }
    return `<table>\n<thead>${row('th', head)}</thead>\n<tbody>${body.join('\n')}</tbody>\n</table>`;
  }
}

/** Info string: a language, optionally followed by line steps, e.g. `js[0|5,9|12-14]`. */
function codeBlock(info: string, code: string): string {
  const [, lang = '', lines] = /^([^\s[]*)\s*(?:\[([\d\s,|-]*)\])?/.exec(info.trim())!;
  const attributes =
    (lang ? ` data-lang="${escapeHtml(lang)}"` : '') + (lines ? ` data-lines="${escapeHtml(lines)}"` : '');
  return `<pre><code${attributes}>${escapeHtml(code)}</code></pre>`;
}
