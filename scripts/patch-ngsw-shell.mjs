// Moves the entry chunks referenced by index.html (main, styles and the
// modulepreloaded shared chunks) into the prefetched `app-shell` asset group.
// Without this, only main/styles are prefetched and the initial shared chunks
// are left in the lazy group, which breaks offline loading after the first visit.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const browserDir = path.resolve('dist/my_mood/browser');
const ngswPath = path.join(browserDir, 'ngsw.json');

// Development builds don't generate a service worker manifest.
if (!existsSync(ngswPath)) {
  process.exit(0);
}

const html = await readFile(path.join(browserDir, 'index.html'), 'utf8');
const manifest = JSON.parse(await readFile(ngswPath, 'utf8'));

const shell = manifest.assetGroups?.find((group) => group.name === 'app-shell');
const chunks = manifest.assetGroups?.find((group) => group.name === 'app-chunks');
if (!shell || !chunks) {
  throw new Error('ngsw.json is missing the expected "app-shell" / "app-chunks" asset groups');
}

const entryUrls = new Set();
const addUrl = (raw) => {
  if (!raw || /^(?:[a-z]+:)?\/\//i.test(raw) || raw.startsWith('data:')) return;
  const clean = '/' + raw.split(/[?#]/)[0].replace(/^\.?\//, '');
  if (/\.(?:js|css)$/.test(clean)) entryUrls.add(clean);
};

for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
  if (!/\brel=["'](?:modulepreload|stylesheet)["']/i.test(tag)) continue;
  addUrl(tag.match(/\bhref=["']([^"']+)["']/i)?.[1]);
}
for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
  addUrl(tag.match(/\bsrc=["']([^"']+)["']/i)?.[1]);
}

const pending = new Set(chunks.urls);
const moved = [...entryUrls].filter((url) => pending.has(url)).sort();
for (const url of moved) {
  pending.delete(url);
}

shell.urls = [...new Set([...shell.urls, ...moved])].sort();
chunks.urls = [...pending].sort();

await writeFile(ngswPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`ngsw: prefetched ${moved.length} entry chunk(s): ${moved.join(', ') || 'none'}`);
