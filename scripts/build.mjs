import { readFile, writeFile, mkdir, cp, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseRelease, MAX_BYTES } from './release.mjs';
import { renderPages } from './pages.mjs';

const input = process.argv[2];
const output = resolve(process.argv[3] ?? 'dist');
if (!input) {
  console.error('Usage: node scripts/build.mjs RELEASE_JSON [OUTPUT_DIR]. Use fixtures/release-v0.1.0.json offline; fetch fresh metadata for deployment.');
  process.exitCode = 1;
} else {
  try {
    if ((await stat(input)).size > MAX_BYTES) throw new Error('Release metadata exceeds 1 MiB');
    const release = parseRelease(await readFile(input, 'utf8'));
    // Do not clear an arbitrary output directory. The deployment job uses a fresh checkout.
    try { await stat(output); throw new Error(`Output already exists: ${output}. Choose a fresh output directory.`); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const pages = renderPages(release);
    await mkdir(output, { recursive: true });
    await cp(new URL('../static/', import.meta.url), output, { recursive: true });
    for (const [path, html] of Object.entries(pages)) {
      await mkdir(dirname(resolve(output, path)), { recursive: true });
      await writeFile(resolve(output, path), html);
    }
    await writeFile(resolve(output, '.nojekyll'), '');
    console.log(`Built ${Object.keys(pages).length} pages for ${release.tag_name} (${release.assets.length} assets) in ${output}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
