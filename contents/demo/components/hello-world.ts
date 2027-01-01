import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

/** An example component. Put `<hello-world type="amazing"></hello-world>` on a slide to use it. */
@customElement('hello-world')
export class HelloWorld extends LitElement {
  static override styles = css`
    button {
      padding: 0.3em 0.8em;
      font: inherit;
      color: inherit;
      background: none;
      border: 0.08em solid currentcolor;
      cursor: pointer;
    }
  `;

  /** What type is the world today? */
  @property() type = 'wonderful';

  @state() private count = 0;

  protected override render() {
    return html`<button @click=${() => this.count++}>
      Hello ${this.type} world${this.count ? html` × ${this.count}` : ''}
    </button>`;
  }
}
