---
title: Slides in Markdown
lang: en
---
<!-- .slide: data-theme="black" data-background-emoji="✨" -->
# Slides in Markdown

Press <kbd>→</kbd> to start, or <kbd>?</kbd> for all keys

---

<!-- .slide: data-background-emoji="👨‍🍳" -->
## Menu

- Steps within a slide<!-- .element: class="fragment fade-in-then-semi-out checked" -->
- _Themes_ and backgrounds<!-- .element: class="fragment fade-in-then-semi-out checked" -->
- Code with line steps<!-- .element: class="fragment fade-in-then-semi-out checked" -->
- Web components<!-- .element: class="fragment fade-in-then-semi-out checked" -->

---

<!-- .slide: data-theme="yellow" data-background-emoji="👇" -->
## There is more below

Press <kbd>↓</kbd>, or <kbd>Space</kbd> to see everything in order

--

<!-- .slide: data-theme="white" -->
### A vertical slide

> Two dashes on a line of their own start one.

--

<!-- .slide: data-background-image="/assets/stairs.jpg" data-background-alt="An outdoor staircase" -->

---

<!-- .slide: data-theme="black" -->
### Code

```ts[0|4|6|8-10]
import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('hello-world')
export class HelloWorld extends LitElement {
  @property() type = 'wonderful';

  render() {
    return html`<p>Hello ${this.type} world</p>`;
  }
}
```

<p>
  <img src="/shared/images/icons/typescript.svg" class="icon icon-inline" alt=""> contents/demo/components/hello-world.ts
</p><!-- .element: class="filename" -->

---

### Web components

```html
<hello-world type="amazing"></hello-world>
```

<div data-edit>
  <hello-world type="amazing"></hello-world>
</div>

Edit the code to see it change

---

### Tables

| Comment | Applies to |
|---|---|
| `.slide` | the whole slide |
| `.element` | the element right before it |

---

<!-- .slide: data-background-emoji="🙏" -->
## Thank you
