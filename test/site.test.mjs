import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, access, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { validateRelease, parseRelease, escapeHtml, describeAsset, SITE, API, MAX_BYTES } from '../scripts/release.mjs';
import { renderPages } from '../scripts/pages.mjs';
import { fetchRelease } from '../scripts/fetch-release.mjs';
const fixturePath = new URL('../fixtures/release-v0.1.0.json', import.meta.url);
const raw = await readFile(fixturePath, 'utf8');
const fixture = JSON.parse(raw);
const clone = () => structuredClone(fixture);
const release = validateRelease(fixture);
const pages = renderPages(release);

test('real recorded stable release has 13 canonical assets and checksum', () => {
  assert.equal(release.tag_name, 'v0.1.0');
  assert.equal(release.assets.length, 13);
  const recognized = release.assets.map(a => describeAsset(a.name, '0.1.0')).filter(Boolean);
  assert.equal(recognized.length, 12);
  assert.equal(recognized.filter(a => a.group === 'SDK').length, 2);
  assert.equal(release.assets.filter(a => a.name === 'SHA256SUMS').length, 1);
});

test('drafts, prereleases, missing flags, malformed tags and dates fail closed', () => {
  for (const change of [{draft:true}, {prerelease:true}, {draft:undefined}, {prerelease:undefined}, {tag_name:'v0.1.0-rc.1'}, {tag_name:'v01.0.0'}, {tag_name:'v0.1.0/../../x'}, {published_at:'tomorrow'}, {published_at:'2026-02-30T00:00:00Z'}, {name:''}, {assets:[]}]) {
    assert.throws(() => validateRelease(Object.assign(clone(), change)));
  }
  assert.throws(() => parseRelease('{'));
  assert.throws(() => parseRelease(' '.repeat(MAX_BYTES + 1)));
  assert.throws(() => validateRelease(null));
});

test('reject URL attacks including wrong repository, scheme, credentials, encoding, queries and fragments', () => {
  const original = fixture.assets[0].browser_download_url;
  const bad = ['javascript:alert(1)', original.replace('https:', 'http:'), original.replace('github.com', 'github.com.evil.test'), original.replace('github.com/', 'user@github.com/'), original.replace('Free-IDE/FreeIDE', 'evil/FreeIDE'), original + '?download=1', original + '#x', original.replace('v0.1.0', 'v9.9.9'), original.replace('FreeIDE-0.1.0', '%46reeIDE-0.1.0'), original.replace('github.com', 'GITHUB.COM')];
  for (const url of bad) {
    const value = clone(); value.assets[0].browser_download_url = url;
    assert.throws(() => validateRelease(value), url);
  }
  for (const url of ['javascript:alert(1)', fixture.html_url + '?x=1', fixture.html_url.replace('Free-IDE', 'evil')]) {
    const value = clone(); value.html_url = url; assert.throws(() => validateRelease(value));
  }
});

test('reject duplicate resources, unsafe names, missing checksums, unfinished assets and invalid sizes', () => {
  const duplicate = clone(); duplicate.assets.push({...duplicate.assets[0]});
  assert.throws(() => validateRelease(duplicate), /duplicate/);
  for (const change of [{name:'../evil.apk'}, {name:'x" onmouseover="alert(1)'}, {name:'<script>.apk'}, {size:0}, {size:-1}, {size:1.5}, {size:Number.MAX_SAFE_INTEGER}, {state:'new'}, {state:undefined}]) {
    const value = clone(); Object.assign(value.assets[0], change); assert.throws(() => validateRelease(value));
  }
  const missing = clone(); missing.assets = missing.assets.filter(a => a.name !== 'SHA256SUMS');
  assert.throws(() => validateRelease(missing), /SHA256SUMS/);
});

test('escape untrusted release title rather than rendering release HTML or markdown', () => {
  const value = clone(); value.name = '<img src=x onerror="alert(1)"> & \'hello\'';
  value.body = '<script>alert(1)</script>';
  const html = renderPages(validateRelease(value))['updates/index.html'];
  assert.ok(html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;hello&#39;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script'));
  assert.equal(escapeHtml('<>&"\''), '&lt;&gt;&amp;&quot;&#39;');
});

test('unknown safe resources remain on official release page without invented compatibility', () => {
  const value = clone(); value.assets.push({name:'FreeIDE-0.1.0-linux-arm64.tar.xz',size:123,state:'uploaded',browser_download_url:'https://github.com/Free-IDE/FreeIDE/releases/download/v0.1.0/FreeIDE-0.1.0-linux-arm64.tar.xz'});
  const html = renderPages(validateRelease(value))['downloads/index.html'];
  assert.ok(!html.includes('FreeIDE-0.1.0-linux-arm64.tar.xz'));
  assert.ok(html.includes('完整发布页'));
});

test('application links are emitted once per asset and SDKs remain in developer page', () => {
  const html = pages['downloads/index.html'];
  const appAssets = release.assets.filter(a => {const d=describeAsset(a.name,'0.1.0');return d && d.group !== 'SDK';});
  for (const asset of appAssets) assert.equal(html.split(`href="${asset.browser_download_url}"`).length - 1, 1);
  assert.ok(!html.includes('href="https://github.com/Free-IDE/FreeIDE/releases/download/v0.1.0/FreeIDE-plugin-sdk-'));
  assert.equal((pages['plugins/index.html'].match(/href="https:\/\/github.com\/Free-IDE\/FreeIDE\/releases\/download\/v0.1.0\/FreeIDE-plugin-sdk-/gu) ?? []).length, 2);
});

test('every page uses the project canonical URL and accessible static navigation', () => {
  for (const [path, html] of Object.entries(pages)) {
    const page = path === 'index.html' ? '' : path.replace('index.html', '');
    assert.ok(html.includes(`rel="canonical" href="${SITE}${page}"`));
    assert.ok(html.includes('<html lang="zh-CN">'));
    assert.equal((html.match(/<h1>/gu) ?? []).length, 1);
    assert.ok(html.includes('class="skip" href="#main"'));
    assert.ok(html.includes('id="main"'));
    assert.ok(html.includes('aria-current="page"'));
    assert.ok(html.includes('default-src &#39;none&#39;') || html.includes("default-src 'none'"));
    assert.ok(!html.includes('<script'));
    assert.ok(!html.includes('target="_blank"'));
    assert.ok(!/href="\/[^/]/u.test(html), `root-relative URL in ${path}`);
  }
});

test('honest compatibility text and no invented package manager commands or ARM64 Linux download', () => {
  const all = Object.values(pages).join('\n');
  for (const text of ['Ubuntu 24.04', 'GTK ≥ 4.14', '其他发行版未经验证', '没有 Linux ARM64', '未签名', '未经 Apple 公证', '不能直接安装', '生产 GPG', '尚未发布']) assert.ok(all.includes(text), text);
  for (const command of ['apt install', 'apt-get install', 'dnf install', 'pacman -S', 'brew install', 'curl -fsSL']) assert.ok(!all.includes(command), command);
  assert.ok(all.includes('https://free-ide.github.io/FreeIDE-Plugins/'));
  assert.ok(all.includes('https://github.com/Free-IDE/Plugin-Example'));
  assert.ok(!/href="https:\/\/free-ide.github.io\/install.sh"/u.test(all));
});

function response(data, options = {}) { return new Response(data, {status:200,headers:{'content-type':'application/json'},...options}); }
test('fetch requests public stable endpoint anonymously, with timeout and redirects disabled', async () => {
  let calls=0;
  const data = await fetchRelease(async (url, options) => {
    calls++;
    assert.equal(url, API); assert.equal(options.redirect, 'error'); assert.ok(options.signal instanceof AbortSignal);
    assert.ok(!Object.keys(options.headers).some(k => /authorization/iu.test(k)));
    return response(raw);
  });
  assert.equal(calls,1); assert.equal(data,raw);
});

test('CI credential is sent only to the fixed API endpoint and redirects remain disabled', async () => {
  await fetchRelease(async (url, options) => {
    assert.equal(url, API);
    assert.equal(options.headers.Authorization, 'Bearer test-only-token');
    assert.equal(options.redirect, 'error');
    return response(raw);
  }, 'test-only-token');
  await assert.rejects(fetchRelease(async () => response(raw), 'bad\ncredential'), /Invalid API credential/);
});

test('fetch rejects malformed metadata, oversized responses, non-JSON and HTTP failures without fallback', async () => {
  for (const result of [response('{'), response(raw.replace('"prerelease": false','"prerelease": true')),response(raw,{status:403}),response(raw,{headers:{'content-type':'text/html'}}),response(raw,{headers:{'content-type':'application/json','content-length':String(MAX_BYTES+1)}}),response(' '.repeat(MAX_BYTES+1)),response(new Uint8Array([255,254]))]) {
    await assert.rejects(fetchRelease(async () => result));
  }
  await assert.rejects(fetchRelease(async () => { throw new Error('Network unavailable'); }), /Network unavailable/);
});

test('build works offline and every local page, asset, and fragment link resolves', async () => {
  const root = await mkdtemp(join(tmpdir(),'freeide-site-test-'));
  const output = join(root,'site');
  const result = spawnSync(process.execPath,['scripts/build.mjs',fixturePath.pathname,output],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  for (const [path, html] of Object.entries(pages)) {
    assert.equal(await readFile(join(output,path),'utf8'),html);
    for (const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/gu)) {
      if (/^https:\/\//u.test(url)) continue;
      const [pathname, fragment] = url.split('#');
      let target=pathname ? resolve(dirname(join(output,path)),pathname) : join(output,path);
      if (!pathname || pathname.endsWith('/')) target=pathname ? join(target,'index.html') : target;
      await access(target);
      if (fragment) assert.ok((await readFile(target,'utf8')).includes(`id="${fragment}"`), `${path} ${url}`);
    }
  }
  await access(join(output,'.nojekyll'));
  assert.ok((await readdir(join(output,'assets'))).includes('style.css'));
  const repeated=spawnSync(process.execPath,['scripts/build.mjs',fixturePath.pathname,output],{encoding:'utf8'});
  assert.equal(repeated.status,1); assert.match(repeated.stderr,/already exists/);
});

test('install stub exits unsuccessfully, explains unavailability and performs no file changes', async () => {
  const root=await mkdtemp(join(tmpdir(),'freeide-install-test-'));
  const script=resolve('static/install.sh');
  const result=spawnSync('/bin/sh',[script],{cwd:root,encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/currently unavailable/);
  assert.match(result.stderr,/Production GPG/);
  assert.match(result.stderr,/https:\/\/free-ide.github.io\/FreeIDE-Website\/downloads\//);
  assert.deepEqual(await readdir(root),[]);
  const body=await readFile(script,'utf8');
  assert.ok(!/\b(?:curl|wget|sudo|apt|dnf|pacman|brew|eval|exec)\b/u.test(body));
});

test('Pages deploy is only push/dispatch; check and build require no dependency installs', async () => {
  const workflow=await readFile(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
  assert.ok(workflow.includes('workflow_dispatch:')); assert.ok(workflow.includes('push:'));
  assert.ok(!workflow.includes('schedule:')); assert.ok(!workflow.includes('pull_request_target:'));
  assert.ok(workflow.includes('contents: read'));
  assert.ok(workflow.includes('needs: build'));
  assert.ok(workflow.includes('npm run fetch-release -- .cache/release.json'));
  assert.ok(!workflow.includes('secrets.'));
  assert.ok(!workflow.includes('npm install'));
});
