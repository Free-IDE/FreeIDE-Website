import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { API, MAX_BYTES, parseRelease } from './release.mjs';

export async function fetchRelease(fetchImpl = fetch) {
  // Never attach a token: the public source repository only needs anonymous read access.
  const response = await fetchImpl(API, {
    headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'FreeIDE-Website' },
    redirect: 'error', signal: AbortSignal.timeout(20_000)
  });
  if (response.status !== 200) throw new Error(`Release API returned HTTP ${response.status}`);
  if (!/^application\/json(?:;|$)/iu.test(response.headers.get('content-type') ?? '')) throw new Error('Release API did not return JSON');
  const length = response.headers.get('content-length');
  if (length && (!/^\d+$/u.test(length) || Number(length) > MAX_BYTES)) throw new Error('Release API metadata too large');
  if (!response.body) throw new Error('Release API response body missing');
  const reader = response.body.getReader();
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) throw new Error('Release API metadata exceeds 1 MiB');
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const input = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  parseRelease(input); // Invalid/partial releases fail closed; no stale fallback.
  return input;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const output = process.argv[2] ?? '.cache/release.json';
    const data = await fetchRelease();
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, data);
    console.log(`Validated stable release metadata saved to ${output}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
