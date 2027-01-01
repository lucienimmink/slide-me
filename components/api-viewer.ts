// A component can also come from a CDN: a deck using <api-viewer> needs a connection, the others do not.
// @ts-expect-error there are no types for a URL import
await import(/* @vite-ignore */ 'https://jspm.dev/api-viewer-element');
export {};
