export const SOURCE = 'https://github.com/Free-IDE/FreeIDE';
export const SITE = 'https://free-ide.github.io/FreeIDE-Website/';
export const API = 'https://api.github.com/repos/Free-IDE/FreeIDE/releases/latest';
export const MAX_BYTES = 1024 * 1024;

function fail(message) { throw new Error(`Invalid stable release: ${message}`); }
function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(label);
}
function text(value, label, max = 200) {
  if (typeof value !== 'string' || !value.length || value.length > max || /[\u0000-\u001f\u007f]/u.test(value)) fail(label);
}
function canonical(value, expected) {
  if (value !== expected) fail(`noncanonical URL (expected ${expected})`);
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.search || url.hash) fail('unsafe URL');
}

// The version is interpolated only after this strict stable-semver check.
export function validateRelease(value) {
  object(value, 'release must be an object');
  if (value.draft !== false || value.prerelease !== false) fail('draft or prerelease');
  if (typeof value.tag_name !== 'string' || !/^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u.test(value.tag_name) || value.tag_name.length > 50) fail('tag');
  const version = value.tag_name.slice(1);
  canonical(value.html_url, `${SOURCE}/releases/tag/${value.tag_name}`);
  text(value.name, 'name');
  if (typeof value.published_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(value.published_at) || !Number.isFinite(Date.parse(value.published_at)) || new Date(value.published_at).toISOString() !== value.published_at.replace('Z', '.000Z')) fail('published_at');
  if (!Array.isArray(value.assets) || value.assets.length < 2 || value.assets.length > 100) fail('assets count');
  const names = new Set(), urls = new Set();
  const assets = value.assets.map(asset => {
    object(asset, 'asset');
    text(asset.name, 'asset name');
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(asset.name) || asset.name.includes('..')) fail('unsafe asset name');
    if (asset.state !== 'uploaded') fail('asset not uploaded');
    if (!Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > 10 * 1024 ** 3) fail('asset size');
    canonical(asset.browser_download_url, `${SOURCE}/releases/download/${value.tag_name}/${asset.name}`);
    if (names.has(asset.name) || urls.has(asset.browser_download_url)) fail('duplicate asset');
    names.add(asset.name); urls.add(asset.browser_download_url);
    return { name: asset.name, size: asset.size, browser_download_url: asset.browser_download_url };
  });
  if (!names.has('SHA256SUMS')) fail('missing SHA256SUMS');
  const release = { tag_name: value.tag_name, name: value.name, html_url: value.html_url, published_at: value.published_at, assets };
  if (!assets.some(asset => describeAsset(asset.name, version)?.group !== 'SDK' && describeAsset(asset.name, version))) fail('no recognized application assets');
  return release;
}

export function describeAsset(name, version) {
  const app = `FreeIDE-${version}-`, sdk = `FreeIDE-plugin-sdk-${version}-`;
  const formats = {
    'android-arm64.apk': ['Android', 'ARM64 · APK', 'Android ARM64 安装包；安装前核对来源与校验和。'],
    'ios-arm64-unsigned.ipa': ['iOS', 'ARM64 · 未签名 IPA', '未签名，不能直接安装；需自行使用合法签名与设备配置。'],
    'linux-amd64.deb': ['Linux', 'x86_64 · DEB', 'Ubuntu 24.04 构建，依赖 GTK ≥ 4.14；其他发行版未经验证。'],
    'linux-x86_64.AppImage': ['Linux', 'x86_64 · AppImage', 'Ubuntu 24.04 构建，仍需 GTK ≥ 4.14；并非兼容所有发行版。'],
    'linux-x86_64.rpm': ['Linux', 'x86_64 · RPM', 'Ubuntu 24.04 构建，需 GTK ≥ 4.14；RPM 发行版未经验证。'],
    'linux-x86_64.tar.xz': ['Linux', 'x86_64 · TAR.XZ', 'Ubuntu 24.04 构建，依赖 GTK ≥ 4.14；其他发行版未经验证。'],
    'macos-arm64.dmg': ['macOS', 'Apple Silicon · DMG · 未签名', '未签名、未经 Apple 公证；系统可能阻止打开，请先核对来源。'],
    'macos-arm64.tar.xz': ['macOS', 'Apple Silicon · TAR.XZ · 未签名', '未签名、未经 Apple 公证；不提供 Intel Mac 二进制包。'],
    'windows-x86_64-setup.exe': ['Windows', 'x86_64 · 安装程序', 'Windows x64 安装程序；请核对下载来源与校验和。'],
    'windows-x86_64.zip': ['Windows', 'x86_64 · ZIP', 'Windows x64 压缩包。']
  };
  if (name.startsWith(app) && formats[name.slice(app.length)]) {
    const [group, label, note] = formats[name.slice(app.length)]; return { group, label, note };
  }
  if (name.startsWith(sdk) && ['android-arm64.zip', 'windows-x86_64.zip'].includes(name.slice(sdk.length))) {
    return { group: 'SDK', label: name.slice(sdk.length).startsWith('android') ? 'Android ARM64 · 插件 SDK' : 'Windows x86_64 · 插件 SDK', note: '开发资源，需与应用版本和原生插件 ABI 匹配。' };
  }
  return null;
}

export function parseRelease(input) {
  if (Buffer.byteLength(input) > MAX_BYTES) fail('metadata exceeds 1 MiB');
  return validateRelease(JSON.parse(input));
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/gu, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
