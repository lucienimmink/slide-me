import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckTitle, parseDeck } from '../src/deck.ts';

test('splits horizontal and vertical slides', () => {
  const { slides } = parseDeck('# a\n\n--\n\nb\n---\nc\n\n---\n');
  assert.deepEqual(slides.map((s) => [s.h, s.v, s.markdown]), [[0, 0, '# a'], [0, 1, 'b'], [1, 0, 'c']]);
});

test('separators inside code fences do not split', () => {
  assert.equal(parseDeck('```yaml\n---\na: 1\n---\n```').slides.length, 1);
});

test('front matter, titles and notes', () => {
  const deck = parseDeck('---\ntitle: "Hi"\nlang: nl\n---\n# x\nNote: secret');
  assert.deepEqual(deck.meta, { title: 'Hi', lang: 'nl' });
  assert.equal(deck.slides[0]!.markdown, '# x');
  assert.equal(deck.slides[0]!.notes, 'secret');
  assert.equal(deckTitle(parseDeck('<!-- c -->\n# A - <br> _b_')), 'A - b');
});

test('a deck starting with a separator is not mistaken for front matter', () => {
  assert.deepEqual(parseDeck('---\n# a\n---\nb').meta, {});
});
