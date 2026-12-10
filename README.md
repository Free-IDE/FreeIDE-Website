# FreeIDE Website

FreeIDE 的静态项目站点，部署目标为 **https://free-ide.github.io/FreeIDE-Website/**，仓库名必须是 `FreeIDE-Website`。这不是组织根站点 `free-ide.github.io`。首页、下载、文档 / FAQ、插件开发和更新页均为构建时生成的 HTML，无客户端 JavaScript、分析脚本、第三方字体或 npm 依赖。

关联项目：

- 应用源码与 Releases：https://github.com/Free-IDE/FreeIDE
- 插件目录：https://free-ide.github.io/FreeIDE-Plugins/
- 独立插件示例：https://github.com/Free-IDE/Plugin-Example
- 签名软件仓库预留地址：https://free-ide.github.io/FreeIDE-Repository/ （生产服务不可用）

## 本地构建与检查

需要 Node.js 22 或更新版本，无需 `npm install`。默认构建必须显式提供元数据来源，避免误将离线快照部署为最新版本。

```sh
npm test
npm run build -- fixtures/release-v0.1.0.json dist
python3 -m http.server 8000 --directory dist
```

访问 `http://localhost:8000/`。所有内部链接使用相对路径，同样适用于 GitHub Pages 的 `/FreeIDE-Website/` 子路径。生成页的 canonical URL 始终为正式项目站点。

构建拒绝覆盖已存在的输出目录。重复构建可指定一个新的目录，例如 `npm run build -- fixtures/release-v0.1.0.json .cache/preview-2`。脚本不会清空任意目标目录。

如需核对真实稳定版元数据（只读请求，不下载应用二进制）：

```sh
npm run fetch-release -- .cache/release.json
npm run build -- .cache/release.json .cache/current-site
```

## 目录与生成架构

```text
.github/workflows/check.yml  # PR / push / 手动：完全离线测试与快照构建
.github/workflows/pages.yml  # main push / 手动：测试、真实元数据构建、Pages 部署
fixtures/release-v0.1.0.json  # 真实 API 的精简快照，供离线构建和测试
scripts/release.mjs          # 元数据验证、规范 URL、平台识别、HTML 转义
scripts/fetch-release.mjs    # 有界公共 Releases API 请求，CI 可用只读 token，无重定向
scripts/pages.mjs            # 六个语义化 HTML 页面的模板
scripts/preview.mjs          # 独立预览清单的严格允许列表验证
scripts/preview-page.mjs     # Windows / Vim 配套预览页
previews/windows-vim.json    # 已审查的固定预览版本、URL、字节数与散列
scripts/build.mjs            # 将模板与静态资源写入新输出目录
static/assets/              # 本地 CSS 与 SVG 图标
static/install.sh           # 安全失败的不可用说明脚本
test/site.test.mjs           # Node 内置测试运行器
```

构建后的 `dist/` 包含首页、`downloads/`、`preview/`、`docs/`、`plugins/`、`updates/`、`assets/`、`install.sh` 和 `.nojekyll`。生成目录被 Git 忽略。首页编辑器画面是明确标注的 HTML / CSS 示意，并非应用实机截图。

## 发布数据与安全约束

离线快照来自 `GET https://api.github.com/repos/Free-IDE/FreeIDE/releases/latest`，于 2026-12-10 核对。稳定版 `v0.1.0` 发布于 `2026-12-09T14:42:21Z`，有 13 个资源：10 个应用包、2 个原生插件 SDK 和 SHA256SUMS。

生产构建始终重新请求公共 `/releases/latest`，不会在网络失败时回退到快照。读取不带 Authorization，不需要应用仓库写权限、PAT 或跨仓库 checkout；超时 20 秒、响应最多 1 MiB、禁止重定向，只接受 HTTP 200 JSON。严格检查稳定 semver、非草稿、非预发布、发布日期、上传状态、文件大小、唯一文件名和资源 URL，并要求 SHA256SUMS 及至少一个已识别应用包。异常使部署构建失败，现有 Pages 保持原状。

所有资源链接必须与 `https://github.com/Free-IDE/FreeIDE/releases/download/{tag}/{filename}` 精确一致。禁止 HTTP、自定义主机、凭据、查询参数、片段、编码别名或路径穿越。所有发布标题都进行 HTML 转义，发布正文不渲染。未知安全文件不会被擅自声明为已支持平台，用户可经完整官方 Release 查看。

网站不自动下载或执行二进制。SHA256SUMS 是完整性校验入口，不被描述为独立数字签名。Linux 只宣传实际存在的 x86_64 包，基于 Ubuntu 24.04、要求 GTK ≥ 4.14；其他发行版未经验证，不提供 Linux ARM64。macOS ARM64 未签名、未经公证，iOS ARM64 IPA 未签名；不承诺直接安装。

## CI 与 Pages

`check.yml` 在 PR、main push 和手动执行时运行 `npm test` 与离线快照构建。测试本身也不联网，覆盖 XSS、规范 HTTPS URL、重复资源、草稿与预发布拒绝、错误及有界 API 响应、所有本地链接和锚点、平台 / 包管理器声明，以及安装脚本的非零退出和无文件改动。

`pages.yml` 仅在 main push 或 `workflow_dispatch` 运行，没有 schedule，也不由外部仓库事件自动触发。流程先运行同一套离线检查，再抓取、验证最新稳定版元数据，构建并上传 `dist/`。构建 job 只有 `contents: read`；单独部署 job 才有 `pages: write` / `id-token: write`，使用 `github-pages` 环境。元数据不会插值进入 shell 命令。发布新应用版本后，维护者需要手动重跑此工作流（或推送网站更新）以刷新下载清单。

由维护者审查后，在此仓库 Settings → Pages 选择 **GitHub Actions**，确认默认分支为 `main`，然后首次运行部署。仓库必须发布为 `Free-IDE/FreeIDE-Website`；本地实施未提交、未推送、未部署。

## Windows / Vim 配套预览

`previews/windows-vim.json` 是随网站审查的独立预览清单，构建时生成静态 `/preview/` 页面；主导航和首页提示可发现该入口。应用与插件均为 0.1.1，原生编辑器契约为 3；下载分别固定为 `Free-IDE/FreeIDE` 与 `Free-IDE/Plugin-Vim` 的 `v0.1.1-preview.1` Release 资源。预览不会替换 `/releases/latest` 稳定版抓取、稳定下载或安装脚本默认行为；现有稳定快照仍为 v0.1.0。Pages 工作流无需额外请求预览 API，照常获取真实稳定版后生成全部六页。

`scripts/preview.mjs` 对清单字段、通道、平台、版本、契约、验证标签、精确所有者 / 仓库 / 标签 / 文件名 / HTTPS URL 实行允许列表校验，并验证字节数和小写 SHA-256 格式；未知字段或非规范链接导致构建失败。它不将预发布纳入稳定版验证器。

校验值由本机修复产物直接计算：应用源文件 `FreeIDE-0.1.1-Windows-x64-hotinstall-fix.zip` 为 6,055,748 字节，SHA-256 为 `21f00d163bc72e428da86c202fd8f30d5b8266ec2b67f72924b4de46b5f5fe9e`；发布时对应文件名为 `FreeIDE-0.1.1-windows-x86_64.zip`，仅改名、保持字节一致。插件 `vim-0.1.1-windows-x86_64.fpk` 为 92,402 字节，SHA-256 为 `1224989f46273961af25af1167770a7dba6800fd4540a1e4e764544f736a5a19`。离线 CI 检查已审查的这些值、链接、安装与验证标签、确定性渲染，以及所有本地链接和锚点；不联网下载二进制，也不假装重新校验远端文件。

预览页明确说明 Windows 交叉构建与原生 Linux 自动化测试通过，**尚未进行 Windows 真机手动验证**。提供关闭旧进程、解压至新目录、配套安装 / 更新插件、首次安装预期免重启与更新可能待重启、底部 Vim 菜单启停和状态持久化说明，以及 Microsoft 官方运行库文档、双方 Release 和源码入口。网站不自动下载、安装或执行软件；发布者仍须确保两处公开预发布资源确实上传了这组相同字节。

## 安装脚本与签名仓库的后续接入

当前 `static/install.sh` 只向 stderr 输出不可用原因与手动下载地址，返回退出码 1；无网络请求、提权、包管理命令或系统文件改动。生产 GPG 公钥尚未配置，故不得宣称 apt、dnf、pacman、Homebrew 或其他包管理器安装可用。

其预期部署地址仅为 **https://free-ide.github.io/FreeIDE-Website/install.sh**。组织根路径 `https://free-ide.github.io/install.sh` 不由此项目部署，尚未发布。不要宣传根路径命令，也不要将当前失败说明当作可用安装器。

生产签名配置、正式支持的发行版矩阵和验证流程就绪后，可审查并从兄弟项目 `../FreeIDE-Repository` 接入安装器；同时更新文档、测试与工作流。不要直接复制测试密钥或启用尚未验证的软件源。

## 许可

网站使用 MIT 许可；LICENSE 保留主项目原始版权声明，内容复制自经读取的 `FreeIDE/LICENSE`。第三方应用、插件与二进制的许可由各自项目负责；网站不重新分发应用二进制。
