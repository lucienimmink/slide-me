import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

const AUDIO_DB = 'https://www.theaudiodb.com/api/v1/json/123/'; // 123 is the public key for free use
const ITUNES = 'https://itunes.apple.com/search';

async function query(url: string, parameters: Record<string, string>, signal: AbortSignal) {
  // Art hardly ever changes, so an answer the browser still has is good enough, also without a connection.
  const response = await fetch(`${url}?${new URLSearchParams(parameters)}`, { signal, cache: 'force-cache' });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

async function artistArt(artist: string, signal: AbortSignal): Promise<string> {
  const { artists } = await query(`${AUDIO_DB}search.php`, { s: artist }, signal);
  return artists[0].strArtistThumb || artists[0].strArtistFanart;
}

async function albumArt(artist: string, album: string, signal: AbortSignal): Promise<string> {
  try {
    const { album: albums } = await query(`${AUDIO_DB}searchalbum.php`, { s: artist, a: album }, signal);
    if (albums[0].strAlbumThumb) return albums[0].strAlbumThumb;
  } catch {
    // Unknown there, or busy: iTunes is next.
  }
  const { results } = await query(ITUNES, { term: `${artist} ${album}`, entity: 'album', limit: '10' }, signal);
  // Special editions tend to come along; the album itself has the exact name.
  const exact = results.find((result: any) => result.collectionName.toLowerCase() === album.toLowerCase());
  return (exact ?? results[0]).artworkUrl100.replace('100x100', '600x600');
}

/**
 * Shows a picture of an artist, or the cover of an album.
 * After github.com/lucienimmink/album-art-webcomponent, but without API keys of its own.
 */
@customElement('album-art')
export class AlbumArt extends LitElement {
  static override styles = css`
    :host {
      display: inline-block;
      width: 7em;
      aspect-ratio: 1;
      overflow: hidden;
      border-radius: 5px;
    }
    img,
    div {
      display: grid;
      place-content: center;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    div {
      font-size: 3em;
      background: color-mix(in srgb, currentcolor 15%, transparent);
    }
  `;

  @property() artist = '';
  /** Leave out for a picture of the artist. */
  @property() album = '';

  @state() private art?: string;

  private request?: AbortController;

  protected override willUpdate(changed: PropertyValues<this>) {
    if (changed.has('artist') || changed.has('album')) void this.load();
  }

  private async load() {
    this.request?.abort();
    this.art = undefined;
    if (!this.artist) return;
    const { signal } = (this.request = new AbortController());
    try {
      const art = await (this.album
        ? albumArt(this.artist, this.album, signal)
        : artistArt(this.artist, signal));
      if (!signal.aborted) this.art = art;
    } catch (error) {
      if (!signal.aborted) console.warn(`No art found for ${this.label}`, error);
    }
  }

  private get label() {
    return this.album ? `${this.album} by ${this.artist}` : this.artist;
  }

  protected override render() {
    return this.art
      ? html`<img src=${this.art} alt=${this.label} @error=${() => (this.art = undefined)} />`
      : html`<div role="img" aria-label=${this.label || nothing}>${this.album ? '💿' : '🎤'}</div>`;
  }
}
