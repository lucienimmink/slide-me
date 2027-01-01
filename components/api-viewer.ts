import { loadComponents } from '../src/components.ts';

/** The demos need the components that the manifests describe, as far as they are here. */
async function loadDescribed(viewer: Element) {
  const manifest = await (await fetch(viewer.getAttribute('src')!)).json();
  const tags: string[] = manifest.modules
    .flatMap((module: any) => module.declarations ?? [])
    .flatMap((declaration: any) => declaration.tagName ?? []);
  await loadComponents(document.createDocumentFragment(), undefined, tags.join(' '));
}
await Promise.allSettled(Array.from(document.querySelectorAll('api-viewer[src]'), loadDescribed));

// The viewer itself comes from a CDN: a deck using <api-viewer> needs a connection, the others do not.
// @ts-expect-error there are no types for a URL import
await import(/* @vite-ignore */ 'https://jspm.dev/api-viewer-element');
