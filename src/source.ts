import decks from 'virtual:decks';

export interface DeckLocation {
  /** Where the Markdown is fetched from. */
  url: URL;
  /** What relative URLs in the deck resolve against. */
  base: URL;
  /** What a leading slash in the deck (`/assets/photo.jpg`) points to: the deck's folder or repository. */
  root: URL;
  /** For decks in `/contents`: where `/shared/…` points to, the assets that decks have in common. */
  shared?: URL;
  /** The deck's folder in `/contents`, if it has one. */
  folder?: string;
  /** Only decks from this project's own `/contents` may bring arbitrary HTML. */
  trusted: boolean;
}

/** @param deck the name of a deck in `/contents`, or the URL of a Markdown file */
export function locate(deck: string): DeckLocation {
  const local = decks.find(({ id }) => id === deck);
  if (local) {
    const url = new URL(`contents/${local.path}`, document.baseURI);
    const folder = local.path.includes('/') ? local.path.split('/')[0] : undefined;
    return {
      url,
      base: url,
      root: new URL(folder ? `contents/${folder}/` : 'contents/', document.baseURI),
      folder,
      shared: new URL('shared/', document.baseURI),
      trusted: true,
    };
  }
  if (!/^https?:\/\//i.test(deck) || !URL.canParse(deck)) {
    throw new Error(`There is no deck named “${deck}” in /contents.`);
  }

  const url = new URL(deck);
  if (url.hostname === 'github.com') {
    // github.com/<owner>/<repo>/blob/<ref>/<path> is a web page; the file itself lives elsewhere.
    const [, owner, repo, kind, ...path] = url.pathname.split('/');
    if (kind === 'blob' || kind === 'raw') {
      url.href = `https://raw.githubusercontent.com/${owner}/${repo}/${path.join('/')}`;
    }
  }
  let root = new URL('/', url);
  if (url.hostname === 'raw.githubusercontent.com') {
    root = new URL(/^(?:\/[^/]+){2}\/(?:refs\/(?:heads|tags)\/)?[^/]+\//.exec(url.pathname)?.[0] ?? '/', url);
  }
  // The decks made for reveal.js keep their Markdown in /src or /content, but write URLs as seen from the page
  // that shows them, in the root of the repository.
  const base = /^(?:src|content)\/[^/]+$/.test(url.href.slice(root.href.length)) ? root : url;
  return { url, base, root, trusted: false };
}

export async function load({ url }: DeckLocation): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`Could not reach ${url}. Is it online, and does that server allow cross-origin requests (CORS)?`);
  }
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status}). Is it public?`);
  if (response.headers.get('content-type')?.startsWith('text/html')) {
    throw new Error(`${url} is a web page, not a Markdown file.`);
  }
  return response.text();
}
