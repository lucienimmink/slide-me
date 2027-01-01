import { cp, glob, readFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { deckTitle, parseDeck } from './src/deck.ts';

const MODULE = 'virtual:decks';
const RESOLVED = `\0${MODULE}`;

/** Lists the decks in `/contents`, copies them into the build, and reloads when they or the shared assets change. */
function contents(): Plugin {
  let root = '';
  let shared = '';
  let outDir = '';

  const list = async () => {
    const files = await Array.fromAsync(glob('**/*.md', { cwd: root }));
    return Promise.all(
      files
        .map((file) => file.split(sep).join('/'))
        .filter((file) => !/(^|\/)readme\.md$/i.test(file))
        .sort()
        .map(async (path) => {
          const id = path.replace(/(?:(?<=.)\/index)?\.md$/, '');
          return { id, path, title: deckTitle(parseDeck(await readFile(join(root, path), 'utf8'))) ?? id };
        }),
    );
  };

  return {
    name: 'slide-me:contents',
    configResolved(config) {
      root = resolve(config.root, 'contents');
      shared = resolve(config.publicDir, 'shared');
      outDir = resolve(config.root, config.build.outDir, 'contents');
    },
    resolveId: (id) => (id === MODULE ? RESOLVED : undefined),
    load: async (id) => (id === RESOLVED ? `export default ${JSON.stringify(await list())}` : undefined),
    configureServer(server) {
      server.watcher.on('all', (_event, file) => {
        if (![root, shared].some((folder) => file.startsWith(folder + sep))) return;
        const module = server.environments.client.moduleGraph.getModuleById(RESOLVED);
        if (module) server.environments.client.moduleGraph.invalidateModule(module);
        server.ws.send({ type: 'full-reload' });
      });
    },
    async writeBundle() {
      // Components are compiled into the bundle; their sources need not be published.
      await cp(root, outDir, { recursive: true, filter: (file) => !file.endsWith('.ts') });
    },
  };
}

export default defineConfig({
  // Relative URLs, so a build works from any path. 'mpa' makes missing files a 404 instead of index.html.
  base: './',
  appType: 'mpa',
  plugins: [contents()],
  build: { target: 'esnext' },
});
