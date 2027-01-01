import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inline, markdown } from '../src/markdown.ts';

test('inline formatting', () => {
  assert.equal(inline('a _b_ **c** ***d*** ~~e~~ `f_g_`'),
    'a <em>b</em> <strong>c</strong> <strong><em>d</em></strong> <del>e</del> <code>f_g_</code>');
  assert.equal(inline('snake_case_word & &lt;template&gt; 1 < 2'), 'snake_case_word &amp; &lt;template&gt; 1 &lt; 2');
  assert.equal(inline(String.raw`\_no\_ \<b>`), '_no_ &lt;b&gt;');
});

test('links and images leave their URLs alone', () => {
  assert.equal(inline('[a _b_](https://x.y/a_b_c "T")'), '<a href="https://x.y/a_b_c" title="T">a <em>b</em></a>');
  assert.equal(inline('[![alt](/i.png)](/x)'), '<a href="/x"><img src="/i.png" alt="alt"></a>');
  assert.equal(inline('<https://lit.dev>'), '<a href="https://lit.dev">https://lit.dev</a>');
});

test('raw HTML and comments pass through inline', () => {
  const html = '<span>📖 [x](https://x.y) </span> <br ><!-- .element: class="fragment" -->';
  assert.equal(inline(html), '<span>📖 <a href="https://x.y">x</a> </span> <br ><!-- .element: class="fragment" -->');
});

test('tight, nested and loose lists', () => {
  assert.equal(markdown('- a<!-- x -->\n  - b\n- c'),
    '<ul>\n<li>a<!-- x -->\n<ul>\n<li>b</li>\n</ul></li>\n<li>c</li>\n</ul>');
  assert.equal(markdown('- a\n\n- b'), '<ul>\n<li><p>a</p></li>\n<li><p>b</p></li>\n</ul>');
  assert.equal(markdown('3. a\n4. b'), '<ol start="3">\n<li>a</li>\n<li>b</li>\n</ol>');
});

test('fenced code keeps its line steps', () => {
  assert.equal(markdown('```js[0|5,9]\na < b\n\n---\n```'),
    '<pre><code data-lang="js" data-lines="0|5,9">a &lt; b\n\n---</code></pre>');
});

test('Markdown continues inside an HTML block after a blank line', () => {
  assert.equal(markdown('<div>\nText\n\n```\nx\n```\n\n</div>\n<!-- .element -->'),
    '<div>\nText\n<pre><code>x</code></pre>\n</div>\n<!-- .element -->');
});

test('web components are blocks on their own line, inline within text', () => {
  assert.equal(markdown('<my-chart\n  a="1">\n</my-chart>'), '<my-chart\n  a="1">\n</my-chart>');
  assert.equal(markdown('See <my-badge>x</my-badge> _now_'), '<p>See <my-badge>x</my-badge> <em>now</em></p>');
});

test('blockquotes and tables', () => {
  assert.equal(markdown('text<br />\n> q _a_'), '<p>text<br /></p>\n<blockquote>\n<p>q <em>a</em></p>\n</blockquote>');
  assert.equal(markdown('| a | b |\n|---|:-:|\n| 1 | 2 |'),
    '<table>\n<thead><tr><th>a</th><th style="text-align: center">b</th></tr></thead>\n' +
    '<tbody><tr><td>1</td><td style="text-align: center">2</td></tr></tbody>\n</table>');
});

test('Markdown comments are left out', () => {
  assert.equal(markdown('a\n\n[comment]: <> (hidden)\n[//]: # (hidden)\n\nb'), '<p>a</p>\n<p>b</p>');
});
