import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { windowsVimPreview as preview, validatePreview, parsePreview } from '../scripts/preview.mjs';
import { renderPages } from '../scripts/pages.mjs';
import { parseRelease } from '../scripts/release.mjs';
const release = parseRelease(await readFile(new URL('../fixtures/release-v0.1.0.json', import.meta.url), 'utf8'));
const pages = renderPages(release);
const html = pages['preview/index.html'];

test('checked-in exact preview pair retains locally computed byte counts and SHA-256', () => {
  assert.deepEqual([preview.app.size, preview.app.sha256], [6246100, '85d450bec562070be6b0530d0ab04a65d69801453de5c6f11ff83d5ce252f014']);
  assert.deepEqual([preview.plugin.size, preview.plugin.sha256], [91473, '3ce134b4bdcda3522806c8b636e43673a7eb25931c10c09e6b20f24ca996d052']);
  for (const asset of [preview.app, preview.plugin]) {
    assert.ok(html.includes(`href="${asset.url}"`));
    assert.ok(html.includes(`href="${asset.release}"`));
    assert.ok(html.includes(`href="${asset.source}"`));
    assert.ok(html.includes(asset.sha256));
    assert.ok(html.includes(`${asset.size} 字节`));
    assert.ok(html.includes(`Get-FileHash .\\${asset.filename} -Algorithm SHA256`));
  }
});

test('preview metadata strictly rejects altered owners, URLs, filenames, versions, contracts and unknown fields', () => {
  for (const kind of ['app', 'plugin']) {
    const asset = preview[kind];
    for (const [key, value] of [
      ['url', asset.url.replace('Free-IDE/', 'evil/')], ['url', asset.url.replace('https:', 'http:')],
      ['url', asset.url.replace('github.com', 'github.com.evil.test')], ['url', asset.url + '?x=1'],
      ['url', asset.url + '#x'], ['url', asset.url.replace('github.com/', 'user@github.com/')],
      ['url', asset.url.replace('0.2.0', '%30.2.0')], ['url', asset.url.replace('v0.2.0-preview.1', 'v0.1.0')],
      ['source', 'https://github.com/evil/FreeIDE'], ['release', asset.release + '/'],
      ['filename', '../evil.zip'], ['filename', asset.filename.replace('.hpk', '.fpk') + '.invalid'], ['version', '0.1.0'], ['tag', 'v0.2.0'],
      ['size', 0], ['size', 1.5], ['size', Number.MAX_SAFE_INTEGER], ['sha256', 'f'.repeat(63)],
      ['sha256', 'F'.repeat(64)], ['extra', '<script>']
    ]) {
      const changed = structuredClone(preview); changed[kind][key] = value;
      assert.throws(() => validatePreview(changed), `${kind}.${key}: ${value}`);
    }
  }
  for (const change of [{channel:'stable'}, {platform:'windows-arm64'}, {nativeEditorContract:2}, {schema:2}, {packageFormat:'fpk'}, {pluginKitCommit:'f'.repeat(40)}, {extra:1}, {app:preview.plugin}, {plugin:preview.app}, {validation:{...preview.validation, windowsManualTest:'passed'}}]) {
    assert.throws(() => validatePreview({...structuredClone(preview), ...change}));
  }
  for (const field of Object.keys(preview.validation)) {
    const changed = structuredClone(preview); changed.validation[field] = 'unreviewed';
    assert.throws(() => validatePreview(changed));
  }
  for (const field of ['project', 'pluginKit']) {
    const changed = structuredClone(preview); changed.plugin.licenses[field] += '?download=1';
    assert.throws(() => validatePreview(changed));
    assert.ok(html.includes(`href="${preview.plugin.licenses[field]}"`));
  }
  assert.throws(() => parsePreview('{'));
  assert.throws(() => parsePreview(' '.repeat(16385)));
});

test('preview is discoverable, honest and separate from stable defaults', () => {
  assert.ok(pages['index.html'].includes('href="preview/"'));
  for (const page of Object.values(pages)) assert.ok(page.includes('预览版</a>'));
  for (const text of ['预览版', 'Windows x86_64', '原生编辑器契约 3', 'Windows 交叉构建通过', 'Android 原生构建通过', '原生主机 5 项 CTest', 'Vim 引擎 1 项测试', '实际设置 UI 1 项测试', '未进行 Android APK 设备验证', '0.2.0 仅使用上游 Lib-PluginKit 原生 .hpk', '不提供 FPK 兼容路径', preview.pluginKitCommit, '尚未进行 Windows 真机手动验证', '新文件夹', '旧进程已退出', '全新安装插件预期无需重启', 'pending restart', 'Enable Vim mode / Disable Vim mode', 'Vim: OFF', '持久化', 'SHA-256', 'https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist?view=msvc-170']) assert.ok(html.includes(text), text);
  const stable = pages['downloads/index.html'];
  assert.ok(stable.includes('稳定版 v0.1.0'));
  assert.ok(!stable.includes('/releases/download/v0.2.0-preview.1/'));
  assert.ok(!html.includes('setup.exe'));
  assert.ok(!html.includes('vim-0.2.0-windows-x86_64.fpk'));
  assert.ok(pages['plugins/index.html'].includes('原生 .hpk'));
  assert.ok(pages['index.html'].includes('稳定版 v0.1.0 已发布'));
  assert.ok(pages['updates/index.html'].includes('href="../downloads/">下载 v0.1.0'));
  assert.ok(!pages['updates/index.html'].includes('0.2.0'));
  assert.ok(!pages['docs/index.html'].includes('0.2.0'));
});

test('preview rendering is deterministic and metadata changes affect only reviewed preview content', () => {
  assert.deepEqual(renderPages(release), pages);
  const changed = structuredClone(preview); changed.app.size++;
  const revised = renderPages(release, changed);
  assert.notEqual(revised['preview/index.html'], html);
  for (const path of Object.keys(pages).filter(path => path !== 'preview/index.html')) assert.equal(revised[path], pages[path]);
});
