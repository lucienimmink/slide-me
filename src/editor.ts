import { highlight } from './highlight.ts';
import { joinLines, splitLines } from './render.ts';

/** How long typing has to pause before the result is shown, so that components do not load every letter. */
const PAUSE = 400;

/**
 * Makes an HTML code block editable.
 * @param onEdit gets the code after it changed
 * @param onLeave is called when editing ends
 */
export function makeEditable(code: HTMLElement, onEdit: (html: string) => void, onLeave: () => void): void {
  code.contentEditable = 'plaintext-only';
  code.spellcheck = false;
  code.role = 'textbox';
  code.ariaMultiLine = 'true';
  code.ariaLabel = 'HTML, editable';

  let timer = 0;
  let shown = code.textContent;
  const show = () => {
    clearTimeout(timer);
    if (code.textContent === shown) return;
    shown = code.textContent;
    onEdit(shown);
  };

  // Lines are separate elements, for the steps. Editing wants a single text, or deleting a line break fails.
  const enter = () => {
    if (joinLines(code)) highlight(code);
  };
  code.addEventListener('pointerdown', enter); // Before the browser places the caret.
  code.addEventListener('focus', enter);
  code.addEventListener('input', () => {
    highlight(code);
    clearTimeout(timer);
    timer = window.setTimeout(show, PAUSE);
  });
  code.addEventListener('blur', () => {
    show();
    splitLines(code);
    highlight(code);
    onLeave();
  });
}
