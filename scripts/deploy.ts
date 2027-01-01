/**
 * Copies dist/ to the slide-me folder of the web share behind www.arielext.org.
 * That folder is emptied first; nothing else on the share is touched. After scripts/deploy.js of talk-list.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { join, resolve } from 'node:path';

const SERVER = 'diskstation';
const SHARE = 'web';
const FOLDER = 'slide-me';

const source = resolve(import.meta.dirname, '../dist');

/** GNOME mounts the share here, as "diskstation" or "diskstation.local". */
async function findMount(): Promise<string | undefined> {
  const gvfs = `/run/user/${userInfo().uid}/gvfs`;
  if (!existsSync(gvfs)) return undefined;
  const pattern = new RegExp(`^smb-share:server=${SERVER}(\\.local)?,share=${SHARE}$`, 'i');
  const mount = (await readdir(gvfs)).find((name) => pattern.test(name));
  return mount && join(gvfs, mount);
}

/** The root of the web share on this system. DEPLOY_ROOT overrides it. */
async function findShare(): Promise<string | undefined> {
  if (process.env.DEPLOY_ROOT) return process.env.DEPLOY_ROOT;
  if (process.platform === 'win32') return 'W:\\';
  if (process.platform === 'darwin') return `/Volumes/${SHARE}`;
  for (const server of [`${SERVER}.local`, SERVER]) {
    const mount = await findMount();
    if (mount) return mount;
    try {
      execFileSync('gio', ['mount', `smb://${server}/${SHARE}`], { stdio: 'inherit' });
    } catch {
      console.warn(`Could not mount smb://${server}/${SHARE}`);
    }
  }
  return findMount();
}

/** Reads and writes each file: fs.cp also sets the file mode, which a GVFS mount does not support. */
async function copy(from: string, to: string): Promise<number> {
  let count = 0;
  await mkdir(to, { recursive: true });
  for (const entry of await readdir(from, { withFileTypes: true })) {
    const [source, target] = [join(from, entry.name), join(to, entry.name)];
    if (entry.isDirectory()) count += await copy(source, target);
    else {
      await writeFile(target, await readFile(source));
      count++;
    }
  }
  return count;
}

if (!existsSync(join(source, 'index.html'))) throw new Error('There is no build in dist/; run `pnpm build` first.');
const share = await findShare();
if (!share || !existsSync(share)) throw new Error(`The web share is not available${share ? ` at ${share}` : ''}.`);

const target = join(share, FOLDER);
await rm(target, { recursive: true, force: true });
console.log(`Copied ${await copy(source, target)} files to ${target}`);
