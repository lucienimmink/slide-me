import { css, html, LitElement, nothing, unsafeCSS, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

// The animations, picture and sounds of github.com/Towmeykaw/clippy-web-component (MIT), which this is based on.
const AGENT = 'https://raw.githubusercontent.com/Towmeykaw/clippy-web-component/main/agents/Clippy/';
const WORD_TIME = 200;
/** After this long, an animation that loops is told to take its way out. */
const LONGEST_ANIMATION = 5000;

interface Frame {
  duration: number;
  images?: [x: number, y: number][];
  sound?: string;
  exitBranch?: number;
  branching?: { branches: { frameIndex: number; weight: number }[] };
}
interface Agent {
  framesize: [width: number, height: number];
  animations: { name: string; frames: Frame[] }[];
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;
const json = async (file: string) => (await fetch(AGENT + file, { cache: 'force-cache' })).json();

/** Clippy. Comes up when it has something to say, and leaves when `speakText` is empty. */
@customElement('clippy-element')
export class ClippyElement extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .agent {
      width: 124px;
      height: 93px;
      background: url('${unsafeCSS(AGENT)}clippy.png');
    }
    p {
      position: relative;
      box-sizing: border-box;
      width: max-content;
      max-width: 200px;
      margin: 0 0 20px;
      padding: 8px;
      font: 10pt/1.2 'Microsoft Sans Serif', sans-serif;
      color: black;
      background: #ffc;
      border: 1px solid #a7a7a7;
      border-radius: 4px;
      box-shadow: 4px 4px 0 rgb(0 0 0 / 0.2);
    }
    p::after {
      position: absolute;
      top: 100%;
      left: 50%;
      border: 10px solid transparent;
      border-top-color: #ffc;
      border-right-width: 0;
      content: '';
    }
  `;

  @property() speakText = '';

  @state() private said = '';
  @state() private position = '0 0';

  private agent?: Promise<Agent>;
  private sounds: Record<string, string> = {};
  /** Ends what Clippy is doing when something else comes up. */
  private act?: AbortController;

  override connectedCallback() {
    super.connectedCallback();
    this.agent ??= json('agent.json');
    this.agent.catch((error) => console.warn('Clippy is not available', error));
    json('sounds-mp3.json').then((sounds) => (this.sounds = sounds), () => {});
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.act?.abort();
  }

  protected override updated(changed: PropertyValues<this>) {
    if (!changed.has('speakText')) return;
    this.act?.abort();
    if (!this.speakText) return;
    const { signal } = (this.act = new AbortController());
    void this.speak(this.speakText, signal);
    void this.perform(signal).catch(() => {});
  }

  private async speak(text: string, signal: AbortSignal) {
    const words = text.split(/\s+/);
    for (let i = 1; i <= words.length && !signal.aborted; i++) {
      this.said = words.slice(0, i).join(' ');
      await wait(WORD_TIME);
    }
  }

  private async perform(signal: AbortSignal) {
    const { animations } = await this.agent!;
    const show = animations.find(({ name }) => name === 'Show')!;
    const idle = animations.filter(({ name }) => name.startsWith('Idle'));
    await this.play(show.frames, signal);
    while (!signal.aborted && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await this.play(pick(idle).frames, signal);
    }
  }

  private async play(frames: Frame[], signal: AbortSignal) {
    const end = performance.now() + LONGEST_ANIMATION;
    for (let i = 0; i < frames.length && !signal.aborted; ) {
      const frame = frames[i]!;
      const image = frame.images?.[0];
      if (image) this.position = `${-image[0]}px ${-image[1]}px`;
      const sound = frame.sound && this.sounds[frame.sound];
      if (sound) new Audio(sound).play().catch(() => {}); // Not allowed before the first interaction.
      await wait(Math.max(frame.duration, 10));
      i = performance.now() > end && frame.exitBranch !== undefined ? frame.exitBranch : this.next(frame, i);
    }
  }

  private next({ branching }: Frame, index: number) {
    let chance = Math.random() * 100;
    for (const { frameIndex, weight } of branching?.branches ?? []) {
      if (chance <= weight) return frameIndex;
      chance -= weight;
    }
    return index + 1;
  }

  protected override render() {
    return html`
      ${this.said ? html`<p>${this.said}</p>` : nothing}
      <div class="agent" role="img" aria-label="Clippy" style="background-position: ${this.position}"></div>
    `;
  }
}
