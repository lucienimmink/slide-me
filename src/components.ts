/**
 * Web components by tag name: `/contents/<deck>/components/<tag-name>.ts` for one deck, and
 * `/components/<tag-name>.ts` for all. Each is its own chunk, fetched only when a deck uses the tag.
 */
const modules = import.meta.glob(['/components/**/*.ts', '/contents/*/components/**/*.ts']);

const find = (folder: string, tag: string) =>
  Object.entries(modules).find(([path]) => path.startsWith(folder) && path.endsWith(`/${tag}.ts`))?.[1];

/**
 * @param folder the deck's folder in `/contents`, whose components win from shared ones
 * @param extra tag names that do not occur in the Markdown itself, from the front matter
 */
export async function loadComponents(root: ParentNode, folder?: string, extra = ''): Promise<void> {
  const tags = new Set([
    ...Array.from(root.querySelectorAll(':not(:defined)'), (element) => element.localName),
    ...extra.split(/[\s,]+/).filter(Boolean),
  ]);
  await Promise.all(
    Array.from(tags, async (tag) => {
      const load = (folder && find(`/contents/${folder}/components/`, tag)) || find('/components/', tag);
      if (!load) return console.warn(`<${tag}> is unknown: no components folder has a ${tag}.ts`);
      try {
        await load();
      } catch (error) {
        console.error(`<${tag}> failed to load`, error);
      }
    }),
  );
}
