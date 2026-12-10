import { escapeHtml as e } from './release.mjs';

export function previewContent(preview, stableRelease) {
  const cards = [['app', 'FreeIDE 应用 · Windows x86_64 ZIP'], ['plugin', 'Vim 插件 · Windows x86_64 FPK']].map(([kind, label]) => {
    const asset = preview[kind];
    return `<article class="download-card"><span class="badge">预览版 · ${e(asset.version)}</span><h2>${label}</h2><p class="filename">${e(asset.filename)}</p><p>${asset.size} 字节 · ${(asset.size / 1024 / 1024).toFixed(2)} MiB</p><p><a class="button primary" href="${e(asset.url)}">下载${kind === 'app' ? '应用 ZIP' : 'Vim FPK'} ↓</a></p><p><a href="${e(asset.release)}">GitHub 预发布页 ↗</a> · <a href="${e(asset.source)}">${kind === 'app' ? 'FreeIDE' : 'Plugin-Vim'} 源码 ↗</a></p><h3>SHA-256</h3><pre><code>${e(asset.sha256)}</code></pre></article>`;
  }).join('');
  return `<div class="page-heading"><p class="eyebrow">WINDOWS + VIM PREVIEW</p><h1>Windows / Vim 修复预览。</h1><p class="lead">FreeIDE ${e(preview.app.version)} 与 Vim ${e(preview.plugin.version)} 配套预览 · Windows x86_64 · 原生编辑器契约 ${preview.nativeEditorContract}。</p></div>
<div class="notice"><strong>预览版，尚未进行 Windows 真机手动验证。</strong> Windows 交叉构建通过，原生 Linux 自动化测试通过；这些结果不代表 Windows 实机验收通过。当前稳定版仍为 <a href="../downloads/">${e(stableRelease.tag_name)} 下载 →</a>。</div>
<div class="download-grid preview-downloads">${cards}</div>
<section class="section prose" id="install"><h2>安装这组配套版本</h2><ol><li>备份文档，关闭旧版 FreeIDE 的所有窗口，并在任务管理器确认旧进程已退出。</li><li>下载上方两个文件，使用下面的 PowerShell 命令核对各自 SHA-256；不一致时停止安装。将应用 ZIP 解压到一个<strong>新文件夹</strong>，从新文件夹启动 FreeIDE，不要覆盖正在使用的旧目录。</li><li>在 File actions → Plugins → Install plugin… 选择上方 Vim FPK，安装或更新插件。请同时使用应用 0.1.1、插件 0.1.1 与原生编辑器契约 3，旧版应用不适用于此配套插件。</li><li>全新安装插件预期无需重启即可生效；更新已加载的插件可能显示 pending restart（待重启），此时请退出并重新打开新版应用。</li><li>打开文本文件，底部应显示语言、行列与 NORMAL；按 i 输入，Esc 返回。点击底部 Vim 模式文字，在菜单中选择 Enable Vim mode / Disable Vim mode，查看当前选择标记；关闭后显示 Vim: OFF 并恢复普通输入。开关状态持久化并同步已打开的编辑器，重新打开应用后可核对是否保留。若条目被隐藏，右键底部空白 → Restore all positions 恢复。</li></ol><p>遇到缺少运行库或无法启动时，参考微软官方 <a href="https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist?view=msvc-170">Visual C++ Redistributable 说明 ↗</a>，选择与本包一致的 x64 运行库。</p></section>
<section class="section prose" id="checksums"><h2>下载后校验</h2><p>在下载目录中运行 PowerShell，将输出与上方对应散列逐一比较。SHA-256 用于核对文件完整性，不是独立数字签名。</p><pre><code>Get-FileHash .\\${e(preview.app.filename)} -Algorithm SHA256
Get-FileHash .\\${e(preview.plugin.filename)} -Algorithm SHA256</code></pre><p>散列与字节数由本地修复产物计算；应用归档仅使用公开下载文件名，字节内容保持一致。此页面不会自动下载或执行文件。若 GitHub 资源尚不可用，请到各自预发布页核对发布状态。</p><p><a href="../downloads/">返回稳定版下载 →</a> · <a href="${e(preview.app.source)}/issues">报告应用问题 ↗</a> · <a href="${e(preview.plugin.source)}/issues">报告 Vim 插件问题 ↗</a></p></section>`;
}
