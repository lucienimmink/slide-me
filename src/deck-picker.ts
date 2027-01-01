import { html, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';
import decks from 'virtual:decks';

/** The start page: pick a deck from `/contents`, or open one by URL. */
@customElement('deck-picker')
export class DeckPicker extends LitElement {
  protected override createRenderRoot() {
    return this;
  }

  protected override render() {
    return html`<main class="picker">
      <h1>Slide me</h1>
      <nav aria-label="Decks">
        <ul>
          ${decks.map(({ id, title }) => html`<li><a href="?${new URLSearchParams({ deck: id })}">${title}</a></li>`)}
        </ul>
      </nav>
      <form>
        <label for="deck-url">Open a Markdown file by URL</label>
        <div>
          <input id="deck-url" name="deck" type="url" required placeholder="https://github.com/…/index.md" />
          <button>Open</button>
        </div>
      </form>
    </main>`;
  }
}
