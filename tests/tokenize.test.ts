import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tokenize } from '../src/tokenize.ts';

const show = (code: string, lang: string) =>
  tokenize(code, lang).map((t) => `${t.type}:${code.slice(t.start, t.end)}`);

test('template literals, with code in expressions', () => {
  assert.deepEqual(show('html`<p>${a ? `x${1}` : {b: 2}}</p>`', 'js'),
    ['function:html', 'string:`<p>', 'string:`x', 'number:1', 'string:`', 'number:2', 'string:</p>`']);
});

test('unterminated templates do not hang or overrun', () => {
  for (const code of ['`abc', '`a${', '`a${b', '`\\']) {
    for (const t of tokenize(code, 'js')) assert.ok(t.start < t.end && t.end <= code.length);
  }
});

test('html, json and shell', () => {
  assert.deepEqual(show('<a b="c">x</a>', 'html'),
    ['tag:<a', 'attribute:b', 'string:"c"', 'tag:>', 'tag:</a', 'tag:>']);
  assert.deepEqual(show('{"a": true}', 'json'), ['attribute:"a"', 'literal:true']);
  assert.deepEqual(show('git clone --depth 100 # hi', 'sh'),
    ['function:git', 'attribute:--depth', 'number:100', 'comment:# hi']);
});
