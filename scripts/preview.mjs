import { readFileSync } from 'node:fs';

function fail(label) { throw new Error(`Invalid Windows Vim preview: ${label}`); }
function keys(value, expected, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== [...expected].sort().join(',')) fail(label);
}
function exact(value, expected, label) { if (value !== expected) fail(label); }

// A deliberately narrow allowlist for this one reviewed pair; no arbitrary URLs or labels.
export function validatePreview(value) {
  keys(value, ['schema', 'channel', 'platform', 'nativeEditorContract', 'pluginKitCommit', 'packageFormat', 'validation', 'app', 'plugin'], 'fields');
  exact(value.schema, 1, 'schema');
  exact(value.channel, 'preview', 'channel');
  exact(value.platform, 'windows-x86_64', 'platform');
  exact(value.nativeEditorContract, 3, 'native editor contract');
  exact(value.pluginKitCommit, '973979548154ceeb0459d168f1da944f171eadf5', 'PluginKit commit');
  exact(value.packageFormat, 'upstream-native-hpk', 'package format');
  keys(value.validation, ['windowsCrossBuild', 'androidNativeBuild', 'nativeHostCtests', 'vimEngineTests', 'vimSettingsUiTests', 'windowsManualTest', 'androidApkDeviceTest'], 'validation fields');
  exact(value.validation.windowsCrossBuild, 'passed', 'cross build');
  exact(value.validation.androidNativeBuild, 'passed', 'Android native build');
  exact(value.validation.nativeHostCtests, 5, 'native host CTests');
  exact(value.validation.vimEngineTests, 1, 'Vim engine tests');
  exact(value.validation.vimSettingsUiTests, 1, 'Vim settings UI tests');
  exact(value.validation.windowsManualTest, 'not-run', 'Windows manual test');
  exact(value.validation.androidApkDeviceTest, 'not-run', 'Android APK device test');
  for (const [kind, repository, filename] of [
    ['app', 'FreeIDE', 'FreeIDE-0.2.0-windows-x86_64.zip'],
    ['plugin', 'Plugin-Vim', 'vim-0.2.0-windows-x86_64.hpk']
  ]) {
    const asset = value[kind];
    keys(asset, ['version', 'tag', 'source', 'release', 'filename', 'url', 'size', 'sha256', ...(kind === 'plugin' ? ['licenses'] : [])], `${kind} fields`);
    if (kind === 'plugin') {
      keys(asset.licenses, ['project', 'pluginKit'], 'plugin license fields');
      exact(asset.licenses.project, 'https://github.com/Free-IDE/Plugin-Vim/releases/download/v0.2.0-preview.1/LICENSE', 'project license URL');
      exact(asset.licenses.pluginKit, 'https://github.com/Free-IDE/Plugin-Vim/releases/download/v0.2.0-preview.1/LICENSE-Lib-PluginKit.txt', 'PluginKit license URL');
    }
    const source = `https://github.com/Free-IDE/${repository}`;
    exact(asset.version, '0.2.0', `${kind} version`);
    exact(asset.tag, 'v0.2.0-preview.1', `${kind} tag`);
    exact(asset.source, source, `${kind} source`);
    exact(asset.release, `${source}/releases/tag/v0.2.0-preview.1`, `${kind} release`);
    exact(asset.filename, filename, `${kind} filename`);
    exact(asset.url, `${source}/releases/download/v0.2.0-preview.1/${filename}`, `${kind} URL`);
    if (!Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > 1024 ** 3) fail(`${kind} size`);
    if (typeof asset.sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(asset.sha256)) fail(`${kind} SHA-256`);
  }
  return structuredClone(value);
}

export function parsePreview(input) {
  if (Buffer.byteLength(input) > 16384) fail('metadata exceeds 16 KiB');
  return validatePreview(JSON.parse(input));
}
export const windowsVimPreview = parsePreview(readFileSync(new URL('../previews/windows-vim.json', import.meta.url), 'utf8'));
