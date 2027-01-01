/** Lightweight tokenizers for syntax highlighting. They colour code; they do not validate it. */

export const TOKEN_TYPES = [
  'comment', 'string', 'number', 'literal', 'keyword', 'type', 'function', 'tag', 'attribute', 'variable', 'meta',
] as const;
export type TokenType = (typeof TOKEN_TYPES)[number];
export interface Token {
  type: TokenType;
  start: number;
  end: number;
}

type Rule = [TokenType | null, RegExp];

const words = (list: string) => new RegExp(String.raw`(?<![\w$.-])(?:${list.trim().replace(/\s+/g, '|')})(?![\w$-])`, 'y');
const STRING = /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/y;
const NUMBER = /(?<![\w$])(?:0[xob][\da-f_]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)n?/iy;

const JS: Rule[] = [
  ['comment', /\/\/.*|\/\*[\s\S]*?\*\//y],
  ['string', STRING],
  ['string', /(?<=(?:^|[=(,:[!&|?{};]|return)\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y],
  ['meta', /@[\w$]+/y],
  ['tag', /(?<![\w$)\]])<\/?(?:[A-Za-z][\w.-]*)?|(?<=[\w"'}]\s*)\/?>(?=\s*(?:$|[<{]))/my],
  ['number', NUMBER],
  ['literal', words('true false null undefined NaN Infinity')],
  ['keyword', words(`abstract as async await break case catch class const constructor continue debugger declare default
    delete do else enum export extends finally for from function get if implements import in instanceof interface let
    new of private protected public readonly return satisfies set static super switch this throw try type typeof var
    void while with yield`)],
  ['function', /[A-Za-z_$][\w$]*(?=\s*(?:\(|`|=\s*(?:async\s*)?(?:\([^()]*\)|[\w$]+)\s*=>))/y],
  ['type', /(?<![\w$])[A-Z][\w$]*/y],
  [null, /[\w$]+/y],
];

const JSON_RULES: Rule[] = [
  ['comment', /\/\/.*|\/\*[\s\S]*?\*\//y],
  ['attribute', /"(?:\\.|[^"\\\n])*"(?=\s*:)/y],
  ['string', STRING],
  ['number', /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/iy],
  ['literal', words('true false null')],
];

const CSS_RULES: Rule[] = [
  ['comment', /\/\*[\s\S]*?\*\//y],
  ['string', STRING],
  ['keyword', /@[\w-]+|!important/y],
  ['variable', /--[\w-]+/y],
  ['attribute', /(?<=(?:^|[{;])\s*)[\w-]+(?=\s*:\s)/y],
  ['number', /#[\da-f]{3,8}\b|(?<![\w-])[+-]?(?:\d+\.?\d*|\.\d+)(?:%|[a-z]+)?/iy],
  ['function', /[\w-]+(?=\()/y],
  ['type', /::?[\w-]+|\.[a-z_][\w-]*|#[a-z_][\w-]*/iy],
  [null, /[\w-]+/y],
];

const SHELL: Rule[] = [
  ['comment', /(?<=^|\s)#.*/my],
  ['string', STRING],
  ['variable', /\$(?:\w+|\{[^}]*\})/y],
  ['attribute', /(?<=\s)--?[a-z][\w-]*/iy],
  ['meta', /\[[^\]\n]+\]|<[^>\n]+>/y],
  ['function', /(?<=(?:^|[|;&]|\$\()[ \t]*)[\w./-]+/my],
  ['number', /(?<![\w.-])\d+(?![\w.-])/y],
  [null, /[\w./-]+/y],
];

const GENERIC: Rule[] = [
  ['comment', /\/\/.*|\/\*[\s\S]*?\*\/|(?<=^|\s)#.*/my],
  ['string', STRING],
  ['number', NUMBER],
  ['literal', words('true false null nil None True False')],
  ['keyword', words(`abstract async await break case catch class const continue def do elif else enum export extends
    final finally fn for foreach from func function if implements import in interface is lambda let match mut namespace
    new override package private protected public pub return select static struct super switch this throw throws trait
    try type use using var virtual void where while with yield`)],
  ['function', /[A-Za-z_]\w*(?=\()/y],
  ['type', /(?<!\w)[A-Z]\w*/y],
  [null, /\w+/y],
];

const ALIASES: Record<string, Rule[]> = {
  js: JS, jsx: JS, ts: JS, tsx: JS, mjs: JS, javascript: JS, typescript: JS,
  json: JSON_RULES, jsonc: JSON_RULES,
  css: CSS_RULES, scss: CSS_RULES,
  sh: SHELL, bash: SHELL, zsh: SHELL, shell: SHELL, console: SHELL,
};
const PLAIN = new Set(['', 'text', 'txt', 'plain', 'plaintext']);
const MARKUP = new Set(['html', 'xml', 'svg', 'vue', 'svelte']);

export function tokenize(code: string, lang = ''): Token[] {
  lang = lang.toLowerCase();
  if (PLAIN.has(lang)) return [];
  const tokens: Token[] = [];
  if (MARKUP.has(lang)) markup(code, tokens);
  else scan(code, 0, ALIASES[lang] ?? GENERIC, tokens, false);
  return tokens;
}

/** @returns where scanning stopped: the end, or the `}` that closes a template expression. */
function scan(code: string, from: number, rules: Rule[], tokens: Token[], untilBrace: boolean): number {
  let depth = 0;
  let i = from;
  next: while (i < code.length) {
    if (rules === JS) {
      if (code[i] === '`') {
        i = template(code, i, tokens);
        continue;
      }
      if (untilBrace && code[i] === '{') depth++;
      if (untilBrace && code[i] === '}' && depth-- === 0) return i;
    }
    for (const [type, pattern] of rules) {
      pattern.lastIndex = i;
      const length = pattern.exec(code)?.[0].length;
      if (!length) continue;
      if (type) tokens.push({ type, start: i, end: i + length });
      i += length;
      continue next;
    }
    i++;
  }
  return i;
}

/** A template literal: string parts, with `${…}` scanned as code. */
function template(code: string, from: number, tokens: Token[]): number {
  let start = from;
  let i = from + 1;
  while (i < code.length && code[i] !== '`') {
    if (code[i] === '\\') i += 2;
    else if (code.startsWith('${', i)) {
      tokens.push({ type: 'string', start, end: i });
      start = i = Math.min(scan(code, i + 2, JS, tokens, true) + 1, code.length);
    } else i++;
  }
  const end = Math.min(i + 1, code.length);
  if (end > start) tokens.push({ type: 'string', start, end });
  return end;
}

function markup(code: string, tokens: Token[]): void {
  const pattern = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][\w:.-]*(?:"[^"]*"|'[^']*'|[^'">])*>/g;
  for (let match; (match = pattern.exec(code)); ) {
    const text = match[0];
    const start = match.index;
    if (text.startsWith('<!')) {
      tokens.push({ type: text.startsWith('<!--') ? 'comment' : 'meta', start, end: start + text.length });
      continue;
    }
    const name = /^<\/?[\w:.-]+/.exec(text)![0].length;
    tokens.push({ type: 'tag', start, end: start + name });
    for (const part of text.slice(name).matchAll(/("[^"]*"|'[^']*')|[^\s=\/>"']+|\/?>$/g)) {
      const at = start + name + part.index;
      const type = part[1] ? 'string' : /^\/?>$/.test(part[0]) ? 'tag' : 'attribute';
      tokens.push({ type, start: at, end: at + part[0].length });
    }
    const raw = /^<(script|style)\b/i.exec(text)?.[1]?.toLowerCase();
    if (raw) {
      const close = code.toLowerCase().indexOf(`</${raw}`, pattern.lastIndex);
      const end = close < 0 ? code.length : close;
      const offset = pattern.lastIndex;
      const inner: Token[] = [];
      scan(code.slice(offset, end), 0, raw === 'script' ? JS : CSS_RULES, inner, false);
      tokens.push(...inner.map((t) => ({ ...t, start: t.start + offset, end: t.end + offset })));
      pattern.lastIndex = end;
    }
  }
}
