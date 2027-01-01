# Slide me

[Try it at www.arielext.org/slide-me](https://www.arielext.org/slide-me/)

Presents slide decks written in Markdown. Built with TypeScript, [Lit](https://lit.dev) and plain CSS; Lit is the only runtime dependency.

![A slide with a list, of which two steps have passed and the third is current](docs/steps.png)

![The overview, with all slides of the demo deck](docs/overview.png)

```sh
pnpm install
pnpm dev       # http://localhost:5173, reloads when a deck changes
pnpm test
pnpm build     # static site in dist/, works from any path
pnpm run deploy   # builds, and copies to www.arielext.org/slide-me/
```

## Opening a deck

| URL | Opens |
|---|---|
| `/` | `contents/index.md` if it exists, otherwise a list of decks |
| `/?deck=demo` | `contents/demo/index.md` (or `contents/demo.md`) |
| `/?deck=https://…/index.md` | a Markdown file from elsewhere |
| `/?deck=demo#/3/1` | the second slide in the fourth stack |

GitHub links (`github.com/…/blob/…`) work as they are, for public repositories. Other servers must allow cross-origin requests.

## Where things go

```
contents/talks.json              decks from elsewhere to list on the start page
contents/<deck>/index.md         the slides
contents/<deck>/assets/          images and video of this deck
contents/<deck>/components/      web components of this deck
components/                      web components for every deck
public/shared/                   fonts, css and images for every deck
```

In a deck, `/shared/…` points to `public/shared`, any other leading slash (`/assets/photo.jpg`) to the deck's own folder, and relative URLs to the Markdown file's location. In a deck from elsewhere, a leading slash points to the root of its GitHub repository or server. If that deck is in the repository's `src` or `content` folder, relative URLs start at the root too.

## Writing slides

`---` on a line of its own starts a new slide, `--` a vertical one below it. Comments set attributes on the slide, or on the element right before them:

```md
---
title: My talk
lang: en
---
<!-- .slide: data-theme="yellow" data-background-emoji="👋" -->
## Hello

- One<!-- .element: class="fragment fade-in-then-semi-out checked" -->
```

- **Front matter** (optional): `title`, `lang`, `theme` and `components`.
- **Slide**: `data-theme` (`black`, `yellow` or `white`; stays in effect until the next one), `data-background-emoji` (fits the slide, faintly behind the text), `data-background-color`, `data-background-image` (covers the slide) with `data-background-alt` and `data-background-size="contain"`, and `data-clippy` with what Clippy has to say.
- **Steps**: `fragment`, plus `fade-up`, `fade-out`, `semi-fade-out`, `fade-in-then-out` or `fade-in-then-semi-out`. `highlight-red` is visible from the start and changes colour at its step; any CSS colour name works, and `highlight-current-red` changes back at the next step. `data-fragment-index` sets the order.
- **Code**: ` ```js[0|5,9|12-14] ` highlights lines step by step; `0` shows all.
- **List items**: `check` (or `checked`) shows ✅ instead of a bullet, `error` shows ⛔.
- **Live HTML**: ` ```html ` blocks can be edited on the slide. An element with `data-edit` on the same slide shows the result, web components included, and keeps clicks and the space bar to itself. `Esc` or a click elsewhere ends editing.
- **Classes**: `circle`, `image`, `filename`, `icon`, `icon-inline`, `svg-white`, `muted`, `small`, `w-80`, `w-90`, `h-80`, `h-90`.
- **Video**: `data-autoplay` plays while the slide is shown.
- **Animation between slides**: give an element on both slides the same `style="view-transition-name: …"`.
- **`Note:`** starts speaker notes. They are kept off the slide; there is no presenter view yet.

The Markdown parser is a small one. It has no reference links, indented code blocks, underlined headings or task lists.

## Web components

Use a tag in the Markdown, and the file with that name loads by itself: `<hello-world>` is `contents/<deck>/components/hello-world.ts`, or else `components/hello-world.ts`. List tags that are only used indirectly in the front matter: `components: hello-world, my-chart`. `<api-viewer>` loads the components in its manifest by itself.

## Decks from elsewhere

Anyone can put a URL behind `?deck=`, so those decks are sanitised: scripts, event handlers, frames, forms and `<style>` are removed. They can use the components in `/components`, not bring their own, so a shared component should not treat its attributes as trusted HTML.

## Keyboard

`Space` or a click next, `Shift+Space` previous, arrows to move between slides, `Esc` overview, `F` full screen, `B` black screen, `?` everything else. Print the page to get a PDF.

## Browsers

Uses the Navigation API, View Transitions, the CSS Custom Highlight API and the HTML Sanitizer API, without fallbacks: a current browser is required. Without the Sanitizer API, decks from elsewhere are refused.
