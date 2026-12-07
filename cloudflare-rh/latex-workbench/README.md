# RHMath 在线 LaTeX 工作台（独立部署）

> **2026-12-07 集成分支实测更新**：PR #21 的分阶段 CI [47784417235](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47784417235) 的 smoke 和 remote-book 两个任务均通过。固定 TeX Live 2026 同源资源下，XeLaTeX 与 LuaLaTeX 的中文联合书籍（含 Biber、MakeIndex）真实 PDF 和资源请求证据均通过；原版 ElegantBook v4.7、ElegantNote v2.70、ElegantPaper v0.12 随工程提供的固定类文件也分别通过 XeLaTeX 中文、证明及文献标记实编检查。此结论仅适用于该 CI 的独立工作台、固定资源及夹具，不代表主站 SDK、离线 Extra、任意用户工程或生产部署已经通过。下文旧记录保留为历史证据，不覆盖本次结果。
>
> 复验入口：分阶段工作流手动选择 `remote-book`（同时执行原版 Elegant 专项），或 `remote-elegant` 单独执行模板专项；资源生成脚本使用已验收的固定发行镜像摘要及上游字体索引。管理员仍需按下文部署安全边界单独配置可用的独立服务。主站导出的高级工程 ZIP 须在高级版明确确认导入并核对编译设置、另行启用同源资源；不会自动上传、切换引擎或恢复远程联网授权。

> **当前版本同步（2026-12-06）**：2026-12-06 源码基线 `1c2217e`，PR #2、#3、#4 已合并。统一目录 `/research-hub.html`，一体化工作台 `/latex.html`：科研计算、专业数学、AI 与 Office、LaTeX、文献证据、测量六模块同页；90 项浏览器计算、162 项专业算法、13 学科、40 套流程、25 个开放数学登记页面。保留独立入口与开放数学/Lean，跨模块项目数据和模型配置尚未完全统一。 最新 main 独立科研回归通过；主站构建因全平台搜索排序断言失败而阻断，原生编译 SyncTeX 查询验收失败；最新部署在构建阶段失败，此前部署明确缺少 `CLOUDFLARE_API_TOKEN`。候选 XeLaTeX 修复仍在诊断分支。源码合并不代表完整验收或生产发布成功。 主站工作台不是本目录独立 TeXlyre、快速编译器及原生 TeX Live 服务已融合为一个引擎；54 个新增控件以前缀隔离。main 仍固定旧运行时，候选 XeLaTeX、SyncTeX、BibTeX、中文 pdfLaTeX 已分项实测，ctexbook 缺失仍阻断完整验收。 详见[统一版本与验收索引](../../docs/RHMATH-CURRENT.zh-CN.md)。以下历史测试按原验证对象理解。

长期建设目标、优先级及验收标准以 [RHMath 综合智能工作平台开发需求](../../docs/RHMATH-REQUIREMENTS.zh-CN.md) 为准。本文记录当前实现与运行限制，不将规划视为已完成能力。

RHMath Pages 主站 `/latex.html` 保留双引擎工作台，并提供独立高级编译器入口。公开入口直达 TeXlyre 官方在线编辑器；不自动传文件或密钥，不宣称外部服务是本站自建服务。真正自建编辑器使用本目录独立 Docker 配置，保持 RHMath Pages、D1、Agent、Lean 完全不变。

## 构建与运行

在装有 Docker 和 Docker Compose 的 Linux/WSL 或服务器上，进入本目录：

```sh
docker compose build
docker compose up -d
curl -f http://127.0.0.1:4173/texlyre/
```

固定 TeXlyre v0.14.1 提交 697759981a2a7291fdd3855ea6e09cc6ca5c7723，npm ci 使用上游锁文件；BusyTeX 1.4.1 资源校验 SHA-256，TeX Live 2026。构建需网络、数 GB 磁盘和充足内存。其他上游资源及基础镜像标签尚非逐一内容寻址，不承诺位级可复现。不要把大体积 WASM/data 放进 Cloudflare Pages。服务只绑定回环端口；通过独立 HTTPS 域名及受控反向代理开放。保持 /texlyre/ 路径以匹配上游 Vite 与 Service Worker。若只使用浏览器公开入口，不必购买编译服务器。

自建静态应用仍可能使用上游的宏包下载、信令和可选联网服务；完全独立部署需进一步配置 https://github.com/TeXlyre/texlyre-infrastructure 及 TeX Live 2026 包服务器，并审计其默认联网设置。不要将真实论文或密钥交给未知第三方。源代码和许可证由独立服务提供；发布前需核对所有第三方资产许可及对应源码义务。不要将 AGPL 源码混入私有 RHMath 主仓库后声称可不履行许可证。

## 验收

- minimal.tex 使用 pdfLaTeX、XeLaTeX、LuaLaTeX，确认真实 PDF 可下载，错误输入须返回错误日志。
- 中文 main.tex 连同 sections/proof.tex 和 references.bib 导入；选择 BusyTeX XeLaTeX，运行 latexmk/Biber，核对中文、引用、目录和 TikZ。
- ElegantBook/ElegantPaper 使用用户合法持有的完整工程及模板，确认字体、索引、图片和参考文献；不能用单文件示例冒充这些工程通过。
- SyncTeX 双向跳转、多人协作、Git 同步、离线重开及移动端需要真实浏览器验证。
- 依赖外部程序、shell-escape、系统字体及特殊宏包不能承诺浏览器百分之百等价于桌面 TeX Live。需要时另建隔离的完整 TeX Live 服务，禁止公开执行任意 shell。

当前为集成代码及固定版本构建配方；真实 TeXlyre 构建、浏览器三引擎及自建公网部署尚未执行。版本升级需重新核对 upstream release、提交、资源哈希、许可证及全部测试后再发布。

## 独立快速编译器
构建成功后访问 http://127.0.0.1:4173/texlyre/rhmath-quick/ 。直接调用 BusyTeX Web Worker，支持目录导入、主文件编辑、三引擎、BibTeX/Biber、MakeIndex、日志及 PDF/SyncTeX 下载。工程限制512文件、64 MiB；5分钟超时，关闭 shell escape，不自动发送论文。仅使用所选本地宏包集合，完整协作、ZIP/Git 等仍由 TeXlyre 负责。快速编译器按 AGPL-3.0-or-later 提供源码。真实 WASM 运行及中文覆盖仍须验收。

## ZIP 工程与浏览器端验收
快速编译页支持 ZIP（stored/deflate，UTF-8 文件名；不支持 ZIP64、加密、多卷）、64 MiB 解压总上限、CRC 校验、重复路径与路径穿越拦截、子文件编辑，以及原始图片和二进制资源的无损工程导出。导入替换工程需要明确确认；导出不含编译缓存。浏览器验收脚本 test-browser.py 检查三引擎真实 PDF、无效输入拒绝、中文多文件及 Biber、ZIP 重新导入导出。GitHub Actions RHMath LaTeX browser acceptance 独立运行，不需要生产密钥、不部署生产。该门禁未通过前不得声称在线编译已完整复现。


## 本地自动保存
快速编译器在当前浏览器的 IndexedDB 中自动保存当前工程、主文件、编辑位置及引擎/宏包集/Biber/BibTeX/MakeIndex 设置；切换标签页或刷新时会尝试立即落盘，刷新后恢复。数据只保存在当前浏览器配置文件，不上传 Cloudflare、D1 或第三方服务，也不在设备间同步；清理浏览器站点数据、使用无痕窗口或更换设备可能导致本地副本丢失。重要论文请定期导出 ZIP 备份。页面提供“清除本机自动保存”操作，只删除本地快照，不删除当前内存工程。浏览器存储空间不足时会显示保存失败，请立即导出 ZIP。

## MakeIndex 专项验收（原生与浏览器分开）

`public/latex/examples/index.tex` 是公开自编数学索引样例。原生三引擎各执行首次编译、MakeIndex、再次编译，并检查 `.ind` 和 PDF 文本确实包含 `Cauchy inequality, 1`、`Integral, 2`；不是只检查 PDF 文件存在。`test-native.mjs` 纳入上述回归，`test-browser.py` 对三种 WASM 引擎分别验证相同索引文本。原生实测证据见 `native-evidence.json` 及 `makeindex-evidence.json`；不能替代浏览器验收。高级版设置建议同时检查主文件和 1 MiB 以内的 TeX/样式/类子文件，遇到冲突后端要求手动选择。启动期间锁定编辑控件，避免恢复中的本地数据被用户误覆盖。

高级编译器自动保存采用 IndexedDB 事务内版本比较，拒绝旧标签页覆盖新版本；旧格式快照可读取并在下一次保存时升级版本。新增独立保存状态、手动保存、自动保存开关，清除本机备份后刷新仍关闭自动保存。遇到冲突暂停保存，需先导出当前 ZIP 再刷新核对。浏览器真实双标签页回归测试已加入门禁，尚待实际运行。

实验性 SyncTeX 定位：读取引擎实际返回的 SyncTeX v1 文本或 gzip，限制 24 MiB 解压及 15 万点；仅识别项目根下的文件和标准 PDF 坐标（Unit 1、Magnification 1000、零偏移）。PDF.js 使用固定上游锁定版本及本地资源，点击当前源码行定位 PDF 页及点、双击页面近似回到源码。只处理 x/g/h 点记录，不实现完整 libsynctex 框匹配、旋转/裁切或所有特殊坐标；无匹配时明确提示，源稿变化后立即失效。原生三引擎样例记录已经检查；真实 WASM 输出及浏览器 UI 尚待验收。

## 原版 Elegant 专项验收

固定上游发布 ElegantBook v4.7、ElegantNote v2.70、ElegantPaper v0.12 的提交及原版类 Git blob，记录于 `elegant-versions.json`（LPPL 1.3c）。`test-elegant-native.mjs` 仅检出这些提交，核对类文件原始字节和许可，再用自编中文数学多文件样例测试 XeLaTeX、Biber、中文文字、公式标签、文献和 PDF 内容，不执行上游构建脚本，不修改原版类。运行 `node cloudflare-rh/latex-workbench/test-elegant-native.mjs elegant-acceptance.json` 或手动启动 `RHMath pinned Elegant native acceptance`。依赖完整 TeX Live 字体和宏包；ElegantBook v4.7 特别要求 TeXGyreTermesX 字体。本机已通过 Git blob 校验取得 ElegantPaper v0.12 原版类并实际运行 XeLaTeX；首次编译因 texgyretermes-regular.otf 缺失而失败，见 `elegant-native-local-evidence.json`。其他两类未实编，三类均未声称通过；该门禁与浏览器 WASM、生产部署独立。主站提供固定提交源码入口，不自动分发第三方模板或字体。

原生验收增加原版类声明的 8 个 OTF 字体文件预检（kpsewhich 或 Fontconfig），失败单独记录 `font-preflight` 及缺失文件名；不以替换字体掩盖缺失。CI 显式安装 fonts-texgyre/fontconfig。可设置 `RHMATH_ELEGANT_SOURCE_DIR` 指向已检出的三个上游仓库目录（子目录名 ElegantBook、ElegantNote、ElegantPaper），脚本仍校验固定 commit、class blob 与许可证，不需要再次下载。该模式只减少获取原版源码的网络依赖，字体与宏包仍需预先安装。

高级快速编译器新增按需启用的 CodeMirror 6 专业编辑器（使用固定 TeXlyre 上游锁文件已有依赖，非 Monaco、无外部 CDN）。支持行号、TeX/BibTeX 高亮、查找替换、括号匹配、撤销/重做、Tab 缩进、Ctrl/⌘+Enter 编译与 Ctrl/⌘+S 保存。原 textarea 作为唯一源码桥接，切换文件重建编辑器，撤销历史不跨文件；加载失败自动回退。编译及工程 I/O 时禁止编辑；当前仍为实验接入，Docker 构建、真实浏览器回归尚未通过。

高级快速编译器使用独立编译快照：冻结主文件内容、引擎、宏包集、文献/索引设置及编辑代数，并复制子文件字节避免 Worker 转移缓冲区影响本地保存。编译时当前文件（普通编辑器/CodeMirror）与手动保存仍可用；文件切换、结构调整、引擎及工程导入保持锁定。发生修改后旧 PDF、日志、SyncTeX 不发布，需重新编译；无并发或自动追加编译。新增快照、非法 UTF-8、配置、缓冲区隔离和旧任务回归测试；真实浏览器仍待验收。

高级快速编译器新增默认关闭的空闲自动编译（5 秒防抖；输入法组合期间暂停；编辑旧快照时合并修改；取消关闭自动模式）。仅复用同一会话中完全未改动工程代数的上次成功 PDF/SyncTeX/日志，缓存上限 30 MiB，复制结果以避免缓冲区转移或修改；源文件或设置变化立即失效，撤销恢复也重新编译。强制重新编译跳过结果缓存。不是引擎级增量编译，也不保留跨会话 PDF。真实浏览器回归尚未运行。

BusyTeX 接口复核：TeXlyre 固定提交 `697759981a2a7291fdd3855ea6e09cc6ca5c7723` 的 package-lock 锁定 1.4.1；对应上游源码 `TeXlyre/texlyre-busytex@61b83cde2836d42cf941f6559d36c9678d52cbf2` 声明 `mainTexPath`、`biber`、`shellEscape` 与 `synctex`（源码版本号 1.4.1，不等于已核对 npm tarball 字节）。高级版采用与 TeXlyre 一致的 combined WASM，三引擎由各自 wrapper 选择 driver，不配置远程宏包 endpoint 或 shell handler。构建检查 combined JS/WASM、三个宏包入口与 Biber JS/WASM/data。增加当前资源下载进度（不是整个工程进度）、SyncTeX 实际格式下载与缺失提示、PDF 非标准 userUnit 坐标拦截及 ICC 资源。真实 WASM 构建与浏览器测试仍待执行，不能保证字体包完整。

高级版内置 PDF.js 分页预览不再依赖 SyncTeX：即使缺失或解析失败仍可翻页、跳页、缩放；默认显示内置预览，可额外启用原生 iframe。单页渲染限制像素、尺寸与缩放；定位仅在真实 SyncTeX 可解析时启用。缺字、未定义引用/文献、重跑提示及 Overfull 警告与成功 PDF 分开显示；多轮日志可能包含已解决的早期提示。真实浏览器验收仍未运行。

高级版 PDF 阅读增加按需内嵌书签导航与正文页搜索。书签仅解析内部 PDF destination（最多遍历 300 项、深度 12），绝不打开外链或执行动作；支持 named destination 及页引用。搜索每次最多 100 页、每页最多 262144 字符，PDF.js 流式提取并支持取消、工程变更后的旧任务隔离。忽略空白、大小写并做 NFKC 归一化；只返回匹配页、不高亮具体位置、不做 OCR；未完整读取页面明确提示。新增模块测试与真实浏览器回归步骤，实际 WASM/PDF.js 浏览器测试仍待执行。

主站与高级版共用 `quick/zip-reader.mjs`，主站保留原导入入口并转发；高级版保留原 ZIP 写入器及 64 MiB/512 文件限制，主站保持原 21 MiB/101 文件限制。统一校验 local/central header、带/不带签名的数据描述符、非普通 Unix 文件类型、重复/前缀路径、记录重叠、解压长度及 CRC。实际 Node zlib 生成 deflate 测试覆盖两种描述符、伪造长度、CRC 和特殊文件类型；两套构建运行同一测试。不会执行 ZIP 内文件。尚未验证真实浏览器导入。

高级版工程导入：目录必须有唯一根且浏览器相对路径与文件名一致；本次添加拒绝重复文件（含大小写/NFC 碰撞）。添加附件不重新猜测已有主文件，并尽量保留当前编辑文件。ZIP 若全部文件位于同一外层目录，先询问是否去除这一层（取消则保留），随后识别清单和主文件，再确认替换工程。仅改变导入路径，不修改原始 TeX/Bib/图片字节。切换主文件时验证 UTF-8 和工程成员关系。嵌套主文件与工程根目录不一致时，仍需用户核对相对路径；未实现任意目录的编译工作目录切换。

高级版新增显式编译根选择，默认保持工程根目录行为。选择主文件所在目录时，只将其子树按相对路径传入临时 WASM 工程，主文件传为 basename；界面显示根目录、引擎主文件路径及被排除的外部文件数量，不修改原稿或 ZIP。依赖根目录外文件时应使用工程根模式或调整项目结构；不允许通过路径穿越导入。编译日志及 SyncTeX 按编译时冻结的路径映射返回原始工程路径，缓存复用采用同一根目录设置。设置保存在本机 IndexedDB，旧快照默认工程根目录；ZIP 配置暂不包含此选项，导入/重置回到默认。真实 WASM 嵌套主文件验收待运行。

编译根目录迁移：ZIP 清单 v1 的高级配置增加可选 `scope`（`main` 或 `project`），缺省为 `project`。仅在选择主文件目录时写入额外字段，旧格式工程仍可导入；旧版严格白名单客户端可能拒绝含新字段的清单。高级版确认恢复配置后应用该根目录，重新计算排除文件；主站拒绝声明嵌套主文件的清单，不误选其他根文件。根级主文件的高级设置仍可在主站保留。无配置 ZIP 不受影响。新增完整 ZIP 往返的浏览器测试步骤，实际浏览器待验收。

## 传统 BibTeX 实编验收

新增自编 `public/latex/examples/bibtex.tex`，使用 `plain` 文献样式、`references.bib`、定理交叉引用与编号引用。`test-native.mjs` 对三引擎分别执行首轮 TeX、BibTeX、两轮 TeX，校验 PDF 文本、BBL、AUX、最终日志；可通过 `RHMATH_BIBTEX_BIN` 指定本机受信任的 BibTeX 可执行文件。新手动工作流 `RHMath native LaTeX fixture acceptance` 独立运行原生验收，无需 Docker 或生产密钥。浏览器验收脚本新增三种 WASM 引擎传统 BibTeX 实编，待运行。实际本机结果见 `bibtex-native-evidence.json`；本机默认 bibtex 链接损坏，明确使用 /usr/bin/bibtex.original；未改系统。高级版静态建议仅扫描选定编译根内的文件，避免范围外的文献设置污染。主站验收触发路径补齐共享模块及样例。


## 高级编译资源完整性门禁

独立 Docker 构建现在检查 BusyTeX worker/pipeline、三种宏包集的 JS 与 data 配对文件，以及 Biber JS/WASM/data。将固定 SHA-256 归档解出的 13 项资源与实际 dist 文件逐字节比较，并检查两个 WASM 的 v1 文件头。Nginx 对 data 明确返回二进制 MIME。浏览器验收启动前先检查全部 13 项 HTTP 资源，对 WASM/data 仅请求前 8 字节，确认 Range 响应和 WASM 文件头，避免重复下载整个大文件。此门禁不证明任意宏包或字体已安装；Extra 仍不是完整 TeX Live，超出预置宏包的工程需要另行部署经过审计的宏包服务器。实际 Docker 与浏览器验收尚待运行。


## 可选同源 TeX Live 2026 按需宏包服务（实验）

快速编译器默认关闭此选项。用户确认后仅向本部署同源 `/rhmath-texlive` 传递 BusyTeX 1.4.1 的 `remoteEndpoint`；上游协议为 GET /<format_id>/<filename>，返回文件字节与 fileid 响应头。不会接受任意 URL、从 ZIP 恢复选项、开启 shell escape 或主动上传完整稿件；文件查找请求可能包含稿件相关名称及网络元数据。切换选项关闭空闲自动编译，远程结果不复用缓存。刷新或更换完整工程后重新确认。

管理员需独立部署兼容的 TeX Live 2026 资源服务，参考 https://github.com/TeXlyre/texlyre-busytex-build/tree/main/texlive-server ，先审计并固定实际兼容版本，挂载只读 texmf-dist（含正确的 busytex-fontindex.txt 等字体资产），限制资源请求速率、体积及路径、审计日志隐私。不要挂载用户论文或秘密目录。通过已有同源 HTTPS 反向代理将 /rhmath-texlive/ 去掉前缀转发至该内部服务的 /，保留 fileid 和上游协议状态码；禁止向外部域名跳转，不转发浏览器 Cookie 或 Authorization，不提供通用 URL 代理。默认 Compose 不启动资源服务，因此该路由在未启用服务时不可用。仅在隔离测试环境验证资源协议、字体与三引擎真实编译后开放生产；并非现成完整 TeX Live 服务，未确认 Elegant 原版字体可用。

### 独立只读资源服务实现

本仓库的 `texlive_server.py` 实现受限的 BusyTeX 文件查询协议（参考固定上游 `TeXlyre/texlyre-busytex-build@d45c17bf9e9cff60b1092024730561b51777d453` 的实际 server.py；不存在返回 404，而非其 README 所述 301）。只允许 ASCII basename，支持精确文件名及部分 kpse 格式扩展名补全；大小写不敏感，重名按排序后的树遍历首次匹配，非完整 kpathsea 查找。忽略 doc/source、符号链接、空文件和超过 64 MiB 的单文件；最多 16 个并发处理线程。仅挂载管理员信任、不可变的 texmf-dist；绝不可包含论文、密钥或任意用户目录。服务启动检查 tex/fonts 与 busytex-fontindex.txt 存在，不自动下载或生成 TeX Live 2026 资源，也不证明版本或字体索引内容正确。应使用与 WASM 匹配的 TeX Live 2026 全量树及上游生成的字体索引。管理员变更资源需重启服务重建索引。

启用（在本目录运行）：

```sh
RHMATH_TEXMF_ROOT=/absolute/path/to/texmf-dist RHMATH_TEXLIVE_RELEASE_FILE=/absolute/path/to/release-texlive.txt docker compose --profile texlive up -d --build
curl -fI http://127.0.0.1:4173/rhmath-texlive/0/rhmath-health.json
curl -fI http://127.0.0.1:4173/rhmath-texlive/26/busytex-fontindex.txt
curl -fI http://127.0.0.1:4173/rhmath-texlive/26/article.cls
```

资源容器不绑定宿主机端口，使用非 root、只读根文件系统和只读绑定挂载。Nginx 固定转发到内部 texlive:8070，限制请求方法、路径、速率，不转发浏览器请求头或正文，关闭本路由访问日志；默认部署不启动资源容器。上层代理仍需配置隐私日志策略和访问控制。Python 基础镜像标签暂未固定 digest，不承诺位级可复现。默认离线模式不需要此服务。服务缺失时按需模式无法工作。

本机 Python HTTP 测试验证真实响应字节、fileid、HEAD、字体索引、404、路径穿越、符号链接、超限文件与非法参数；在本机已有（未验证为 2026）的 texmf-dist 索引出 161387 个不同名称，找到 article.cls 和 amsmath.sty。实际执行 nginx -t 通过（配置 Git blob 与仓库完全一致）；本机将监听端口及 Docker DNS 后端替换为回环测试地址，代理实测 GET/HEAD、fileid、404、非法 query、POST 拒绝均通过。尚未完成 Docker 实际构建及容器 DNS 联调、2026 资源安装或浏览器 WASM 远程宏包及字体实编；不能据此宣称 Elegant 或任意宏包已通过。


资源服务启动门禁现要求同一资源安装的原始 release-texlive.txt 首行声明 2026，article/amsmath/ctexbook/fontspec/biblatex/FandolSong-Regular.otf 与字体索引存在，字体索引具有 busytex-fontindex 1 首行及非空记录。该标记是管理员提供的版本证据，不是全量资源的密码学认证；不能通过伪造版本标记替代安装。新增保留的 /0/rhmath-health.json GET/HEAD 健康协议与容器 healthcheck，客户端启用前通过 8 秒超时 HEAD 验证 2026、协议 1 和 JSON 类型，失败保持本地模式。实际本机测试：使用临时 2026 标记与合成资源验证健康接口，拒绝本机真实 2025 标记、缺类文件、错误或空字体索引；未安装 2026 或完成 WASM 实编。

## 中文数学书稿联合实编验收

新增共享样例 `public/latex/examples/combined/`（主文件、子文件、文献库），同时覆盖 ctexbook/Fandol、章节目录、带章号的数学定理及公式、跨章引用、Biber 编号文献、MakeIndex 索引。2026-11-29 本机 TeX Live 2025/dev/Debian 原生 latexmk 的 XeLaTeX 与 LuaLaTeX 两条流程均完成，最终均为 5 页；PDF 大小分别 36507 与 65357 字节。实际 pdftotext、AUX、BBL、IND、TOC 与最终日志核对通过：公式与定理编号 1.1、文献 [1]、索引 RHMath Inequality 页 2 和 RHMath Integral 页 3。LuaLaTeX 多轮运行较慢，工具首次等待超时后进程完成并复核最终输出。原生 PDF SHA-256 分别为 c0c22d1e8e165d4ba3c30df21189ec464aa596173583040c824b1b1b97d3b9ec 与 8aa6ef8a3b6d1c576814802a010088bd92dcc87a795c346155b29100768ff6b7（仅本次产物指纹，非可复现性断言）。三份样例 Git blob 与本机实编输入完全一致。原生回归脚本加入双引擎联合检查；浏览器验收脚本加入同一工程及 PDF 文本检查，允许保守日志待核验标记但仍须验证实际文本。完整原生脚本、Docker/WASM 浏览器测试尚未重新运行。Elegant 原版仍因本机缺少 TeX Gyre Heros/Termes OTF 未验收，完整 TeX Live 2026 安装与正式部署未完成。


## 原版 Elegant 字体资源专项审计

资源服务新增 `--audit-fonts` 运维入口，允许对实际 texmf-dist 进行只读审计，不启动服务、不伪造版本标记：

```sh
TEXMF_ROOT=/absolute/path/to/texmf-dist python3 texlive_server.py --audit-fonts
python3 -m unittest -v test_texlive_server
curl -fsS http://127.0.0.1:4173/rhmath-texlive/0/rhmath-health.json
```

报告区分文件缺失/头部无效（missing）及文件存在但未收入字体索引（unlisted）；catalogPresent=false 时没有核验索引成员，不能将空 unlisted 理解为索引通过。Fandol 六个主要 OTF 均须具备有效的 SFNT 文件头及目录记录方可启动；三种 Elegant 字体组独立报告，缺失不阻断普通中文工程。校验上游 busytex-fontindex 1 的 17 列记录、字体面编号和重复记录；不等于完整字形解析、字体族匹配或 PDF 实编。字体索引仍须由对应版本的上游生成器生成，不能用测试记录替代。健康接口 JSON 增加 fontFaces 和 fonts 字段，HEAD 协议不变。

本机真实 TeX Live 2025 树索引 161387 个资源名称，Fandol 6/6、ElegantBook 4/8、ElegantNote 0/8、ElegantPaper 0/8 文件头预检通过；未发现现有 BusyTeX 字体索引。缺失 Heros 和 Termes 各四种字重/字形 OTF；Type1 字体不是原版模板要求的 OTF，不以其冒充。容器中 deb.debian.org DNS 不通，未安装新字体。7 项 Python unittest（包括错误头、重复面、缺字库、未列入索引与旧版本拒绝）全部通过；测试使用合成目录及文件头，仅验证门禁逻辑。两个 Python 文件的远程 Git blob 与本机实际测试源码一致。尚未完成 2026 安装、原版 Elegant 实编或 WASM/生产部署。


## 按编译引擎选择同名资源

按需服务在保留旧 /<format_id>/<filename> 与健康接口的同时，新增 /xe/、/pdf/、/lua/ 引擎前缀。客户端按实际编译快照选用固定同源引擎路径；Nginx 仅放行三种固定前缀。一次扫描记录同名资源，按引擎的常规 TeX 输入目录优先级处理冲突（例如 XeLaTeX 的 xelatex/latex/xetex/generic），不优先使用 latex-dev 或其他格式目录。不改变字体/非 TeX 输入资源的原匹配方式。该策略不是完整 kpathsea，不保证任意引擎环境变量、路径依赖或所有格式均完全相同。

本机真实 TeX Live 2025 树：161387 个名称、525 个同名键，其中 322 个 TeX 输入类型冲突键。分别使用 kpsewhich --progname=xelatex/pdflatex/lualatex --format=tex 比较，三引擎各有 319 个在当前树内可对照的结果；旧策略的路径差异分别为 5、4、4，新策略均为 0。Python unittest 8 项通过，包含真实本机 HTTP 对三个引擎的合成同名宏包字节及 fileid、旧路径兼容检查。尚未安装 2026 或完成 WASM 实编；真实原版 Elegant 字体下载仍受网络限制。


## 缺失宏包诊断与真实远程加载专项验收

高级版先渲染失败轮次的警告，再检查 PDF；从 TeX 实际 File ... not found 记录提取最多 32 个不同文件名（包括工程图片及子文件，不擅自判断为缺包）。同时检查各轮 log；不执行自动安装，不替换原稿。2026-11-29 本机三种原生引擎对不存在的 rhmath-absent-test.sty 均真实退出 1，并返回相同 File ... not found 格式。

独立测试环境可启用 RHMATH_TEST_REMOTE=1，执行 test-browser.py 的远程宏包专项验收。必须先在仅供验收的、已核验的 TeX Live 2026 树中放入 tex/latex/rhmath-test/rhmath-remote-acceptance.sty，重建资源索引。不要修改生产树；此测试包绝不能放入预置 WASM 宏包集或用户工程。文件精确内容（ASCII，LF，末尾换行）：

```latex
\NeedsTeXFormat{LaTeX2e}
\ProvidesPackage{rhmath-remote-acceptance}
\newcommand{\RHMathRemoteMarker}{RHMathRemotePackageMarker2026}
\endinput
```
验收逐一使用全新浏览器上下文，首先关闭远程模式，要求编译失败且缺失文件诊断显示测试包；然后用户确认开启远程服务，必须捕获实际引擎路径的 HTTP 200 响应、fileid 与测试包 SHA-256 一致，并从生成的 PDF 提取远程宏包定义的独有文本。仅有成功 PDF 或健康接口通过不算远程加载成功。不模拟引擎响应、不跳过真实资源请求。当前没有 BusyTeX WASM/data 资源和完整 2026 树，因此此浏览器验收尚未执行。


## 独立编译阶段时限

复核 BusyTeX 1.4.1 固定源码（busytex-runner.ts）：初始化无有效下载进度约 120 秒会拒绝，worker compileWithWorker 内部固定 180 秒超时。RHMath 不修改上游包或承诺突破其限制；将原先 300 秒共用外层计时改成按需资源预检 8 秒、资源初始化最多 300 秒、编译外层 185 秒（内部 180 秒仍生效）。取消、页面卸载与阶段切换清理计时器，旧阶段回调无效；每次远程编译在初始化前执行同源 HEAD，服务失败不静默切换本地模式，并暂停自动编译，保留原稿。浏览器回归等待上限同步调整。编译超限仍建议分章测试或本地完整 TeX Live；尚未实测 WASM 或生产部署。


## 可选长时编译构建（实验）

默认仍使用上游 180 秒编译限制。显式设置 RHMATH_LONG_COMPILE=1 docker compose build latex（随后在测试环境启动）时，仅对 RHMath quick Vite bundle 的固定 texlyre-busytex 1.4.1 dist/index.js 执行构建期单点补丁：唯一匹配 Compilation timeout 的 setTimeout 180000 改为 600000。版本、模块路径、匹配数或编译器签名不符即构建失败；不得自动放宽匹配。完整 TeXlyre 应用和原始 WASM 数据不修改。前端通过同一个构建配置注入时限，外层编译阶段多 5 秒；初始化与预检不变，取消仍终止独立 Worker。源码归档含配置、锁定上游源码链接和修改说明。

单元测试使用合成 JS 片段验证版本错误、重复匹配、错误模块、未执行补丁及重复执行均拦截；不是发布包构建验证。本机 registry.npmjs.org DNS 不通，未取得实际 npm 1.4.1 发布字节，也无 Docker。此选项仅为实验，必须完成真实构建、超过 180 秒的可控测试工程实编和停止任务测试才能部署；不能据此宣称 10 分钟编译已经上线。浏览器验收等待预算调大以适配可选模式。


## 大型书稿分章试编（实验）

高级版新增“识别可试编章节”和全文/单章选择。仅识别主文件正文中的独立字面 \\include{chapters/name} 行，要求对应 .tex 文件位于当前编译根；仅接受 ASCII 安全相对路径及不带扩展名的参数，不改写 \\input、动态宏、已有 \\includeonly 或不明确的 begin-document 行。编译前重新校验选择，在临时主文件的 begin-document 同一行插入 \\includeonly，保持行数与原稿字节、ZIP 及本地保存不变。局部结果明确标记，PDF 文件名带 -partial，不复用成功缓存，手动编译；切换主文件/编译根或替换工程回到全文。没有跨任务 AUX 复用，跳过章节编号、交叉引用、目录、文献和索引可能不完整；并非增量编译或全文定稿。

本机真实 XeLaTeX 原生 ctexbook/Fandol 两章样例，完整编译两轮得到 2 页，临时主文件只试编第二章两轮得到 1 页，pdftotext 确认完整 PDF 同时有第一、二章标记，局部 PDF 只有第二章标记；后者章号从 1 开始，证明不宜用于最终书稿。16 项专项 JS 断言验证临时源、行数、原稿不变、根范围及拒绝情况；本轮未运行完整 Docker/WASM 浏览器验收。


## 分章 AUX 基线复用（实验）

上游 BusyTeX 1.4.1 的 readProjectFiles() 读取实际 Worker 项目目录；每次 compile 重建 MEMFS，故需在成功全文编译后、销毁 Worker 前显式读取。可选“保留上次全文 AUX”默认关闭；仅保存主 AUX 和全部直接 include 章节 AUX，单文件不超过 512 KiB、合计 2 MiB，基线输入快照最多 16 MiB。读取 API 会暂时返回整个项目输出，8 秒等待超时则放弃，不影响已生成全文 PDF。要求全部预期 AUX 存在、文件头合理、实际最终 TeX 轮次日志无未解决警告且其他轮次无致命错误；早期引用/rerun 提示可在最终轮次解决。仅本地宏包集、根层主文件、至少两章、无已有辅助文件、未启用文献/索引工具。比对主源、设置、文件集合及除当前章节外的字节，匹配才向独立 Worker 临时注入 AUX；不修改原稿、不写入 ZIP 或持久存储、不更新局部基线。局部 PDF 始终标记试编，可能包含旧引用或计数（选中章节改变可能影响后续章节）；不作为完整书稿。

本机 TeX Live 2025 原生 XeLaTeX 实测：全文两轮编译后复制 main.aux、chapters/first.aux、chapters/second.aux 至新的局部目录，修改第二章正文并使用 includeonly；局部 PDF 1 页、章号 2、公式 (2.1)、跨章引用 (1.1)，最终日志无未定义引用或缺字。尚未真实运行浏览器 BusyTeX readProjectFiles 或 AUX 注入，不能宣称 WASM 增量编译已通过。


## 目录与传统 BibTeX 快照复用（实验）

扩展上次全文辅助文件基线：主文件含直接 tableofcontents 时要求实际 TOC；传统 BibTeX 开关启用且主文件有明确 bibliography 和 bibliographystyle、扫描未见 biblatex 时要求实际 BBL 和成功的 BibTeX 轮次。保持此前输入快照和辅助文件容量限制。局部编译匹配基线才临时注入；存在 BBL 时仅本次关闭 BibTeX/Biber 执行，保留用户原设置；引用及目录为历史快照，新增引用可能未定义、删除引用仍可能留在文献表，目录页码和条目可能过时，必须全文重编才可定稿。Biber、MakeIndex、远程宏包及已有辅助文件仍不支持；静态识别不是完整 TeX 解析。

本机实际 pdflatex + bibtex.original + 两轮 pdflatex 全文编译后，将真实 AUX、TOC、BBL 复制到独立目录，修改第二章正文并 includeonly，仅运行 pdflatex。pdftotext 实际显示 Chapter 2、SecondMarkerEdited [2]、See chapter 1、原目录两章条目及两条完整文献；最终日志未匹配 undefined 或 Rerun。此结果不是浏览器 WASM 实编证据，尚未验证实际 Worker BBL 复用及部署。


## Biber 与单一 MakeIndex 历史快照（实验）

在既有 AUX/TOC/传统 BibTeX 基线基础上，支持显式 backend=biber 的主文件单一 biblatex 文献库、无 refsection/refsegment/refcontext/defernumbers 等复杂配置、单一标准 makeidx 索引。只在真实全文成功且最终 TeX 轮次通过已有检查、Biber/MakeIndex 真实退出码为 0、全部预期 AUX/TOC/BBL/IND 存在时保留；BBL 检查 biblatex 格式头（非完整格式解析），IND 检查 theindex 起始命令，维持 2 MiB 限制。局部匹配基线时仅临时关闭对应工具，不改用户配置，不保存或导出辅助文件。BCF/IDX 不复用，文献编号与索引均为历史快照，新增文献或索引可能无法显示，旧内容也可能保留。静态识别不是完整 TeX 解析，不支持多文献分区/多索引、远程模式、已有辅助文件。

本机真实 pdfLaTeX + Biber 2.20 + MakeIndex 全文编译，最终日志未匹配 undefined/rerun/缺字；复制 6 个实际 AUX/TOC/BBL/IND 文件到独立目录，仅修改第二章正文、includeonly 后运行两轮 pdfLaTeX（不运行 Biber/MakeIndex），PDF 共 4 页，实际文本显示 Chapter 2、SecondMarkerEdited [2]、See chapter 1、两条文献及 AlphaTerm, 2 / BetaTerm, 3 索引。局部最终日志仍报告 There were undefined references 和 Please (re)run Biber，不能判定文献已收敛，警告必须保留。最终交付须重新全文编译。浏览器 WASM 实编及部署未验证。

补充：分章注入前重新扫描变更后的章节，若其引入不受支持的文献分区或索引设置则不复用。浏览器验收增加 Biber+MakeIndex 全文与局部 PDF、真实轮次、导出隔离检查；尚未实际运行。


## 基于全文基线的变更分析（实验）

新增“分析修改并建议编译范围”，仅在已显式保留合格全文辅助文件时对当前编译范围内所有输入进行逐字节比较。主文件/配置变化、文件新增删除、非直接章节文件（含共享宏、图片、文献）变化、多章变化、辅助文件不匹配均建议全文；完全一致不建议局部编译。仅一个直接 include 章节文件变化且现有 trialAux 检查通过时提出分章建议。应用前必须确认，不启动编译、不改原稿、不保存额外文件。此为保守输入差异分类，不是完整依赖图，不推断动态宏、共享章节引用、计数器影响或全局副作用；局部 PDF 始终仅试编。回归覆盖无基线、无变化、单章、多章、公共文件、增删、引擎变化、主文件变化及新文献分区拒绝。浏览器验收已加入手动分析并确认后再编译的流程，尚未执行真实 WASM 测试或部署。


## 可选引擎热启动（实验）

复核固定 BusyTeX 1.4.1 runner 与上游 build pipeline 源码：initialize 对已初始化 runner 直接返回，compileWithWorker 每次注册新消息处理器，pipeline 每次卸载并重挂项目 MEMFS、写入本次输入。它不保证整个 WASM 环境或项目目录之外的状态完全重置。因此 RHMath 默认关闭热启动，仅同一页面、同一工程及编译设置的普通本地 pdfLaTeX/XeLaTeX 全文编译可参与；排除 LuaLaTeX、远程资源、文献/索引工具、分章试编和 AUX 捕获。只有 PDF 与保守日志校验通过、快照仍为当前稿件、页面可见时才保留一个 Worker。空闲 45 秒、累计三次实际编译、取消/失败、配置或工程切换、页面隐藏/离开、主动关闭均释放。强制编译丢弃旧引擎后重新初始化。仍实际运行 TeX，不是 PDF 缓存，不承诺完整隔离或确定的提速比例；不可信稿件不要启用。

新增可注入时钟的单槽租约、旧计时回调失效、到期/次数限制、配置隔离测试；浏览器验收脚本增加真实 Worker 事件、修改稿 PDF 文本和关闭后新 Worker 检查。当前未取得完整 WASM 数据，尚未运行真实浏览器热启动测试、内存/耗时基准或生产部署。


## 专业编辑器本地工程补全

使用已锁定 @codemirror/autocomplete 依赖，在 TeX 专业编辑器提供常用数学命令、环境、文档类、宏包、工程标签、BibTeX 文献键、include/input、图片和文献文件路径建议；识别部分自定义命令和环境。当前未保存编辑缓冲优先，路径按选定编译根映射，不请求外部服务，不自动安装宏包。候选按前缀匹配，最多 80 项；当前文件超过 1 MiB 不提供补全，其他文件累计扫描最多 4 MiB，索引最多 1024 文件，忽略不可读文件。抑制常见注释、verb 和 verbatim 等环境，保守静态识别，不是完整 TeX/BibTeX 语法分析；不保证候选宏包存在，不自动补闭合括号或执行命令。新增纯逻辑测试及真实 CodeMirror 点击补全/源码同步验收脚本。实际 npm 构建和浏览器 WASM 验收尚未运行。


## 数学代码片段、环境补齐与实时静态提示

专业编辑器新增 12 个显式选择的 CodeMirror snippet（分式、根式、积分、求和、极限、equation、align、pmatrix、cases、theorem、proof、itemize），使用已锁定 autocomplete 的 snippet API，Tab/Shift+Tab 移动参数，Esc 退出；仅单个空选区可插入，不覆盖已有选中文本，不自动加载宏包。普通 TeX 文件中的明确独立 begin 行仅在尚未闭合、后面没有正文且无参数时按 Enter 补齐，保留缩进与光标；排除 verbatim 等环境、部分带参数环境、已有匹配结束、输入法组合和活动补全。750 ms 延迟的 CodeMirror lint 提示独立环境行的配对问题，保留源位置、最多 100 项，256 KiB 扫描上限，忽略注释及常见不透明环境；存在行内环境命令或已知 catcode/自定义 verbatim 命令时跳过检查。静态提示不理解宏、条件分支、跨文件环境，不能判定真实语法错误，亦不自动修复旧文档。使用实际原生 pdfLaTeX 和 XeLaTeX 编译覆盖上述 12 类片段的代表性数学示例，均成功生成一页 PDF（已加载 amsmath/amssymb/amsthm 并定义 theorem）；这不是 CodeMirror 或 WASM 实编验收。浏览器专项脚本已增加片段 Tab 编辑、环境补齐和警告显示，但尚未执行。生产部署未完成。


## 按需资源三引擎路由预检

保留协议 1 的旧无引擎路径兼容性；新客户端要求健康响应声明 X-RHMath-Engine-Routing: 1（服务仅在三引擎索引均存在时返回），且对选定引擎的固定 /26/article.cls 执行 HEAD，验证 HTTP 200、fileid、MIME 和合理的非零 Content-Length。两次请求共用原 8 秒预检预算，不发送项目内容；资源索引缺失时明确返回 503，不再静默回落至通用索引。启用时检查当前引擎，实际编译前复查快照引擎；旧服务器需同步升级。不代表整个 TeX Live 2026 或全部宏包可用。Compose 健康检查和远程专项验收同步更新。本机 Python 真实回环 HTTP 9 项测试通过（合成目录和健康信息，不代表真实 2026 资源或 WASM 编译）。

本轮补充实测：本机 Nginx（仅测试配置将容器 DNS/端口替换成回环地址）转发实际 TeX Live 2025 article.cls，使用合成健康信息测试协议而非声称 2026 已安装。三个引擎 HEAD 响应头、GET 字节一致性、缺失索引 503、缺失文件 404、路由能力撤销全部通过；Node 原生 fetch 执行同一预检逻辑，三引擎 HEAD 和 AbortController 取消通过。系统 Chromium 成功启动但访问回环网页返回 ERR_BLOCKED_BY_ADMINISTRATOR，未绕过策略，浏览器验收未完成。本机无 Docker 且 npm 域名解析失败，完整 WASM 构建及正式部署仍未完成。


## 分阶段真实验收（独立于生产部署）

`test-browser.py --mode assets` 只验证 13 个固定运行时资源的实际 HTTP HEAD/MIME/长度及 data/WASM Range，拒绝重定向、损坏魔数和缺失资源，不导入 Playwright，不宣称实际编译成功。
`--mode editor` 在资源验收后执行真实浏览器专业编辑器操作，不启动 TeX 编译；`--mode smoke` 对三个引擎分别实际生成 PDF、核对提取文本，并验证故意未定义命令不能生成 PDF（可用 `--engine xe` 等单独执行一个引擎）；`--mode full` 保留全部已有回归，是默认模式。编译助手等待任务结束再判断真实状态和日志，失败即报告末尾日志，不再等待整个成功匹配超时。拒绝 Python -O 关闭断言。

新增仓库根目录 `.github/workflows/rhmath-latex-staged-acceptance.yml`，手动运行可选阶段；仅工作流文件在 main 更新时自动触发 smoke，普通源码提交不自动触发此新增工作流。使用独立回环 Compose 服务、固定上游依赖、真实 HTTP 资源检查及 Playwright Chromium，失败仍记录服务状态和清理容器。不发布镜像、不使用生产密钥、不自动部署。工作流已提交但本会话未获得运行结果，不能将提交或原生测试视为 WASM 验收通过。

本机复核：使用与 assets 模式相同的 Python 资源检查代码、真实 Nginx 和 13 个合成资源文件，正常资源通过，损坏 WASM 魔数、缺少 data 文件、非法 mode/engine 组合、禁用断言均被拒绝。初始测试目录权限导致 Nginx 403，调整临时测试目录读取权限后通过，不涉及生产权限变更。原生 TeX Live 2025 的 pdfLaTeX/XeLaTeX/LuaLaTeX 对同一 smoke 正反例分别执行，三种均成功生成带对应标记的有效 PDF，未定义命令均返回非零、实际日志包含 Undefined control sequence 且无 PDF；并非浏览器实编。当前环境仍无 Docker、浏览器回环访问策略受限，生产环境未部署。

## 本轮本机原生 TeX 实编记录（独立于 WASM）

当前执行环境的 TeX Live 2025/dev 实测：
- pdfLaTeX、XeLaTeX、LuaLaTeX 分别编译含 amsmath/amssymb/amsthm 的有效文稿，生成真实 PDF 并用 pdftotext 核对标记；随后编译含故意未定义控制序列的文稿，三个引擎均以非零退出，日志出现 Undefined control sequence，且未生成 PDF。
- XeLaTeX 与 LuaLaTeX 分别完成中文 ctexbook 实编，包含中文正文、定理、公式、交叉引用、biblatex+Biber 文献和 MakeIndex 索引；连续运行引擎、Biber、MakeIndex 及最终复编后，PDF 正文可提取并核对中文、定理、文献标题和索引词。
- 这组本机结果证明当前主机的原生 TeX 安装可完成上述任务，不证明 BusyTeX WASM、TeX Live 2026 资源服务器或 Cloudflare 生产环境已通过。Docker 未安装，无法在本机执行 Dockerfile 构建。



## 全工程源码搜索

快速编译器的工程编辑区增加本地全工程字面搜索，覆盖 TeX/LaTeX、类与样式、BibTeX、TikZ、Markdown、CSV 及常见文本配置文件。结果显示工程相对路径、行列及上下文；点击后切换到对应文件并选中匹配文本，普通文本框和 CodeMirror 专业编辑器共用同一定位入口。文件导航树可直接打开源码并标记当前文件，图片等二进制附件只显示为资源项；Ctrl+Shift+F 可聚焦全工程搜索框。搜索优先读取当前未保存编辑缓冲，不上传文件、不调用外部服务；大小写敏感，不把 TeX 反斜线、花括号或正则符号当作表达式。为控制浏览器内存与响应时间，每文件最多扫描 1 MiB、单次累计最多 16 MiB、最多显示 500 处；非 UTF-8 文本及超限文件跳过并报告。工程文件清单同时改为可点击导航列表，显示当前编辑文件；切换时先保存当前缓冲，再打开目标文件，避免多文件项目只能依赖下拉框。源码再次修改后旧结果立即失效。Node 单元测试覆盖 Unicode、CRLF 行列偏移、未保存缓冲、TeX 命令字面匹配、二进制/非法 UTF-8 和资源上限；浏览器 full 验收增加多文件查找、精确定位及无结果检查。真实 Docker 构建和在线浏览器验收仍须由 GitHub Actions 运行，不能把本地逻辑测试视为 WASM 编译通过。

### 中文基础资源 HTTP 预检

XeLaTeX/LuaLaTeX 按需编译在原健康接口和 article.cls 检查之后，并行 HEAD 检查 ctexbook.cls、fontspec.sty、busytex-fontindex.txt 与六个 Fandol OTF；验证实际 HTTP 状态、fileid、MIME 和大小，仍共用原 8 秒预检预算。pdfLaTeX 保持原基础预检。仅请求固定公开资源名，不发送工程源码；预检失败明确报出资源名称，不静默切换引擎或模式。HEAD 只能证明资源端点可达及响应元数据符合要求，不能证明字形、字体族匹配、完整内容或真实编译成功。Elegant 专用字体仍待实际部署及实编验收。

### Elegant 原版资源审计

`--audit-fonts` 与健康接口新增 `elegant` 报告。对 XeLaTeX 实际路由选中的三个类文件计算 Git blob ID，与 `elegant-versions.json` 固定上游版本比较，状态为 missing / different / pinned；不改写或安装类文件。只有固定类文件、对应字体文件头及字体索引记录均通过时，`resourcesReady` 才为 true。该字段仅表示所列资源条件，不保证完整依赖、字体字形、许可证审计或实际编译成功。缺少 Elegant 不阻断普通工程启动；其他版本或自定义模板仍可由用户提供。测试中的合成类及字体不是真实 Elegant 资源。新增 Python unittest 检查版本清单一致性、Git blob 计算、字体门禁和 XeLaTeX 路由选择，待运行完整测试。

### 工作台显示 Elegant 审计结果

健康 HEAD 响应新增可选 `X-RHMath-Elegant-Audit`，仅包含三种固定模板的枚举状态。快速编译器在既有资源预检通过后展示结果；旧服务缺少该头、字段不完整或未知值均显示状态未知，不阻断普通编译。pinned-ready 仅表示上一轮规定的类文件、字体文件头与索引条件通过，不代表实际 PDF 编译成功；不自动切换模板、安装或替换字体。不发送工程文件名、不增加网络请求。新增 Python 健康响应回归与 JavaScript 解析/兼容性断言。

### 多轮日志硬错误与资源预检状态修正
即使中间轮次退出码为 0、最终日志正常，也检查该轮真实日志中的 TeX 硬错误、字体加载异常、缺字及日志截断；不将早期正常的未解析引用、文献待生成等提示单独视作硬错误。PDF 仍可供人工检查，但含硬错误的结果不能复用或作为合格 AUX 基线。日志节选兼容 CR、LF、CRLF，严格计入省略标记长度；跨行字体缺失识别兼容 CR。切换引擎后立即标记先前资源预检已失效，实际编译前复查；任何固定资源预检均不代表实际编译成功。未新增宏包、字体或真实编译验收结论。

### 浏览器验收运行环境固定
2026-12-01 的实际 Actions 运行（主站 46581445166、高级版 46581445243）已通过构建，但 ubuntu-latest 漂移至 Ubuntu 26.04，固定 Playwright 1.56.0 安装 Chromium 失败。本轮将主站、完整高级版、分阶段验收三条工作流固定 ubuntu-24.04，并在构建前检查 /etc/os-release；保留现有浏览器版本和 PDF 内容断言。同步更新远程资源预检提示文字断言，不修改编译器行为。正式部署 46581445167 已通过网站构建与资源校验，但授权步骤明确报告 Missing CLOUDFLARE_API_TOKEN；需要仓库管理员配置正确的 Actions secret（不在源码、日志或聊天中存放令牌），不能跳过授权。新工作流是否通过以实际运行结果为准。

### 真实主站 XeLaTeX 故障分离验收
2026-12-02 实际主站浏览器运行 46779073335 已通过 Chromium 安装、pdfLaTeX 基础 PDF、缓存复用、强制重编译及分页操作；第一次切换 XeLaTeX 返回 exit code 3。旧 Python 断言只报告状态而未记录 TeX 日志，根因未确定。本轮在每个编译失败时输出受限的状态、资源进度、静态建议、TeX 日志及重试记录；新增六组独立浏览器生命周期测试（两个引擎的共享/独立冷启动、共享模式双向切换），逐组检查真实 PDF 字节与文本，汇总失败，不伪造结果；即使专项失败仍执行完整验收。分阶段工作流修正预检目录与事件输入读取、apt 索引刷新；其先前未创建 job 的原因仍未得到确证。Cloudflare 46779073329 仍明确缺少 CLOUDFLARE_API_TOKEN，不绕过授权。

### 独立高级版编译与专业编辑器验收
2026-12-02 实际运行 46779073326 通过镜像构建及 Chromium 安装，进入浏览器后专业编辑器 `.cm-content` 未出现，旧流程因此未执行后续真实编译。加载失败原先只显示通用提示，具体异常未知。本轮 Vite 固定 CodeMirror/Lezer 模块去重解析（用于防止重复模块身份，不视为已证实根因），保留普通编辑器及源码，清除失败宿主残留并显示有界异常原因。高级版 CI 将三引擎 smoke 放在 editor 与 full 前，后两步即使前步失败也继续执行，失败仍保留；真实 PDF 字节、文本、错误拒绝断言不变。主站 XeLaTeX 退出码 3 的独立诊断仍待运行结果，不擅自改变引擎、字体或资源版本。生产授权缺失不绕过。

### 真实三引擎通过与专业编辑器冲突修复
2026-12-02 高级版运行 46780216430 的独立 smoke 已实际生成并验证 pdfLaTeX、XeLaTeX、LuaLaTeX 的 PDF 和错误源码拒绝；editor/full 均报告 `Config merge conflict for field override`。锁定的 TeXlyre 上游 LanguageExtension 使用 `latex({enableAutocomplete:false})` 避免语言包与应用重复设置 override；RHMath 现采用相同公开选项，保留自己的工程补全。新增独立 book 模式复用原 combined 测试，验证两种 Unicode 引擎、中文跨章公式、Biber 及 MakeIndex 内容；允许需人工复核的布局警告，未宣称合格全文编译。主站运行 46781036554 的完整资源挂载仍报 `internal error; cannot read font names`；两个运行环境仍独立，未将高级版成功等同主站成功。Cloudflare 授权尚缺失。


## 原生 TeX Live 2026 全量编译通道（管理员本机实验）
浏览器 WASM 的宏包、字体、程序与内存限制无法保证完全替代原生 TeX Live。本目录新增独立 native_job.py / Dockerfile.native，使用 Island of TeX 的全量镜像（默认 latest，非不可变；构建必须实际核对三引擎 TeX Live 2026 版本、scheme-full 安装标记、latexmk、Biber、BibTeX、MakeIndex、kpsewhich；版本不匹配即失败）。生产应由管理员审计并以 --build-arg TEXLIVE_IMAGE=镜像@sha256:摘要 固定镜像。scheme-full 标记不等同于逐个宏包实测。镜像不放入 Cloudflare Pages。
仅限受信任的本机稿件；不提供 HTTP API、不绑定端口、不挂载 Docker socket、宿主项目或密钥。输入为 ZIP stdin，输出为独立结果 ZIP stdout。编译禁用 shell escape 与用户 latexmkrc，容器禁用网络、非 root、只读根文件系统、临时工作区、资源限制。Docker 不是敌对多租户的绝对隔离边界，LuaTeX 等仍能执行代码；开放上传前需要专门沙箱、认证、配额、清理、审计及独立安全测试。主文件使用 ASCII 安全相对路径，支持 UTF-8 附件名；压缩 ZIP 100 MiB、展开 250 MiB、单文件 64 MiB、4096 项；拒绝遍历、符号链接、重复和陈旧辅助文件。超时 1–600 秒，编译 PDF、最终 log、构建 log、SyncTeX 和结果 JSON 分离，不仅以 PDF 存在判定。未解析引用/缺字等标记 review；不认证数学正确性或版式。外部程序、shell escape、其他格式、系统字体与任意自定义构建尚未开放。
运行（在本目录）：
    docker build -f Dockerfile.native -t rhmath-native-2026 .
    docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 --memory 3g --cpus 2 --tmpfs /work:rw,nosuid,nodev,noexec,size=1g,mode=1777 --tmpfs /tmp:rw,nosuid,nodev,noexec,size=256m,mode=1777 --tmpfs /biber-cache:rw,nosuid,nodev,exec,size=512m,mode=1777 rhmath-native-2026 --engine xelatex --main main.tex --timeout 600 < project.zip > result.zip

新的原生 CI 独立于 WASM/生产凭据，验证三引擎实际 PDF 与中文联合书稿、Biber、MakeIndex 文本；未通过前不宣称 2026 原生验收成功。暂未接入网页，下一步依据实测结果设计受控服务协议。

### 原生 2026 实际启动故障修复
运行 46782339580：8 项 ZIP 策略测试通过、全量镜像构建与 TeX Live 2026 版本审计通过（pdfTeX 1.40.29、XeTeX 0.999998、LuaHBTeX 1.24.0、latexmk 4.90、BibTeX 0.99e、Biber 2.22）；运行时 Biber 启动失败，尚未生成实编证据。参考 Biber 官方 README 的 PAR_GLOBAL_TMPDIR 说明，独立提供仅单任务使用的 512 MiB 可执行 tmpfs，清除继承 PAR_*、先建立私有 HOME/TEXMFVAR，再以同一非 root 环境审计和编译。保留无网络、只读根、项目与普通 tmp noexec；额外可执行缓存是明确的隔离权衡，仅限受信任本机项目。构建期也改为非 root 审计；MakeIndex 不再把无效 -v 当作版本证据，实际执行小型索引并检查 .ind。CI 汇总所有五项独立结果，失败不吞掉；新运行尚未证明修复 Biber。禁止直接用于公开多租户服务。

### WASM 书稿实际失败诊断与专业编辑器继续修复
运行 46782339497：三引擎基础实编通过，专业编辑器已通过初始化、工程补全、数学片段和环境闭合步骤，失败于 CSS 警告装饰断言；中文联合书稿失败，末尾为 xdvipdfmx 无法打开 main.xdv，先前断言只保留最后 8000 字符，不能据此判定首轮 TeX 根因。本轮关闭语言包自带 lint（保留 RHMath 结构提示），增加 lintGutter，改为验证真实 lint 面板消息；对实际返回的各轮 log 提取有界、去重、保留轮次来源的硬错误摘要，显示与下载均包含，CI 同时输出轮次列表和日志首尾，不把摘要当作原始日志，也不改变缓存质量判定。原生全量容器 Biber 私有缓存版已通过构建期非 root 审计，运行时实编仍待结果。生产部署授权未恢复。


### 原生编译结果本地往返（schema 2）
原生实际验收 46783158792 已通过五组 PDF/文本验收（pdfLaTeX、XeLaTeX、LuaLaTeX 基础和 Xe/Lua 中文联合书稿，Biber/MakeIndex）；本轮提升结果协议至 schema 2，在执行 TeX 前按 UTF-8 路径十六进制、文件字节数、逐文件 SHA-256 生成排序清单，前缀 RHMath-native-project-v1 LF，再计算 SHA-256。网页新增独立原生 ZIP 导出和结果导入，重新计算当前完整编译输入的摘要并核对引擎/主文件，拒绝旧工程、损坏 ZIP、额外产物、超限数据和不一致 PDF。使用现有主站工程限额；结果上限约 114 MiB。导入不上传源码、不启动远程任务、不证明结果生产者身份（摘要不是签名），仅用于信任的本机容器。当前子文件草稿先保存；失败导入不替换已有 PDF（保存新草稿本身会失效旧预览）。独立展示 native latexmk 日志、PDF 及失败状态，不把外部 PDF 加入 WASM 缓存；SyncTeX 仍保留于原始结果 ZIP，不接入定位。旧 schema 1 结果需重新编译。真正在线原生任务服务仍需隔离执行、认证、配额与部署验收。


### 本机原生一键编译桥接（仅受信任工程）
在仓库根目录先安装锁定依赖、构建静态工作台及原生镜像：
    pnpm install --frozen-lockfile
    node scripts/build-rh-latex.mjs dist-rh-latex
    docker build -f cloudflare-rh/latex-workbench/Dockerfile.native -t rhmath-native-2026 cloudflare-rh/latex-workbench
    python3 cloudflare-rh/latex-workbench/native_bridge.py --dist dist-rh-latex
然后打开终端显示的 http://127.0.0.1:4174/latex.html，在 ZIP 工程管理的原生区输入本机随机访问令牌，确认并点击本机原生编译 PDF。令牌不持久化、不跨域发送。服务仅绑定 127.0.0.1，校验 Host、Origin、Authorization，拒绝跨域、非 ZIP、超限、非法主文件、未知引擎和并行任务。固定本地镜像 ID、固定 Docker 参数，无宿主挂载、无网络、非 root、只读根及临时文件系统。不开放代理、不允许公共互联网接入，宿主需要 Docker 权限；并非敌对多租户安全沙箱。静态资源限定为已构建的 LaTeX 工作台及资源目录。
本地页面收到结果后核对 schema 2、工程摘要及主文件/引擎，再预览及下载完整结果 ZIP；错误记录可导入，独立于 WASM 缓存。当前同步请求只提供开始与完成状态，不提供真实逐行实时日志。停止等待仅中止浏览器请求，后台容器可能继续至超时，单任务门禁仍保留。健康接口仅表明本机桥接协议可访问，不证明原生镜像版本或实际编译成功。公网 Pages 不探测本机端口，仍使用原有导出/导入功能。新增 HTTP 策略单元测试与浏览器客户端逻辑测试，实际 Docker/浏览器端到端尚待验收。

### 本机原生任务取消协议
浏览器发送随机 32 位十六进制任务 ID；同源授权 POST /rhmath-native/cancel 仅能请求当前匹配任务。202 只表示请求受理，原编译请求收到 410 才显示确认取消。容器改为先 create 再 start -a -i；取消/超时后结束 Docker 客户端，再 rm -f 对应容器，清理异常返回 503 并拒绝后续编译，需管理员核查后重启。继续维持回环、无宿主挂载、网络隔离及单任务。浏览器网络中断或超时不等同取消成功；未完成公网任务服务或逐行日志。新版客户端要求健康接口 cancel:true，旧桥接需更新。新增匹配任务取消策略测试；真实容器取消仍需验收。

补充真实容器取消验收：CI 使用独立的合成无限循环 TeX 样例，在 Docker 确认一个新容器正在运行后点击网页取消，要求收到 410 对应的确认提示、该容器实际消失，并验证下一次编译仍能得到正确 PDF。该测试不执行用户稿件；尚待实际 CI 结果。修复清理失败标志必须在取得单任务锁后检查的竞态。

### 原生实时构建输出（本机）
worker 保留原始 build.log，通过独立读取句柄将实际 latexmk 输出同步到 stderr（最多 2 MiB），stdout 仍只返回结果 ZIP；桥接独立读取 stderr，当前任务只保留最近 32 KiB。授权同源 POST /rhmath-native/status 以随机任务 ID 匹配，返回真实阶段、累计接收字节和有界尾部；网页每 1.5 秒轮询，不跨域，不持久化，任务结束停止轮询。不推测进度百分比，输出受底层缓冲限制，完整日志以结果 ZIP 为准。健康接口新增 liveLog:true，须升级本机镜像和桥接。新增策略、尾部限制与浏览器真实 typeout 标记验收；CI 尚待运行。仍仅受信任本机项目，不开放公网。

2026-12-02 前两次真实网页原生测试 46785846281 / 46786019241 的原生五组编译和主站构建均通过，浏览器已显示原生 PDF 导入成功，但首个 download 事件被当作 ZIP 打开时 BadZipFile。为隔离预览自动下载和归档下载，改为明确的结果 ZIP 下载链接，只在当前工程验证后显示，稿件变更/结果清理时回收 URL；验收使用内置 canvas 及指定文件名的下载事件，后续取消测试另行验证实时输出。不把前次失败视作端到端通过。

### 原生 2026 兼容矩阵（原版 Elegant 与千页压力样例）
新增独立 rhmath-native-compatibility.yml，不受 WASM 或网页端到端失败阻断。按 elegant-versions.json 从固定上游提交读取原始 cls，并逐一核对 Git blob SHA-1；不执行上游脚本、不改写类、不替换原版字体。三类分别使用 XeLaTeX 编译原创中文定理、公式引用、TikZ 与 Biber 文献样例；另三引擎分别验收 PGFPlots/TikZ 和经典 BibTeX；100 个子章节、每章十页的合成 ctexbook 压力项目要求恰好 1000 页，检查首页、中间、末页文本标记。全部在原有 3 GiB、2 CPU、无网络的隔离容器执行，失败逐组报告；此为合成压力样例，不等同于真实千页竞赛书出版级质检。七组尚待实际 CI，未通过前不宣称原版兼容；Asymptote、Xindy、MetaPost、用户自定义构建和公网服务仍未开放。

### 原生 SyncTeX 定位接入
schema 2 结果中的 main.synctex.gz 仍原样保留在结果 ZIP；网页安全解压（24 MiB 上限），使用原有保守 SyncTeX v1 点解析器，仅当原始 TeX 编辑正文与实际编译主文件完全一致、工程摘要匹配、文件根目录唯一且坐标格式受支持时启用近似双向定位。Markdown 转换、生成前导、无法解析的 XDV/偏移坐标、损坏或超限数据不猜测定位，PDF 仍可使用；解压成功的原始文本可单独下载，gzip 留在 ZIP。现阶段不是完整 libsynctex 精确实现。新增 Node gzip 解压与回退测试、真实浏览器 pdfLaTeX SyncTeX 下载验收，实际运行待确认。

### 实时日志与取消验收补强
2026-12-02 原生网页验收 46786985984 已实测通过 pdfLaTeX、XeLaTeX、LuaLaTeX 和 ZIP 下载。实时日志中已收到真实 latexmk/pdfTeX 启动信息，但专用标记未在超时前出现；为覆盖底层标准输出缓冲，将合成测试标记数量从 200 增至 1024，不改动真实用户稿件。即使标记断言失败仍独立执行真实容器取消、容器清理与再次编译，最后保留原断言失败，避免把失败误报为通过。取消完成后若浏览器已断开连接则不再产生无意义的 BrokenPipe traceback。尚待新一轮 CI 确认。

### 原生编译重复输入复用及独立引擎选择
原生区提供独立 auto/pdfLaTeX/XeLaTeX/LuaLaTeX 选择，不改变原始正文或 WASM 选择；导出、导入与本机任务共享同一选项，显式覆盖仅应用于原生预检。新增可选当前页面单条成功结果缓存（默认关闭，归档最大 24 MiB），完整工程 SHA-256、主文件、引擎、回环地址及随机会话令牌摘要必须一致；只接受当前本机服务实际返回且验证通过、compiled、最终日志无警告的结果。外部导入结果不进入缓存，真实新尝试先清除旧记录，强制编译绕过缓存，令牌/引擎变更、关闭复用或手动清除时释放；不持久化、不复用跨稿件 AUX。此为精确输入复用，不是修改章节后的真正增量编译。浏览器验收新增请求计数，复用必须没有新编译请求，强制必须发起新任务；新增专项 Node 逻辑测试，待 CI 实跑。


### 原生受控绘图预处理（实验）
受信任本机工程根目录可显式添加 rhmath-native-build.json，例如：
    {"schema":1,"graphics":[{"tool":"metapost","source":"curve.mp"},{"tool":"asymptote","source":"diagram.asy"}]}
预处理在 latexmk 前执行，同一隔离容器、同一 600 秒编译总预算，仍禁用 TeX shell escape；不允许自定义命令/参数，不接收路径穿越或既有生成图覆盖。最多 12 个步骤，根目录 ASCII 文件名；MetaPost 使用 --restricted，源稿需设置 outputtemplate := "%j-%c.mps"; 并生成 stem-1.mps；Asymptote 使用 -safe -noV -f pdf，生成 stem.pdf。LaTeX 源码通过 graphicx 引用明确输出名。图形文件在本次容器内生成，原工程不被修改；manifest 和源码均纳入工程摘要，步骤输出写入真实构建日志与结果清单 graphicsPrebuild。若工具未安装、返回错误或没有生成对应格式则失败，不将旧图误作结果。图形能力需新镜像/新版 worker，不能在 WASM 或公网直接调用；不是完整的内联 asymptote/自动 mpost 依赖发现，也不开放任意脚本。新增两个真实绘图预编译样例与 manifest 策略测试，原生兼容矩阵由 7 增至 9 组，实际测试待确认。修复此前分阶段工作流 run 标量 YAML 语法错误；仍需 Actions 实际验证。

### 工程私有 TEXMF 与字体依赖
原生编译接受根目录 texmf/ 私有 TDS 子树，编译前按允许目录与扩展名检查，成功时仅为当前隔离任务设置 TEXMFHOME；不修改 TeX Live 全局目录，不运行 tlmgr 或生成全局字体缓存。支持 tex/ 中的宏包/类/定义/TeX 及 Lua 源、bibtex/bib 与 bst、fonts/opentype、truetype、type1、tfm、vf、enc、map；拒绝 web2c、scripts、ls-R、任意可执行文件等非允许结构。自定义字体优先用 fontspec 的明确 Path 和文件名，不承诺系统字体注册或自动安装缺失字体。输入仍全量哈希，结果记录 privateTexmfFiles。新增 XeLaTeX/LuaLaTeX 使用独立 .sty、BibTeX 数据与从审计镜像取出的 OTF 文件联合实编验收，未分发字体或新增外部下载。此前九组（含 MetaPost、Asymptote）运行 46789467628 全部通过，本轮扩大为十一组，新增两组尚待 CI。修复 staged 启动 curl 在连接重置时不重试的问题。


### 原生 Xindy 索引（实验）
在工程根目录 rhmath-native-build.json 可使用 {"schema":1,"index":"xindy-english"} 或 "xindy-german-duden"，亦可与 graphics 数组共同配置。不配置时保留 MakeIndex。只允许固定语言/UTF-8 命令，由 latexmk 的固定 -e 配置参与多轮编译；不读用户 latexmkrc、不启用 shell escape、不执行自定义命令。Xindy 模式需要根目录主文件，拒绝已有 idx/ind/ilg，以防旧索引冒充新结果。仅在实际构建日志显示 texindy 执行且主 .ind 包含索引条目时标记 xindyVerified，未核验则结果进入 review。当前先支持标准 makeidx 单主索引，不承诺中文排序、任意语言、自定义 xdy、多索引或术语表工具。新增 XeLaTeX 英语/LuaLaTeX 德语排序验收与严格参数策略测试，兼容矩阵从 11 扩为 13 组；新测试尚待实跑。参考 texindy 手册和 latexmk 的 %D/%S 命令替换约定。

### 原生构建配置可视化
主站原生区新增工程私有宏包、文献、字体、绘图源及不支持的 TEXMF 文件分类清单；可读取现有 rhmath-native-build.json，选择固定索引模式、按行填写根目录绘图源并保存为真正的工程文件。客户端校验工具/源文件、数量、旧图及 Xindy 旧索引冲突；保存既有清单前须确认，遵循主站文件容量限制、工程历史和摘要，不启动编译、不自动覆盖未识别配置。此清单为路径分类而非宏包安装器，不证明文件可用性；服务端仍为最终权限与格式校验。新增逻辑测试及真实浏览器保存配置验收，待 CI。此前私有 TEXMF 两组实编及完整 11 组矩阵 46790279797 均通过。

### 原生辅助文件检查归档
成功或待复核 PDF 的结果 ZIP 新增可选 auxiliary.zip，仅收录本次生成且原输入不存在的 .aux/.toc/.lof/.lot/.out/.bbl/.bcf/.idx/.ind/.ilg/.blg/.fls/.fdb_latexmk/.run.xml，最多 256 个、每文件 2 MiB、合计 8 MiB；拒绝符号链接、不安全路径、超限内容，记录省略数。网页核对清单数量、大小、路径和 CRC 后展示摘要，仍兼容旧 schema 2 结果，整个结果上限调整为 124 MiB。归档仅供检查，可能含临时路径和文献数据，不应公开分享；不自动解包至源码工程、不作为编译输入，也不承诺增量复用。新增辅助归档单元测试及兼容矩阵真实内容核对，待 CI。

高级编辑器诊断补强：此前诊断面板验收 46790280495 未找到面板，补充 CodeMirror lintKeymap，并在测试中等待 debounce 后的实际警告标记，再触发面板快捷键；不能据代码修改认定已修复，须等待浏览器测试。


### Glossaries 术语表与缩写表（实验）
构建清单新增可选布尔字段 glossaries，默认关闭；网页构建配置中可勾选。启用时先执行 latexmk，收集标准 .glo/.acn 输入摘要，固定调用 makeglossaries 主文件基名，再用 latexmk -g 实编；最多三轮、共享原有总时间预算，校验 .gls/.acr 实际内容并要求输入摘要稳定。未核验或未收敛进入 review，工具失败则失败。拒绝旧术语表和生成样式，不开放自定义脚本/参数或 shell escape。辅助归档增加术语表产物；仍仅用于受信任本机工程，不承诺 glossaries-extra 的 bib2gls、多自定义术语类型、中文排序。新增 Xe/Lua 实编测试核对术语定义、缩写及真实产物，矩阵从 13 扩为 15 组，尚待 CI；既有 13 组在 46790794619 全部通过。此不是跨编辑增量编译。


## 传统 LaTeX / DVI / PostScript 编译链

原生引擎新增 `latex-dvips`（`latexmk -pdfps`），用于 PSTricks、EPS 等传统工程；不改变默认引擎选择。编译配置禁止用户 rc 与 shell escape，Ghostscript 显式 SAFER，仍必须在无网络、非 root、只读根的隔离容器内执行。要求新生成 DVI、PS 头及真实 dvips/ps2pdf 调用日志；结果清单 `classicPipelineVerified` 必须通过。原始 SyncTeX 保留在结果 ZIP，不启用未核验的 DVI 到 PDF 坐标定位。新增 PSTricks 和 EPS 独有文字的 1 页兼容性验收。DVI/PS 为中间产物，暂不单独导出。当前实编证据为本机 TeX Live 2025/dev；2026 容器、浏览器及生产上线尚待验证。


## SVG 与 EPS 矢量图预转换

原生构建清单 graphics 新增 `svg-pdf`（Inkscape）和 `eps-pdf`（Ghostscript SAFER + EPSCrop）。网页配置按根目录 ASCII 文件扩展名确定固定工具，每行一个源文件；生成同名 PDF 后，正文可通过 `\\includegraphics{diagram.pdf}` 引用。拒绝任意参数、路径穿越、同名源冲突、主文件名冲突和已有同名 PDF，不修改原始图形。新转换输出需有 PDF 文件头与 EOF 标记；仍在非 root、无网络、只读根的独立容器内执行。不是自动解析 `\\includesvg` 或任意 shell escape。Docker 增加 Inkscape 依赖及启动版本审计。兼容性矩阵分别核对 SVG/EPS 图中文字与正文，不把存在 PDF 文件当作通过。当前真实本机验证为 Inkscape 1.4、Ghostscript 10.05.1、TeX Live 2025/dev，TeX Live 2026 镜像和公网部署待验收。


## Minted 3 受限代码高亮（实验）

原生构建清单新增布尔 `minted`，默认 false；网页可显式开启。仅根目录主文件的 pdfLaTeX / XeLaTeX 支持该模式，固定 `-shell-restricted`，通过环境与 kpsewhich 确认唯一允许的外部工具为 latexminted。拒绝导入 `_minted*`、`.minted` 缓存及 `.latexminted_config`；不允许任意命令、项目 latexmk rc 或自定义 lexer 配置。默认无 shell escape。必须在已有非 root、无网络、只读根的独立容器执行；不据此宣称适合不可信公网多租户。结果增加 mintedEnabled/mintedVerified；默认 `_minted` 中新生成的高亮文件与真实调用日志共同作为证据，未取得证据时标记 review。自定义缓存目录暂不验收。兼容性新增内嵌和外部 Python 源码高亮、PDF 文字核验与拒绝其他外部命令测试。本机 TeX Live 2025/dev、Minted 3.6.0、latexminted 0.5.0 实际验证 pdfLaTeX 26724 字节、XeLaTeX 6748 字节 PDF，均提取三个标记并生成两个高亮缓存；kpsewhich 和 echo 均被受限模式拒绝。LuaLaTeX 在本机 openin_any=p 下连普通文档亦因 luaotfload 读取 ScriptExtensions.txt 失败，保持原安全限制；该 Minted 模式未开放 LuaLaTeX。完整 2026 容器及浏览器尚未运行。


## LuaLaTeX 字体冷启动与 Minted 三引擎兼容

本机 TeX Live 2025/dev 复现：`openin_any=p` 时 luaotfload multiscript 通过绝对路径读取已安装的 ScriptExtensions.txt 失败。仅原生 LuaLaTeX 改用 `openin_any=r`，其他引擎维持 p，全部保留 `openout_any=p`；启动前通过对应 progname 的 kpsewhich 核对两个值。r 允许读取容器内可见绝对路径，不是保密沙箱；只能用于无宿主机挂载、无秘密、无网络的独立容器，不可据此开放公网不可信多租户。结果记录 fileReadPolicy/fileWritePolicy，旧结果缺省兼容但不作为新策略证据。LuaLaTeX Minted 开启仅允许 latexminted 的受限 shell，仍拒绝缓存和自定义 lexer 配置；新增真实三引擎验收及 Lua 冷字体缓存中文夹数学公式测试。2025/dev 本机新 HOME/TEXMFVAR 下实测：中文 Fandol 文档 39893 字节，pdftotext 提取中文及公式(1)，pdffonts 核验 FandolSong-Regular 嵌入；Minted Lua 7264 字节，PDF 提取内嵌及外部 Python 标记，生成两个新高亮缓存，kpsewhich/echo 均被 Lua 受限模式拒绝。2026 镜像、浏览器和生产部署仍待实测。


## 原生 TeX 实际依赖记录

所有原生引擎显式开启 recorder。结果 ZIP 新增 dependencies.json：从最后一轮 `.fls` 的 INPUT 行去重、区分上传工程、工程内生成文件及 TeX Live texmf-dist 相对路径；其他绝对路径仅计数，不读取记录指向的文件。最多 1024 项、源记录 2 MiB、报告 1 MiB；无记录/解码失败标为 unavailable；日志中符合固定 File ... not found 格式的安全文件名最多 64 项。浏览器校验报告、计数、路径和重复项并支持直接下载，旧结果仍可导入。不是包名/版本锁定清单，不能覆盖 Biber、外部工具、早期编译轮次或真实系统访问的全部记录；原生原始日志仍可能含绝对路径。本机实际 TeX Live 2025/dev pdfLaTeX 多文件样例的 recorder 解析出 17 项、4 个外部路径计数、0 项省略，核对 article.cls、amsmath.sty、主文件、章节文件及 main.aux；另验证路径脱敏、去重、非法编码和上限。2026 完整容器与浏览器仍待验收。


## 安装宏包修订号与环境指纹

原生任务在解包前从官方安装版 TEXMFROOT/tlpkg/texlive.tlpdb 只读快照（64 MiB 上限），将最后一轮 recorder 中的 texmf-dist 文件与安装数据库 runfiles 精确关联。dependencies.json 的 packageInventory 记录 TeX Live 宏包名、revision、关联的依赖条目索引、无法归属/多重归属数量及原始安装数据库 SHA-256。不是 CTAN 版本号，也不是可恢复的锁文件；不安装或更新宏包、不联网查询、不哈希所有宏包文件。无可信安装数据库或不含 scheme-full 时明确 unavailable，保留文件级依赖。旧协议兼容。浏览器核验索引、归属数量、修订号和摘要一致性。真实 2026 兼容矩阵要求安装数据库存在并核对已加载宏包；本机 Debian 2025/dev 无官方 TLPDB，故仅能验证模拟数据库及前端逻辑，不能声称已完成正式 2026 实编。


## 安装环境锁定与浏览器验收修正

工程构建清单可选 `tlpdbSha256`（64 位小写 SHA-256）；网页可从上次依赖记录复制摘要并保存，原生 worker 在执行任何工程构建步骤前拒绝缺失/不匹配/无效安装数据库，导入端也核对依赖清单中的指纹。仅锁定安装数据库字节，不锁定每个宏包文件、字体或外部工具，不负责自动安装与恢复。新增实际 Docker 相符/不符验收、纯 Python 和 JS 断言。独立编辑器增加显式静态诊断按钮，强制刷新 lint 后打开面板，避免浏览器快捷键冲突；验收仍要求实际警告内容出现。主站 WASM XeLaTeX 字体内部错误及独立 WASM ctexbook 缺失仍未修复；Cloudflare 发布日志明确缺少 CLOUDFLARE_API_TOKEN，未绕过部署权限。


## WASM 中文覆盖与 PDF.js 资源门禁

2026-12-02 提交 a51cca23 原生兼容矩阵 24 条 PASS（含环境锁、三引擎 Minted、千页逐页），原生浏览器 30 项 Python 测试及真实三引擎均通过。独立 WASM 编辑器验收通过，全文验收新失败点为 PDF canvas 不出现；中文联合样例 ctexbook.cls 缺失。固定上游 BusyTeX 构建 d45c17bf9e9cff60b1092024730561b51777d453 的 Makefile recommended/extra profile 中 collection-langchinese 均被注释，Extra 并非全量。新增中文缺失专用建议，未补齐中文资源。独立 nginx 显式配置 mjs MIME，构建后生成实际 PDF.js worker 文件清单，HTTP 验收 HEAD 检查类型、长度及准确 URL；canvas 失败时保留诊断并展示原始 PDF iframe，全文验收仍要求真实 canvas。MIME 是待实测的潜在原因，非已确定根因。主站 WASM 字体内部错误仍待解决，公网服务未部署，Cloudflare token 缺失。


## 私有 HTTPS 原生异步任务网关（实验，未部署）

新增 native_service.py 独立于本机桥接；只绑定 127.0.0.1，面向单个受信任管理员，绝非公开多租户执行服务。需在独立受控主机上使用固定已验收 Docker 镜像、无秘密/宿主挂载的编译容器、外部身份验证及 HTTPS 反代。令牌文件由管理员生成并设 0600；例如 `umask 077; python3 -c 'import secrets; print(secrets.token_urlsafe(48))' > private-token`，再执行 `python3 native_service.py --origin https://latex.example.org --token-file private-token`。不得将令牌提交 GitHub。反代只转发同源 `/rhmath-private-native/`，保留 Host、Origin 和 Authorization，禁止跨域、记录请求正文/令牌、缓存及任意路径代理，限制请求体 22 MiB、请求速率、连接数量；配置管理员访问限制。网页静态工作台同一 HTTPS origin 部署后探测 health，只有成功才显示私有入口；每次上传前明确确认，不自动降级或跨域上传。

协议：submit 返回 202，status 轮询实际 JobState，result 下载 ZIP，cancel 请求取消，release 清除已完成任务；单任务、8 连接、完成后 600 秒内存结果过期，不保存用户项目。浏览器复核工程 SHA-256、引擎、环境锁；取消需服务端终态确认。任务提交响应丢失或浏览器断开可能导致任务继续，非持久队列，进程崩溃需管理员检查容器；当前不适合不可信多租户、没有公网自动部署、没有跨页任务恢复。Cloudflare 静态 Pages 本身无法运行 Docker。新增 HTTP 模拟 worker 回归与原生 CI 门禁，尚未进行真实 HTTPS/公网端到端验收。

正常私有网关停止时拒绝新任务、取消当前任务并等待非守护工作线程清理，原生 Docker stdout 文件增长超过 MAX_OUTPUT 时主动停止；这不等同于硬性文件系统配额，异常 SIGKILL 或宿主故障仍需管理员核查。新增正常停机模拟测试。


## 私有 HTTPS 真实链路验收与部署样例

新增 `test-private-native-browser.py`，使用 CI 真实 nginx、独立临时证书、回环 TLS 代理、真实 Chrome 和 Docker TeX Live 2026；拒绝错误令牌、核验中文数学 PDF、依赖清单和释放状态，实际启动容器后通过浏览器取消并检查容器清理。仅测试浏览器允许临时证书，不允许外部网络请求。新增 `private-nginx.conf.example`，生产示例要求专用管理员客户端证书（mTLS）以及原有 Bearer 令牌，必须部署到独立受控主机并替换域名、路径、证书；不开放匿名编译，不在 GitHub 保存密钥。SIGTERM 正常停机触发取消及清理，上传响应丢失时前端明确提示任务可能仍运行。示例配置不是已部署服务；当前没有验证生产客户端证书或生产反向代理，需管理员自行核验 mTLS 与 HTTPS。CI 新增真实链路门禁，不能以模拟 HTTP 测试代替。


### 双向 TLS 验收门禁

私有原生浏览器验收现在使用独立临时管理员 CA，签发具备 clientAuth 扩展的客户端证书，并在回环 nginx 强制 `ssl_verify_client on`。无客户端证书、非可信客户端证书必须得到 HTTP 400，且不得创建 Docker 编译任务；通过可信证书后，浏览器仍须提交正确 Bearer 令牌。可信证书的浏览器随后进入既有真实中文数学 PDF、依赖清单、取消和容器清理测试。CI 证书仅用于临时测试，不得用于生产；本次新增测试并不代表生产 mTLS 已部署或端到端已通过。


### 出版级编译新鲜度与最终日志门禁

网页工程预检与原生 ZIP 解包统一拒绝陈旧目录、图表目录、书签、索引、文献工具日志、术语表/缩写表中间产物（含子目录和大写扩展名），主文件同名 PDF 不区分大小写拒绝。保留合法提交用 .bbl、手写 .ist/.xdy、其他 PDF 图形；预生成 .bbl 的内容新鲜度仍无法保证。最终 TeX 日志新增单条未定义引用、BibTeX/LaTeX 重跑提示、书签收敛及空文献表门禁，匹配则 PDF 标记 review 而非 compiled；早期轮次正常的重跑提示不参与最终判断。一般 overfull/underfull 仍仅保留日志供人工版式复核。新增 Python/Node 回归断言，真实 TeX Live 2026 CI 和生产部署待验收。本策略不是数学正确性或印刷质量证明；用上述保留扩展名存放普通数据的工程需调整文件名。


### 原生缺失依赖诊断扩展

结果 dependencies.json 的 missing 数组允许安全 UTF-8 相对路径（含子目录），保持 schema 1 与原有 64 项上限。识别 LaTeX 缺文件、TeX I can't find file、BibTeX 缺数据库/样式、Biber Cannot find 等明确诊断；不解析首轮正常 No file main.aux，不读取日志提及的路径，不提供自动安装。拒绝绝对路径、盘符、路径穿越、非法字符和无法解码的名称。成功或待复核时只检查最后一轮 TeX 日志，失败或超时时追加实际 build.log，因此失败记录可能包含较早轮次的缺失提示，不能视为完整依赖图。旧浏览器不接受含子目录的 missing，需要同步更新工作台与原生镜像。新增 Python/Node 断言和三组真实缺类/缺章节/缺图片容器验收，尚待 CI；Biber/BibTeX 新增诊断模式目前为合成日志测试，不宣称实际缺文献失败链路已通过。宏包安装、字体诊断、源码路径自动修复及生产部署仍未完成。


### 已安装宏包候选查询

原生依赖报告在安装数据库可核验且存在不含目录的缺失名称时，新增可选 packageInventory.missingCandidates（旧 schema 兼容）。仅从编译前可信本地 TLPDB 的 texmf-dist runfiles 按文件名大小写精确匹配，返回宏包名称及 TeX Live 修订号；每文件最多八个排序候选，超限标记 truncated，不猜测归属。无同名项明确显示未登记；子目录缺失资源不作宏包推断；数据库不可用不返回候选。网页校验报告与缺失列表的一致性并展示，JSON 可下载。此为安装数据库登记证据，不等于文件实际存在、引擎搜索可达或远程 CTAN 包不存在；不联网、不运行 tlmgr install、不修改镜像。新增 Python/Node 规则测试及真实 2026 容器查询 article.cls/amsmath.sty 的验收，待 CI。生产宏包管理还需管理员受控构建、固定镜像、测试和版本切换/回滚机制。


### 管理员原生环境锁：镜像升级与回退基础

新增 native_environment.py，以已存在的本地 Docker 镜像为唯一输入，解析不可变 image ID，再用与原生编译相同的非 root、无网络、只读根文件系统、临时目录及资源限额执行 --environment-report。报告包含 TeX Live 2026 三引擎及辅助工具启动审计、scheme-full、安装数据库 SHA-256 与本地 image ID，不接收工程输入。管理员应独立留存经审核的锁文件，生产服务启动可显式要求 --environment-lock；镜像 ID、数据库指纹、工具版本不一致即拒绝启动监听。不配置锁时保持原有启动行为。

从仓库根目录执行（文件路径按实际私有部署修改）：

```sh
python3 cloudflare-rh/latex-workbench/native_environment.py --image rhmath-native-2026 > reviewed-environment.json
python3 cloudflare-rh/latex-workbench/native_environment.py --image rhmath-native-2026 --verify reviewed-environment.json
```

审核后为 native_bridge.py 或 native_service.py 的既有启动命令追加 --environment-lock reviewed-environment.json，并建议 --image 使用锁内不可变 imageId。升级时另构建候选镜像、运行兼容矩阵、导出新锁，审核后由管理员切换并重启；回退须保留旧本地镜像及其对应锁，重新指定旧 ID 和锁。锁不是签名，不证明所有字体或宏包文件内容完整，不保证 PDF 字节可复现。CLI 不自动下载镜像、安装宏包、切换标签或启动服务；不提供公开管理接口。新增模拟规则测试和真实镜像导出/核验/篡改拒绝 CI 步骤，尚待实际 CI。生产未部署。


### 原生字体质量诊断

依赖 JSON 新增可选 fontDiagnostics：最后一轮 TeX 日志（缺失时回退构建日志）的缺字、字体错误标记及字体替代警告计数，去重记录最多 64 个 Unicode 码位和 32 个明确缺失字体名称。不输出任意路径或日志片段到结构化字段；名称允许普通字母、数字、空格和有限标点。计数是诊断匹配次数，不是独立问题数；同一字体错误可能出现多个标记。存在任何上述告警的成功 PDF 保留但标记 review，网页拒绝矛盾的 compiled 状态；编译失败仍不提供 PDF。旧报告兼容。正常 NFSS 字形替代亦可能触发待复核，需根据稿件字体要求检查，不擅自替换字体。新增 Python/Node 规则测试、真实 XeLaTeX 缺字及缺字体两组验收，待 CI。日志诊断不等于系统字体完整盘点、字体字形覆盖审计或自动安装；生产尚未部署。


### 管理员字体目录与实际搜索探针

新增独立的原生字体审计，不读取用户稿件、不修改字体、不安装宏包：

```sh
python3 cloudflare-rh/latex-workbench/native_environment.py --image rhmath-native-2026 --fonts > rhmath-fonts.json
```

报告绑定当前本地镜像 ID，分别列出 TeX Live 发行树 OpenType、TrueType、Type 1 文件（最多 32768 项；包含有效文件链接，不递归链接目录）、Fontconfig 可见字体面（最多 8192 项；字体族、样式、文件基名和面索引）及 16 项固定 XeLaTeX kpsewhich 搜索探针。探针区分发行树、其他字体树、未找到和查询失败；覆盖 Fandol 六个常用字体、Latin Modern Math、TeX Gyre Termes Math 及 Elegant 常用 Heros/Termes 八个字形。不会把发行树中未找到的字体直接认定为系统缺失。目录记录并非字体字形覆盖或实际排版证明；Fontconfig 相同基名、字体族、样式和面索引可能合并；报告不返回绝对路径。目录与探针在原生隔离容器执行，管理员离线导出，尚未提供网页字体管理中心或用户上传字体安装。

本地仅有 TeX Live 2025/dev/Debian，抽取目录扫描逻辑的合成测试通过；本机实际扫描得到发行树字体文件 8950 项、Fontconfig 去重记录 2589 项、过滤 6 行。Latin Modern Math 不在主发行树内，但真实 kpsewhich 可从其他字体树找到；六个 Fandol 字体均可找到，9 个 TeX Gyre 探针未找到。2026 镜像新增真实目录及 Fandol/Latin Modern Math 搜索验收，尚未确认 CI 通过。本地结果不能替代 2026 实编。


### 在线工作台离线字体目录查询

原生 TeX Live 2026 本地往返区新增字体目录面板，可导入管理员 CLI --fonts 输出的 JSON（32 MiB 上限），验证 2026 版本、镜像 ID、发行树路径、字体面、去重、固定探针及容量；兼容无探针的早期目录。提供字体名称、样式、文件名搜索、三类范围筛选与每页 100 条结果，查询及清除仅在当前页面内存执行，不进入工程 ZIP、自动保存或编译输入；失败导入保留原目录。所有报告文本以 textContent 展示。此目录不验证签名、当前服务镜像、真实字体覆盖或字体可用性，不提供字体预览、安装或自动插入源码。新增 Node 规则测试和使用同一 CI 实际镜像报告的浏览器导入、搜索、无结果、清除及无编译请求验收，尚待 CI 运行确认。生产尚未更新。


### 独立原生字体样张与字形覆盖

工作台新增独立 XeLaTeX 样张，固定 Fandol 宋体/黑体、Latin Modern Math、TeX Gyre Termes Math 四种配置。附加字符仅接受 U+XXXX 码位，去重后最多 64 个 Unicode 标量；不插入任意 TeX 或字体路径。使用实际选定字体面的 `\iffontchar`检查并记录 RHMathFontCoverage 日志标记，存在时打印该字符，缺失时显示 MISSING 而不是自动字体回退。数学配置另用 unicode-math 排版积分和求和样例。独立 ZIP 导出与结果导入不修改当前工程，按 main.tex 原始内容摘要及引擎绑定，拒绝重复、未知码位；未取得标记显示未验证，PDF 可独立下载。报告不证明来源签名、字形塑形、全部字体变体或出版质量。当前需管理员使用受信任原生容器往返，不是自动在线样张服务。
本机 TeX Live 2025/dev/Debian XeLaTeX 按生成模板手工复现两份源码，真实编译均退出 0，各一页：FandolSong-Regular.otf 7 个中文字形存在，U+10FFFF 缺失，PDF 16421 字节；latinmodern-math.otf 8 个数学码位存在，积分和求和可提取，PDF 16562 字节。此为本机模板复现，不是浏览器端到端验证或 2026 验收。新增 Node 回归及真实浏览器导出 ZIP → 2026 原生 XeLaTeX → 导入覆盖结果验收，尚待 CI；生产未部署。


### 原生编译阶段耗时基准

schema 2 原生 result.json 新增可选 timing（schema 1）。使用 monotonic_ns 相对计时，elapsedMs 精确等于 prepareMs + buildMs + reviewMs，分别覆盖工程解包及环境准备、实际构建、结果和依赖核验；不含容器启动、工具启动审计、输入传输、最终 ZIP 压缩、下载。commands 固定 graphics/latexmk/glossary 三组，记录调用尝试次数及等待耗时（含进程启动、轮询和输出镜像；不是 CPU 时间），即使失败或超时也计入已尝试命令。工具时间之和不得超过构建阶段。旧结果无 timing 时保持兼容；网页原生结果区显示，完整数据保留在结果 ZIP 中的 result.json。复用结果显示原始构建耗时，不当作当前缓存命中时间。新增 Node 回归和真实兼容矩阵逐工程输出 TIMING（含千页书稿、绘图和术语表），尚待 CI；目前没有可信 2026 性能测量，未承诺加速比例，未启用跨工程辅助文件复用或增量编译，生产尚未更新。


### 原生相同输入缓存身份 v2

本机桥接新增受 Origin 与 Bearer 令牌保护的 POST /rhmath-native/cache-identity，返回每次服务实例随机 ID 和不可变镜像 ID；清理失败时拒绝身份查询。浏览器每次尝试复用前查询当前身份，缓存摘要绑定 origin、令牌、实例、镜像，并仍核对完整工程摘要、主文件及引擎。编译请求携带所查实例，服务端拒绝实例不匹配。旧桥接或查询失败时继续允许正常编译但禁止缓存复用。不持久化令牌、身份或结果；仍为单条、24 MiB、无警告成功结果的页面内存缓存，不是跨编辑增量编译。缓存命中展示查询及恢复调用耗时，原始编译阶段耗时保持不变。新增 Python/Node 测试及真实浏览器实例轮换后必须重新编译验收，尚待 CI 确认。私有远程服务未启用结果缓存；生产尚未更新。


### 本机原生编译文件级差异基准

nativeFileSnapshot 在现有工程 SHA-256 算法中一次性保留各文件字节数和 SHA-256，不改变既有项目摘要。启用本机相同输入复用后，仅在内存保存最近一次 compiled 且有 PDF 的本机编译快照及依赖报告；比较绑定认证实例、镜像、主文件及引擎。下一次编译前显示新增、修改、删除数量和最多 100 条文件差异，标明上次最终 TeX recorder 是否观察到该项目路径；外部输入或省略项存在时报告不完整，无记录则标记无证据。新增文件与上次未观察文件均不能判定为无依赖；BibTeX/Biber、绘图及索引等可能使用未记录输入。任何工程摘要变化仍完整编译，不传回旧辅助文件，不宣称增量编译。切换令牌、引擎、关闭复用或清除缓存时清除基准；不持久化，不上传差异记录。Node 22 本机独立复现已提交快照/比较函数通过 10 项断言（旧摘要一致性、顺序、增删改、无证据和显示上限）；不是整仓测试。新增仓库 Node 回归与真实浏览器修改主文件后重新原生编译的验收，尚待 CI；生产未更新。


### 本机原生独立章节试编

本机工作台增加直接原生章节试编。对经原生工程检查的 UTF-8 主文件，只接受独立一行、字面且唯一的 `\include{章节路径}`，目标文件必须存在；主文件已有 includeonly 或 begin{document} 不独立时拒绝自动转换。在独立副本的 begin{document} 前插入 `\includeonly{目标}`，保留全部附件及构建清单，重新计算完整工程摘要，使用现有本机认证、实时日志及取消机制。返回 PDF/ZIP 单独下载，不覆盖整书 PDF、整书缓存或文件差异基准；编辑稿件或切换引擎清除草稿。最终 recorder 核对目标章节及其他字面 include 的观察证据；无证据、记录不完整或其他章节被读取均明确提示。不是任意 TeX 语法解析器，动态 include、input、宏展开及外部工具可能额外读取内容；目录、引用、页码、计数器及编号可能与整书不同。没有旧 AUX 注入或跨编辑增量缓存，出版仍需完整编译。

本机实际 XeLaTeX 2025/dev/Debian 独立两章节试验：选中第二章，生成一页 PDF，pdftotext 含第二章标记而无第一章标记，recorder 包含第二章而无第一章输入。此为手工同构测试，非 2026 镜像或整仓浏览器测试。新增 Node 回归与真实浏览器整书/章节 PDF 对照及缓存隔离验收，待 CI。当前仅本机服务支持章节试编，私有远程服务与生产未接通。


### 私有 HTTPS 原生章节试编

章节试编面板从本机专属区域移至共享原生区域；仅探测到相应服务才显示本机或私有 HTTPS 按钮。私有模式使用与完整编译一致的认证、任务提交、状态轮询、日志、取消和终态释放协议；无需修改服务端 API。明确确认后发送完整工程的临时 includeonly 副本，而非仅上传选中章节。复算工程摘要，验证原生结果引擎及主文件，章节结果走独立 PDF/ZIP 下载与 recorder 证据展示，不发布为整书结果或缓存。失败、取消及释放失败分别提示；未确认终态不能声称容器已清理。沿用私有可信管理员、同源 HTTPS、mTLS 反向代理及 Bearer 令牌边界，不开放公众多租户。章节编号及交叉引用不保证与完整书稿一致，出版仍须完整编译。

本轮实际执行 Node 22 独立流程复现（模拟 UI、传输及结果，非真实浏览器）：章节独立路由/释放、正常整书路由、非法章节提交前拒绝、取消终态释放、释放失败提示五个场景通过；另核对七个面板相关 HTML ID 唯一且 JS 引用存在。真实浏览器 mTLS 回归新增完整两章书稿→第二章试编→PDF 内容、recorder、整书 URL 保留及服务释放对照，并新增实际章节取消与容器清理场景。当前执行环境无 Docker，尚未运行真实 TeX Live 2026 镜像或确认 CI 成功，生产尚未部署。本轮未引入跨编辑辅助缓存或声明增量编译加速。

### 管理员安装宏包目录及版本比较

执行以下命令导出指定本地不可变原生镜像的已安装 TLPDB 元数据：

```sh
python3 cloudflare-rh/latex-workbench/native_environment.py --image rhmath-native-2026 --packages > rhmath-packages.json
```

在原生宏包管理与版本比较面板导入 JSON（8 MiB 上限，最多 32768 个记录），查询名称、修订号和分类，每页 100 项。先将旧镜像目录设为比较基准，再导入候选镜像报告；比较新增、移除、修订号升高/降低及仅分类变化，显示镜像 ID 与数据库 SHA-256 是否相同，明细最多 100 项。包含 Scheme、Collection 等元数据条目，并非纯宏包数量。修订号不是 CTAN 语义版本，目录不证明文件存在、完整性或实际排版兼容。仅内存查询，不上传、不进入工程 ZIP、无自动安装、更新、回滚或服务器管理权限。旧报告的比较不能替代独立实编验收与管理员环境锁。

本轮本机 Python 手工复制已提交的 package_catalog 函数并执行 9 项合成断言通过；从仓库直接提取网页目录函数，在隔离 JavaScript 执行环境使用 ASCII 编码替代实现及合成数据执行 12 项断言通过（不验证真实 UTF-8 解码、浏览器或整仓测试）。本机 Debian TeX 环境未找到官方安装 TLPDB，且无 Docker，无法实编 2026。CI 新增真实镜像目录导出、与环境锁指纹对照、核心宏包存在性及浏览器导入、搜索、比较基准与清除测试，尚待运行确认。生产未更新。

### 候选宏包环境验收与人工回退

保留现役镜像和其环境锁，以不同本地标签构建候选镜像；原生 Dockerfile 支持管理员指定已审查的不可变 TeX Live 基础镜像摘要。不要在正在服务的容器内运行 tlmgr，也不要覆盖现役标签。以下命令只审查已存在的本地镜像，不下载、不安装、不切换：

```sh
python3 cloudflare-rh/latex-workbench/native_candidate.py --previous rhmath-native-previous --candidate rhmath-native-candidate > candidate-plan.json
python3 cloudflare-rh/latex-workbench/native_candidate.py --previous rhmath-native-previous --candidate rhmath-native-candidate --run-matrix > candidate-acceptance.json
```

退出码 3 表示仅生成未运行矩阵的比较计划；2 表示宏包移除、修订号降低或分类变化阻断；0 表示实际兼容矩阵通过、两份环境锁复核一致，可进入人工审查（并不激活）。其他审计异常或矩阵失败返回非零，不输出通过报告。工具保留两份完整环境锁、变化计数及每类最多 100 个名称。校验目录与镜像 ID、TLPDB SHA-256 一致，要求数学、中文、字体、文献与绘图核心包记录。分类变化和修订变化可同时计数。兼容矩阵现在支持 --image，固定使用不可变本地 ID；通过后仍须独立核验浏览器、生产网络、安全及实际稿件，并由管理员保存 candidate 锁后人工启动对应镜像。回退使用 previous 锁及 retained image ID 启动原服务，切换前必须结束任务并确认容器清理。报告不是签名或自动部署授权。

CI 增加候选审查策略单测、真实镜像自比较（只读计划），兼容矩阵 workflow 通过后保留环境验收 JSON 30 天。CI 自比较不是两个不同版本之间的升级验证。本轮实际执行本机 Python 独立复现核心函数的 8 个模拟测试方法通过（含子场景）；未执行整仓测试。当前环境无 Docker，真实 2026 容器验收、不同镜像之间的升级验证与生产部署尚未完成。没有自动安装、更新、回退或服务重启。

### 管理员独立候选镜像实际宏包更新

仅在可信管理员维护主机执行，不接受网页用户的宏包更新请求。默认只解析现有本地镜像 ID 并打印计划；必须显式指定 --apply 才执行联网更新：

```sh
python3 cloudflare-rh/latex-workbench/native_update.py --previous rhmath-native-2026
python3 cloudflare-rh/latex-workbench/native_update.py --previous rhmath-native-2026 --apply > update-review.json
```

工具从不可变旧镜像创建无宿主挂载、无特权模式的独立维护容器，以 root 执行官方 CTAN 镜像入口的 tlmgr --verify-repo=all update --self --all；签名验证失败或跨年度不兼容应停止，不降级验证要求。维护容器允许网络，和日常离线非 root 编译容器不同；网络并非仅限 CTAN 的强制出口隔离，故必须信任基础镜像与官方更新源。拒绝声明 Docker volumes 的基础镜像，以免提交镜像遗漏数据。成功后提交新镜像，核对非 root 用户、固定工作器入口及空 CMD，检查旧环境锁未变化，执行只读候选差异审查；临时容器清理后返回候选镜像 ID。退出码 3 表示候选已构建但仍待实际兼容矩阵，2 表示有阻断项，其他非零代表失败。任何情况均不删除旧镜像、不改动现役标签、不启动服务；失败候选镜像可能仍留在维护主机，由管理员处理。继续使用 native_candidate.py --previous 旧镜像ID --candidate 新镜像ID --run-matrix 做实际验收；通过仍须人工审批及部署，保存旧锁与镜像供回退。

新增独立手动 workflow RHMath administrator native candidate update，只有显式选择 confirm_update 才联网更新 CI 独立基线并运行兼容矩阵，保留 JSON 审查报告 30 天，不发布镜像，不部署生产。常规推送仅执行模拟策略测试及只读更新计划验收。本轮在无 Docker 的本机临时目录复制已提交核心函数与测试，使用模拟依赖执行 6 项 unittest 全部通过；未运行实际 CTAN 更新、Docker commit、2026 容器或端到端生产部署。手动 CI 尚未触发，真实升级兼容性待验证。

### 私有原生离线部署交付包

在 GitHub Actions 的 RHMath native TeX Live 2026 isolated job acceptance 工作流中，手动选择 export_delivery=true。普通 push 不导出大型镜像。工作流先完成原有 Python/Node 策略、实际三引擎及中文书稿、本机浏览器、私有 mTLS 浏览器验收，再对同一不可变镜像执行完整兼容矩阵。只有前述步骤成功，才导出 gzip Docker 归档及已经验收的静态工作台，生成私有仓库 Actions artifact（7 天保留）。还会加载归档并复核安装环境锁；同一 CI Docker daemon 已有旧镜像，因此这一加载测试不等于独立空白生产主机验收。镜像可能占数 GB，受 CI 磁盘、时长及 artifact 配额限制。没有 registry push、公开发布、远程部署或生产切换。

交付目录含 native-image.tar.gz、site/、gateway/（服务脚本及 nginx 示例）、environment.json、acceptance.json、delivery.json。清单含源码提交、workflow run ID、不可变镜像 ID、TLPDB SHA-256、所有常规文件的字节数与 SHA-256；拒绝链接、缺失/多余文件、内容变化及未通过兼容矩阵或与锁不匹配的报告。校验器仅面向可信私有管理员交付目录，不是签名、可信时间证明或恶意归档解包器；不能抵御同时伪造清单和报告。先从可信仓库对应提交取得校验器，在受控空目录解包 artifact，不运行未知下载的脚本，不在验证期间修改目录。

在具备 Python 3.11+、Docker、nginx 的管理员目标主机上，假定已取得可信源码中的 gateway 相关工具及已解包的 /srv/rhmath/delivery：

```sh
root=/srv/rhmath/delivery
python3 -B cloudflare-rh/latex-workbench/native_delivery.py "$root" --verify
docker load --input "$root/native-image.tar.gz"
python3 -B cloudflare-rh/latex-workbench/native_delivery.py "$root" --verify-image
```

通过后，将 nginx 示例的 root 改为 /srv/rhmath/delivery/site，配置真实域名、服务端证书、专用客户端 CA，并保持 mTLS 和同源转发约束；将令牌放在服务用户所有、0600 权限的交付目录之外。实际服务启动示例（替换示例域名、令牌路径）：

```sh
image="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["imageId"])' "$root/environment.json")"
python3 -B "$root/gateway/native_service.py" --origin https://latex.example.org --token-file /etc/rhmath/operator.token --image "$image" --environment-lock "$root/environment.json"
```

Docker 主机及其服务账号是受信任管理边界，Docker socket 权限通常等同主机 root 权限；不可直接向公共多租户开放。需核对目标主机实际 HTTPS、证书、访问控制、编译、取消及资源清理后才切换生产。保留此前交付目录、镜像和锁以便回退。本轮实际执行交付模块及测试文件的本机 8 项 unittest（真实临时文件系统）均通过，两个本机文件的 Git blob SHA 与提交的文件一致；测试中的镜像归档和验收报告是合成数据，没有 Docker。实际 CI 运行、归档生成、生产主机与 Cloudflare 部署未验证。现有连接器无法列出普通 push 触发的 Actions 运行，因此空状态不能视为通过。

### 大型工程 ZIP 独立私有原生编译

普通网页编辑器仍限制 100 个附件、20 MiB 附件总量及 1 MiB 正文。新增仅在已探测到私有 HTTPS 服务时显示的独立大型 ZIP 编译入口，允许最多 2048 个文件、22 MiB 原始 ZIP、100 MiB 解压总量和 64 MiB 单文件（显式目录项受共享 ZIP 解析器额外限制）。主文件为 ZIP 根目录 ASCII .tex；不自动剥离外层目录，不导入普通编辑器，不改写原始 ZIP。使用共享 ZIP 结构检查、路径策略、陈旧产物拒绝、逐文件解压/CRC、原始文件内容摘要及现有工程指纹算法；逐文件处理而非保留完整解压文件数组，仍需浏览器内存和 CPU，不能视为无内存开销。构建清单的 Minted 和环境锁进入结果校验，服务端仍对完整输入与构建配置执行权威校验。上传前明确确认，沿用私有同源 HTTPS 认证、日志、取消和终态释放。结果 PDF/ZIP 独立下载，不覆盖普通稿件、整书 PDF 或缓存；文件、主文件或引擎变化清除独立结果。未提高网络传输 22 MiB、结果 124 MiB 或原生 PDF 64 MiB 等限制。当前仅私有可信管理员 HTTPS 服务，非公开多租户，未提供大工程在线源码编辑或跨编辑增量编译。

本轮从仓库直接提取共享 ZIP reader 和新预检函数，在隔离 JS 环境执行 13 项断言（独立构造 stored ZIP、ASCII 编码替代实现、CRC-based 确定性测试哈希；验证摘要行协议而非真实 SHA-256、deflate 或浏览器）；151 文件、字节数、顺序、陈旧文件、路径冲突、主文件、环境锁、文件数与 CRC 拦截均通过。实际本机 XeLaTeX 2025/dev/Debian 用独立 151 文件原始工程实编生成 4 页 PDF（6209 字节），150 个 PDF 文本标记及 150 个 recorder 路径全数核对。这不是通过新网页或 2026 镜像的端到端实编。仓库新增 Node 真实 SHA-256/压缩 ZIP 用例及私有 mTLS 浏览器 151 文件实编、全部文本标记、整书隔离与释放验收，尚未确认 CI。当前无 Docker，生产未更新。

### 大型 ZIP 目录浏览及按需源码读取

私有 HTTPS 大型工程入口新增独立只读浏览面板，选择原 ZIP 后点击读取工程目录，使用与直接编译一致的 ZIP 结构、路径、数量、压缩大小、解压总量及单文件上限。目录读取不解压全部内容，也不证明全部 CRC 或服务端构建策略已经通过。支持路径搜索、全部/根目录 ASCII .tex 主文件候选/可读取文本筛选，每页 100 条，选择候选可直接设置编译主文件。候选只按文件名判断，不保证是完整 LaTeX 文档。选中 1 MiB 内的受支持文本扩展名后逐文件解压、核验 CRC、严格 UTF-8 解码，显示只读源码；拒绝超限、非文本和非法 UTF-8。二进制及字体图片只显示目录元数据。切换 ZIP、清除目录或切换所选文件时清除源码，异步读取锁定工程操作；浏览仅占页面内存，清除目录释放其引用，不修改 ZIP，不写入普通编辑器或持久化草稿，不上传。编译仍独立重新读取原 ZIP 并做完整预检与摘要校验。容量不变：2048 文件、22 MiB ZIP、100 MiB 解压、64 MiB 单文件。尚未支持大型 ZIP 在线修改或保存。

本轮从仓库实际提交代码提取 ZIP reader 与目录浏览函数，在隔离 JS 执行环境使用独立 stored ZIP、基于 URI 编解码的 UTF-8 替代实现执行 15 项断言通过，包含 155 个文件目录、分页、中文、非法 UTF-8、大小限制、CRC、非法路径及筛选参数；不是实际浏览器、deflate 或整仓测试。检查 13 个新增 HTML ID 唯一且存在 JS 引用，9 个交互项进入忙碌状态控制。新增 Node stored/deflate 回归以及私有 mTLS 浏览器目录搜索、章节读取、主文件选择、无任务提交后完整编译 151 文件验收；CI 尚未确认，未更新生产。

### 大型 ZIP 工程按需编辑与修改副本编译

在上一阶段只读目录基础上，已读取且通过 CRC/严格 UTF-8 检查的现有文本文件可修改，单文件最多 1 MiB，所有修改覆盖层合计最多 8 MiB；原生构建清单仍只读。不新增、删除或重命名工程文件。未应用编辑阻止切换、搜索、重新读取及编译，提供放弃未应用修改；应用后跨文件保留页面内存覆盖层，文件列表标记修改。可清除全部修改（需确认）；有修改时禁止更换 ZIP 或重读目录，避免无提示丢失。刷新或关闭页面仍会丢失内存修改，须下载副本备份。与普通编辑器、缓存、自动保存隔离，原 ZIP 不变。

没有修改时继续使用原 ZIP；有修改时重建标准 ZIP local header、central directory、EOCD，未修改文件的原压缩字节、方法、原始大小与 CRC 原样保留；修改文件使用 UTF-8 stored 条目和新 CRC。无实质文本变动时保留原始字节（包括原 CRLF），实际修改的换行规范化为 LF。重建归档不保留原 ZIP 时间戳、注释、显式目录项及其他额外元数据。最大 2048 个文件、22 MiB ZIP、100 MiB 解压、64 MiB 单文件限制不变；修改为 stored 后可能使归档超过 22 MiB，此时拒绝导出/编译，不静默丢弃文件。导出和私有 HTTPS 原生编译均先重建并执行全量逐文件 CRC、SHA-256 工程摘要、构建清单及环境锁预检，再下载或上传修改副本；原生结果按修改后的工程摘要核验，修改时清除旧独立结果。尚未支持持久化云草稿、跨编辑辅助文件缓存或公众多租户服务。

实际测试：从 GitHub 获取本轮核心代码和共享 ZIP reader，隔离 JavaScript 环境使用独立 stored ZIP、UTF-8 URI 编解码替代实现、CRC-based 测试哈希执行 15 项断言通过，包含无实质变更、不可变覆盖层、153 文件重建、中文及 BOM、空文件修改、恢复原文、所有未修改压缩流、摘要行协议、非法目标及大小约束。另生成含修改文本与未修改 Deflate 二进制条目的实际重建 ZIP，由本机标准 Python zipfile 解压验证 CRC、修改文本、原附件字节及压缩方法全部通过。三份仓库 JS 源码经移除静态 import 和 export 前缀后使用 JavaScript 函数解析器完成语法检查；未执行整仓 Node 测试或真实浏览器。仓库追加真实 SHA-256、stored/deflate、原压缩流对照测试；私有 mTLS 浏览器 151 文件验收增加放弃/应用修改、下载 ZIP 后 Python 全文件字节对照、改后章节 PDF 文本及普通编辑器隔离。当前无 Docker，2026 CI 及生产尚未验证。

### 大型工程本机持久化草稿

大型 ZIP 工作台支持显式保存、恢复及删除一份本机草稿，使用独立 IndexedDB 数据库 rhmath-latex-large-v1，按浏览器同源隔离。保存前必须应用当前修改，重建完整 ZIP 并执行全量 CRC、SHA-256、主文件和构建配置预检。保存字段限 ZIP Blob、文件名、主文件、独立原生引擎、工程摘要、版本和保存时间，不存令牌、PDF 或服务器任务。普通编辑器和其本机工程库不受影响。首次保存要求无已有草稿；后续写入事务核对已观察版本，不接受旧标签页静默覆盖。已有草稿须先恢复核对或确认删除。删除前读取版本并确认，事务再次核对；删除保存副本不删除当前打开工程。恢复先校验完整 ZIP 和工程摘要，再以保存时的修改副本作为新的工程基准，恢复独立主文件与引擎，不触发普通原生引擎切换及清除整书结果。原始修改覆盖层不会独立恢复；如需回到旧原件，请另行保存原 ZIP。恢复后可直接导出或继续编辑编译。容量仍为 2048 文件、22 MiB ZIP、100 MiB 解压；仅一份本机快照，不是云同步、自动保存或跨设备备份。浏览器存储配额或清理可能导致失败/丢失，建议另存 ZIP。

本轮实际在 Node 22 运行与仓库 Git blob SHA 9436dcb405c38f4fb1e55ca69d5adefc5b39c695 完全一致的持久化模块，13 项结构验证、敏感字段剔除、版本冲突、无 IndexedDB 降级断言通过。尝试运行本机 Chromium 的真实 IndexedDB 双标签页测试时，本地 HTTP 导航被运行环境 ERR_BLOCKED_BY_ADMINISTRATOR 拦截，未取得真实数据库事务结果。新增仓库 Node 回归、原生 CI 路径及私有 mTLS 浏览器测试（151 文件修改副本保存、另一标签页恢复、导出字节一致、旧标签页冲突、刷新恢复、删除）；尚待 CI。工作台源码通过移除静态 import 后的 JS 语法解析；未运行整仓构建。无 Docker，未验证实际 2026 容器及生产服务，未部署 Cloudflare。

### 大型工程已应用修改自动保存

显式手动保存或恢复当前 ZIP 后可选择本机自动保存，默认关闭，不跨刷新保留开关。只跟踪当前已保存工程及已观察的 IndexedDB 版本；应用源码、恢复原文、清除覆盖层或更改大型工程主文件/引擎后标记未保存，空闲 5 秒后重新生成完整 ZIP 并核验 CRC、工程 SHA-256，使用原有原子版本比较写入。未应用文本不会自动保存，输入时取消待执行计时；应用或放弃后恢复调度，忙碌操作结束时重新计时。保存期间锁定编辑操作；失败关闭自动保存并保留页面稿件，不循环重试。更换 ZIP、恢复成功或删除保存副本关闭自动保存；更换原 ZIP 后旧草稿不能直接覆盖，需先恢复核对或确认删除。未应用/尚未保存修改触发浏览器 beforeunload 提示，但移动端强制关闭、浏览器崩溃等不保证触发，不能视为异常退出无损恢复。保存仍是一份本机完整快照，不是云同步或跨编辑编译缓存；建议下载 ZIP 备份。

实际本机 Node 22 使用与仓库 Git blob SHA e5f0626bd70bc164564a45ec014f869664bc2702 一致的持久化模块，注入可控计时器验证禁用、防抖、过期回调、执行前资格变化、单次保存、取消和 5000 ms 延迟，全部通过。网页及测试 JS 去除静态 import 后语法解析通过，新增两个 DOM ID 唯一且 JS 引用存在。新增 Node 调度回归、真实私有浏览器自动保存及旧标签页自动写入冲突后停止的验收。尚未执行完整浏览器、IndexedDB 实际事务或 TeX Live 2026 Docker CI，生产未部署。

### 大型工程文件结构管理

大型 ZIP 文件目录新增空文本源码、删除非主文件、移动及重命名。目标路径使用原生工程统一门禁，拒绝路径穿越、大小写冲突、文件目录冲突、陈旧生成物、重复及非法路径；当前主文件、构建清单不可直接删除或移动。未应用源码时禁用结构操作。结构操作需要确认，将已应用的文本修改合并进新的完整内存 ZIP，复用剩余文件和移动文件的原压缩流；再执行全部保留文件 CRC、工程摘要及基础预检，成功后才切换基准。原上传文件不改动，结构变更不可通过清除文本覆盖层撤销，须先导出备份。已有同一工程的存储版本保留以供手动或空闲自动保存使用；未经保存的工程限制替换 ZIP，可显式关闭并确认放弃。仍受 2048 文件、22 MiB ZIP、100 MiB 解压上限约束。不会自动重写 TeX 引用、图形预构建清单或其他依赖路径，删除/移动后可能导致真实编译失败；先人工核对引用，完整服务端预检和实编才是最终验收。未提供新增二进制上传、目录批量移动或云同步。

本轮从仓库提取实际 ZIP reader 和核心操作代码，在隔离 JS 环境以独立构造 stored ZIP、URI UTF-8 替代实现及 CRC-based 测试哈希执行 18 项断言通过，包含 153 文件工程、中文路径移动、已应用编辑保留、空文件、删除、原件及剩余压缩流一致、摘要行协议、11 类非法操作。不是实际 SHA-256、deflate 或浏览器测试。三个 JS 文件去除静态 import/export 前缀后语法解析通过，6 个新增 DOM ID 唯一并存在 JS 引用。仓库新增 stored/deflate 与真实 SHA-256 回归及浏览器新增/编辑/移动/删除、主文件保护、导出附件字节对照验收，尚未确认 CI。未实际部署生产或验证 TeX Live 2026 Docker。

### 大型工程批量附件追加

大型工程目录内可选择多个本地附件（图片、字体、参考文献、宏包等），输入相对目标目录或留空追加至根目录。只追加、不覆盖已有文件，不自动改写引用、不发送网络请求。先检查完整批次的文件数、名称、目录、重复及大小写冲突、文件/目录冲突、陈旧产物、受保护主文件/构建清单及私有 TEXMF 路径规则；根据现有压缩流及新增 stored 条目精确计算重建 ZIP 大小，在读取附件前拦截超限。允许最多 2048 文件、22 MiB ZIP、100 MiB 解压总量、64 MiB 单文件；由于新文件使用 stored，实际可追加大小受 22 MiB 剩余容量限制。文件类型不代表内容有效或可被 TeX 正确读取。读取全部新文件并复核声明大小，合入已应用文本修改，保留既有文件压缩流，再完整执行逐文件 CRC、工程 SHA-256 及基础构建预检。仅成功后才切换到新内存基准、使旧编译结果失效并接入现有保存/自动保存；失败保留原工程，不部分导入。原上传 ZIP 不变。现阶段不支持覆盖式替换、批量目录导入、压缩新增附件、分块上传或云同步。导入完成后仍需人工更新引用并真实编译验证。

实际测试：从 GitHub 获取本轮实现及共享 ZIP reader，在隔离 JavaScript 环境使用独立 stored ZIP、URI UTF-8 编解码替代实现和 CRC-based 测试摘要执行 25 项断言通过，覆盖 151 文件原工程追加两附件、中文路径、二进制及全部原文件字节、精确 ZIP 大小、原压缩流、摘要行协议、12 类不合法批次、读取大小异常、读取失败与冲突前不读取。未验证真实 SHA-256、deflate 解压或浏览器。三个 JS 文件移除静态 import/export 前缀后的语法解析通过，4 个新增 DOM ID 唯一并存在 JS 引用。仓库追加 Node stored/deflate 与真实 SHA-256 回归、私有 HTTPS 浏览器 PNG/BibTeX 批量导入、冲突整批拒绝及导出 ZIP 字节对照测试；这些浏览器与完整 CI 测试尚未实际确认，未验证附件参与实际 TeX Live 2026 排版。未更新 Cloudflare 生产。

### 大型工程移动时可选字面引用同步

默认仍为仅移动文件。用户勾选引用同步后，合入已应用的文本编辑，使用普通工作台现有 rewriteLiteralPaths 静态规则扫描 .tex/.ltx/.cls/.sty/.cfg/.def/.fd 源码；支持同扩展名 ASCII 路径的显式 input/include/subfile、带受支持选项的 includegraphics、addbibresource、bibliography、bibliographystyle 引用。部分命令支持省略扩展名及 ./ 前缀。跳过百分号注释、verb 及已列举的 verbatim/Verbatim/lstlisting/minted 环境。不执行 TeX、不展开宏、不解释 catcode、条件分支、graphics path、相对路径实际语义或构建清单。其他扩展名、中文路径仍可使用默认仅移动文件，不做引用同步。扫描限制单个 UTF-8 源码 1 MiB、总量 16 MiB、最多 500 处改动、修改覆盖层合计 8 MiB；遇非法 UTF-8 或超限拒绝整个计划。每个修改文件列出命中数和至多三行前后示例，示例为截断文本而非完整 diff。可滚动模态窗口默认取消，审查时锁定工程，确认后才对移动及修改的完整候选 ZIP 逐文件 CRC、SHA-256 与基础构建预检；成功后一次性切换基准、更新草稿待保存状态，取消或失败保留原工程。原上传 ZIP 与未修改压缩流不变。静态匹配并非完整 TeX 语义重构；请人工核对所有依赖、实际编译与出版结果。

本轮实际执行仓库提取的 ZIP reader、字面引用重写和新计划函数，使用共享写入器构造 stored ZIP、URI UTF-8 替代实现及 CRC-based 测试哈希，22 项断言通过（155 文件、153 源码扫描、章节/图形/文献、注释和常见代码环境、BOM/CRLF、移动与未改压缩流、摘要协议、非法路径、非法 UTF-8、500 处上限）。独立生成两文件数学测试工程的移动后 ZIP，使用本机标准 Python zipfile 校验 CRC 和文件路径后解压，实际运行 XeLaTeX 2025/dev/Debian（禁用 shell escape，开启 recorder），成功生成一页 PDF，pdftotext 找到 RHMathMovedChapterProof，recorder 确认 INPUT ./appendix/new.tex。该实验不代表真实 SHA-256/deflate、整仓浏览器或 TeX Live 2026 容器验收。仓库已新增 stored/deflate 与真实 SHA-256 回归、私有浏览器模态取消与确认、移动后 151 文件实际编译/全部章节文本及 recorder 路径验收、往返移动测试，尚未确认 CI。三份 JS 去除静态 import/export 前缀后的语法解析通过，五个新增 JS 引用 DOM ID 唯一。未部署生产。

### 大型工程独立 PDF 与编译快照 SyncTeX 定位

大型 ZIP 原生结果通过工程摘要校验后，新增独立 PDF 分页、页码跳转、缩放及可选近似双向定位。展开面板才加载本地 PDF.js 预览；不复用普通编辑器 PDF 实例或源码缓冲。保留本次已核验的实际提交 ZIP 作为只读编译快照，解压有上限的 gzip SyncTeX，匹配唯一工程根目录、实际 ZIP 文件及可读取 UTF-8 文本路径；源码仍按需解压并核验 CRC。可选择定位到的章节，光标所在行跳转 PDF；标准 PDF 页面双击附近点记录反向打开快照文件并选择相应行。只解析现有 v1 x/g/h 点记录，最多 150000 点、24 MiB 解压数据；仅支持 Output:pdf、Unit:1、Magnification:1000、零偏移及无旋转/标准页面坐标，不执行 libsynctex 完整盒模型算法，不保证精确命中。传统 DVI/PostScript 仅允许原始 SyncTeX 下载，其他不支持或无定位点时仍可独立预览 PDF；失败不影响原始结果 ZIP 下载。快照源码只读，不编辑当前章节；修改大型工程源码、主文件、引擎、结构或更换工程时清空结果与定位，异步读取采用代际核验避免旧结果重新出现。

实际本机验证：XeLaTeX 2025/dev/Debian，禁用 shell escape，开启 recorder 与 SyncTeX，编译两章节数学工程，实际 PDF 两页，pdftotext 核对两个章节文本。Node 22 使用与 GitHub blob SHA 完全一致的 latex-sync.js（214bd0ef55a8b565b086bf414c2ab54127102244）和 synctex.mjs（6664580c30e567f3fc35dcaa0f36f9b7eaea7b5a）读取真实 gzip 文件，取得 40 个定位点、3 个路径。两章第 2 行分别正向匹配第 1/2 页，反向点查询均返回原路径及第 2 行，行范围、非标准单位、缺失主文件、无 SyncTeX、传统 DVI 禁用及过滤不可读路径断言通过。此为真实 TeX 生成数据和核心模块测试，不是浏览器 PDF 渲染或 2026 容器实测。新增 Node 合成 gzip 回归及私有 HTTPS 浏览器 151 文件结果的实际前/后向定位、失效和普通编辑器隔离验收，并纳入 CI 触发路径；四份 JS 去除静态 import/export 后语法解析通过，17 个新增 JS 引用 DOM ID 唯一。CI 和生产部署尚未确认。未实现完整 libsynctex 精确算法、跨编辑持久化增量编译或公开多租户编译。

### 千页工程 SyncTeX 查询索引

普通与大型工程共用 PDF 预览器现在为每次打开的编译快照建立独立定位索引。文件路径与源码行号使用两级 Map，正向查询保留既有 x 优先、g 次优、其余首条记录策略，平均常数时间查找，不再逐次扫描完整点集。反向查询按页及 32 bp 空间网格分桶，默认 26 bp 加权距离阈值保持不变，只检查当前页可能命中的网格；大范围查询超过 64 网格或坐标范围无法安全迭代时退化为当前页扫描。同距离时按原始记录顺序选择，阈值边界保持严格小于。索引最多 150000 个点，拒绝无效记录；关闭或切换 PDF 时释放索引引用，索引建立失败不影响 PDF 预览。仍仅支持已有 SyncTeX v1 点记录、标准页面及近似定位，不是完整 libsynctex 算法。索引增加内存开销，尚未测量真实浏览器耗时或内存峰值。

本轮实际从 GitHub 获取已提交 synctex.mjs 并在隔离 JavaScript 环境运行，合成 150000 点、200 文件、1000 页的压力数据完成 2012 项断言：1000 次正向、1000 次反向与旧逐点扫描严格返回同一记录，另含索引规模、同距离顺序、严格阈值、页隔离、缺失行、超大半径退化、空索引、记录超限、非法坐标及解析结果接入。三个 JS 文件移除静态 import/export 前缀后的语法解析通过。仓库增加同规模回归并沿用已有普通/大型浏览器定位测试；本轮未执行真实浏览器、真实 TeX Live 2026 容器或生产部署，不能据此声称实际千页书稿性能达标。

### 私有 HTTPS 完全相同成功结果复用

默认关闭，需用户显式勾选。普通工程和大型 ZIP 共用一份页面内存结果记录，独立章节试编不参与。本次重新计算完整工程 SHA-256；通过认证 POST cache-identity 获取空闲且未隔离/停止的服务启动实例及不可变镜像 ID，缓存域另绑定 HTTPS origin 与令牌。提交未命中任务时附加实例绑定请求头，服务实例变化或重复头拒绝提交。仅保存通过结果协议校验、compiled 状态、有效 PDF、无警告且完整结果 ZIP 不超过 24 MiB 的记录。命中后重新校验结果 ZIP，展示上一次真实编译的日志与耗时，明确不上传工程、不运行 TeX。改变工程内容、主文件、引擎、认证身份、服务实例或镜像均不能命中。令牌输入变化、复用开关变化、手动清除及任务异常清除记录；不写入磁盘/IndexedDB，不保存令牌或 PDF 到服务端缓存。旧版服务不支持身份接口、网络失败或服务忙碌时不复用并走原有实际提交流程（忙碌服务仍可拒绝）。身份检查并非跨服务切换的分布式锁，复用也不能证明时间、随机数等外部状态相同，正式出版须关闭复用并清洁实编。本轮明确不导入旧 .aux/.toc/.bbl 等生成状态，不是跨编辑增量编译。

实际从仓库提取客户端函数，在隔离 JS 环境使用模拟 fetch 响应、ASCII 编码替代及记录待哈希输入的替代函数执行 28 项断言通过，包含认证请求选项、身份响应门禁、缓存域输入区分、提交实例头、缓存复制、工程/主文件/引擎/身份不匹配、强制跳过、警告与 review 拒绝、清除。未运行实际 SHA-256 或 HTTP 服务测试。三份 JS 去除静态 import/export 前缀后语法解析通过，新增 3 个 DOM ID 唯一且被代码引用。仓库新增真实 SHA-256 Node 回归、Python HTTP 服务身份/实例/任务门禁回归，以及私有 HTTPS 浏览器真实编译、重复提交计数、实例轮换重编译验收；这些 CI 尚未运行确认。未部署 Cloudflare 或验证真实 TeX Live 2026 镜像。

### 管理员专用跨编辑辅助文件预热实验

新增 native_seed.py、native_incremental.py 与容器 --compare-incremental 模式。当前不接入 HTTP 编译接口，不提供线上持久缓存，不接受客户端上传的辅助状态。仅受信任的同一工程稿件可用于实验；三个独立工作目录位于同一一次性隔离容器内，不是三个独立安全域。输入外层 ZIP 必须恰为 baseline.zip / edited.zip，每个内层 ZIP 最多 22 MiB，验证工程路径、文件数量和解压容量；只允许已有小写 .tex 文件内容变化，其他文件及构建清单必须一致，不接受文件增删或移动、传统 DVI、显式绘图、glossaries、minted 或 xindy 模式。先清洁编译原稿，从其成功结果生成受限辅助状态，再编译改稿预热版及完全清洁版。种子限原有 TeX 源对应的 .aux 和主文件 .toc/.lof/.lot，最多 256 个条目、单个 2 MiB、合计 8 MiB；不复用 PDF、.fdb_latexmk、.bbl、日志、可执行文件或其他生成物。恢复点再次校验白名单并以排他创建方式写入，正常原生 HTTP 编译仍从空工作目录开始。报告记录实际 latexmk 轮次、编译阶段耗时、两份改稿工程摘要、Ghostscript 提取文本 SHA-256、受限辅助文件 SHA-256；失败或 review 不产生成功对照。PDF 提取文本与辅助状态一致不等于视觉、版式、数学或完整语义一致。实验不输出可直接出版的 PDF，不自动提升为生产功能。

复现实验（先构建并审核实际 TeX Live 2026 镜像；仅可信稿件）：

```sh
python3 cloudflare-rh/latex-workbench/make_incremental_fixture.py /tmp/rhmath-stress-pair.zip
docker run --rm -i --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 128 --memory 3g --cpus 2 \
  --tmpfs /work:rw,nosuid,nodev,noexec,size=1g,mode=1777 \
  --tmpfs /tmp:rw,nosuid,nodev,noexec,size=256m,mode=1777 \
  --tmpfs /biber-cache:rw,nosuid,nodev,exec,size=512m,mode=1777 \
  rhmath-native-2026 --compare-incremental --engine xelatex --timeout 180 \
  < /tmp/rhmath-stress-pair.zip > /tmp/rhmath-stress-report.json
```

本轮实际在本机 XeLaTeX TeX Live 2025/dev/Debian、latexmk 4.86、Python 3.13.5 执行独立实验。辅助文件策略模块 Git blob SHA 42998e93188c79b1f2ccbea863ab2105e052a216 与仓库完全一致，11 项策略断言（变更门禁、路径筛选、超限、重复、链接等）通过。实际两章样例：4 个种子文件 1512 字节，原稿 1398 ms / 2 次 TeX，改稿预热 1003 ms / 2 次，改稿清洁 1045 ms / 2 次；两份改稿 Poppler 与 Ghostscript 提取文本及受限辅助摘要分别一致，PDF 原始字节大小不完全一致，未证明稳定提速。实际百章样例：101 源文件，102 个种子文件 76754 字节，三路均生成 1005 页，原稿 7168 ms / 3 次 TeX，改稿预热 4662 ms / 2 次，改稿清洁 6662 ms / 3 次；改稿预热与清洁 PDF 提取文本 SHA-256 fc80b5278bf6ee0c7da0826d8fb76dbdcc041453aeb1c6860483aa41285ad580 相同，辅助摘要 b8a908892acf4f20fb9480686af7fa7942f3a60a9c183fd6cd82af47cbaf749b 相同，核验 1000 个页面标记及旧末页标记消失。单次合成压力样例耗时下降约 30.0%，不能推广到真实书稿或不同机器。两路 PDF 原始字节大小不同（484902 / 484903），未宣称逐字节或视觉相同。上述本机实验独立调用真实 latexmk，未运行完整 native_job.py 容器入口。仓库已增加策略单测、可复现百章样例生成器，以及真实 2026 Docker 小型和千页三路对照 CI 步骤，尚未确认运行。当前无 Docker，未部署生产。

### 增量编译逐页视觉对照门禁

管理员三路实验新增 native_visual.py：对预热版和同输入清洁版 PDF 分别调用同一隔离容器内 Ghostscript ppmraw，固定 72 DPI RGB，将连续 P6 光栅流按页读取并记录宽、高和像素 SHA-256。只保留每页摘要，不落盘整页像素；单页最多 1600 万像素、累计 12 亿像素、最多 2000 页，每份 PDF 渲染限时 180 秒。无页、格式错误、截断、超预算或渲染失败均拒绝报告成功。报告 visual 包含两份文档的页数与有序像素摘要、sameRaster、差异页总数及前 20 个差异页的 1-based 页码；CI 小型及百章千页实验都新增视觉一致性门禁。72 DPI 仅为固定渲染条件下的采样证据，不等于任意分辨率、色彩管理、链接、元数据、字体嵌入或数学正确性完全一致。正式出版仍须清洁实编，预热模式仍不接入网络 API。

本轮真实本机测试（Ghostscript 10.05.1）：直接读取上轮实际 XeLaTeX 编译留存的 PDF，六页改稿预热/清洁 6/6 页相同，摘要 4d48a993be0cf578653d4528051525f047156691ee2ee47d3cf636fb723dae57；1005 页改稿预热/清洁 1005/1005 页相同，摘要 4c6b3a17551069b2135715ecdf1e2f0379e928fac6d860065d821f1efbd8b426，两份光栅流比较实测合计 9.639 秒。六页原稿/改稿比较检出第 5 页差异。另外独立实际编译两份仅横线长度不同的 XeLaTeX 一页 PDF，pdftotext 提取文本字节相同，视觉摘要准确检出第 1 页差异。6 组 Python unittest 实际通过；核心模块与测试模块本机 Git blob SHA 分别为 c644d03f8c91d80f42913cb72d063fdb9c8aeffb、db9eaa1819a7c126d6725429b3e2c1d410888996，均与仓库一致。上述测试针对已有真实 PDF 与实际核心模块，并未运行完整 native_incremental 容器入口；真实 2026 Docker CI 和生产部署仍未确认。未宣称在线增量编译已经可用。

### 中文数学、图形与文献专项增量准入

新增 make_incremental_matrix.py，可生成 chinese、graphics、bibliography 三种受信任合成工程的原稿/改稿 ZIP，只有 chapters/second.tex 内容变动。中文样例新增定理和公式，使跨章节引用从 2.1 更新至 2.2；图形样例改变 TikZ 矩形宽度并插入分页，使图号保持 2.1 而页码从原位置更新；文献样例切换引用键但不修改 .bib 文件。CI 三类样例分别使用同一 TeX Live 2026 镜像执行原稿清洁、改稿预热、改稿清洁三路实验，要求独立核验输入工程 SHA-256、实际传入种子的文件数/字节数/摘要、清洁构建没有实验性种子元数据，并检查文本、选定辅助文件、逐页 72 DPI RGB 摘要、可观测 TeX 轮次。报告新增 comparisonPassed 和 blockers；CI 不允许有阻断项。此门禁只用于实验对照，不是线上辅助文件持久化或正式出版认证。

本机实际使用 XeLaTeX 2025/dev/Debian、latexmk，分别对中文和图形样例运行三路独立构建（共六次）。中文三路均 3 页，原稿 2741 ms，改稿预热 2286 ms，改稿清洁 2034 ms，三路各 2 次 TeX；改稿引用实际输出“参见定理2.2与公式(2.2)”，两份改稿文本、选定辅助文件摘要、3/3 页像素摘要一致。图形原稿 4 页、改稿两路 5 页，原稿 1734 ms，改稿预热 1501 ms，改稿清洁 1543 ms，均 2 次 TeX；改稿实际输出“See Figure 2.1 on page 5.”，两份改稿文本、选定辅助文件摘要、5/5 页像素摘要一致。两类本次样例未显示稳定提速。本机独立 latexmk 实验使用与 GitHub blob SHA 一致的样例生成器（290e80c34807359fde95dc8045c9f7d9d6382c3c）、当时的 seed 模块（42998e93188c79b1f2ccbea863ab2105e052a216）及视觉模块（c644d03f8c91d80f42913cb72d063fdb9c8aeffb），并非完整 2026 容器入口运行。新增证据与配置变化单测本机 2/2 组通过（证据正负例、配置/宏包/结构变化拒绝）；新版 seed 模块及单测 Git blob SHA 分别 ecdf6bb0dcdfe34eb838162e5b91e609f2fa10be、3da808aef4fc0be009ffd429616597cbfc1fd316，与仓库一致。本机缺少 BibTeX 和 Docker，文献专项及完整 2026 容器 CI 未确认执行，GitHub 接口未返回上一轮有效检查结果。未更新 Cloudflare 生产，未开放线上跨编辑预热。

### 私有 HTTPS 原生任务断线恢复

普通、章节和大型 ZIP 私有编译共用恢复协议。一次任务只发起一次 submit 上传；网络中断、超时、暂时性 HTTP 408/429/500/502/503/504 或成功响应格式异常时，仅凭原任务 ID 查询状态，提交恢复窗口允许有限 404 查询。状态、结果、取消和释放按 500/1000/2000/4000 ms 退避（最多 5 次请求），受任务总期限及单次请求期限限制；正常状态 404、认证失败、冲突及协议校验错误不盲目重试。结果流中断或不足声明长度可重新下载同一 ZIP，超过声明长度、格式错误不重试；不是 HTTP Range 字节续传。成功释放需要有效确认；只有结构符合预期的网关任务不存在响应才按已不存在处理，不将普通代理 404 视为成功。取消仍需轮询确认终态。

自动恢复失败时，本页面保留任务 ID、工程摘要、主文件和引擎等预期元数据（不新增令牌或工程内容持久化），显式恢复可查询同一任务、校验结果 ZIP 后独立触发下载，不覆盖编辑器及其 PDF；已处理结果但释放未确认时只重试释放。未处理恢复记录时阻止发起新私有编译；显式放弃记录不代表服务器任务已取消。关闭页面即丢失恢复记录，服务端终态结果最长保留 600 秒（现有策略），服务重启或结果过期可能无法恢复。尚不支持跨刷新任务恢复、分块上传、公开多租户编译或在线跨编辑辅助文件持久化。

本轮实际执行从 GitHub 获取的协议核心函数，以模拟 fetch、响应流和期限信号验证 28 项断言通过（单次提交、有限退避、认证/协议错误不重试、总期限中断保留编号、结果长度不足后重试、超长拦截、网关和代理 404 区分、取消/释放确认等）。未使用真实 HTTP、浏览器或 Docker。仓库另加入真实 AbortSignal/Response 的 Node 回归、私有 HTTPS 浏览器网络故障注入（状态及下载各中断一次、耗尽后独立恢复下载、提交次数不增加），尚未确认完整 CI 实际通过；未部署生产。

### 跨刷新与关闭标签页原生任务恢复

在支持 Web Locks 和同源 localStorage 的浏览器中，实际上传前写入单条恢复日志 rhmath-private-task-v1，仅包含 schema、随机任务 ID、创建时间、releaseOnly 及预期工程 SHA-256、根主文件、引擎；不新增令牌、源码、PDF 或日志持久化。原生普通、大型及章节任务共用该日志，跨标签页以非等待的独占 Web Lock 串行化从预检、上传、轮询到确认释放的全过程；其他标签页可显示日志但无法同时执行。新标签页和刷新后必须重新输入令牌，恢复只查询原任务并独立下载核验 ZIP，不重新上传或覆盖编辑器。正常处理结果后先记录仅释放状态，再确认服务端释放并清除日志；明确拒绝的提交可清除记录，存在歧义的失败保留。恢复窗口 25 分钟仅为提示，不自动清除仍可能运行的任务；服务端实际终态保留 600 秒，重启、过期或上传从未到达均可能使任务不可恢复。明确放弃记录不取消服务器任务。损坏记录须用户确认后清理，存储读写失败不会盲目删除有效记录；持久化写入失败时不发起上传。浏览器没有 Web Locks 或存储对象无法取得时降级为当前页面恢复并提示限制；该互斥不跨浏览器配置文件或服务端集群。浏览器保存的任务元数据也不等于云端工程备份，清理站点数据会丢失它。

本轮本机 Node 22.16.0 实际执行恢复日志回归，源码 Git blob SHA 6b4f37f0cbafe6aa0ed5587d1f29ac52ab6466d1 与仓库完全一致。使用模拟 Storage 和 Web Locks，测试隐私字段剔除、第二实例读取、冲突覆盖/删除拒绝、释放状态恢复、错误字段类型、超限/损坏记录、配额及读取异常、锁竞争和异常释放，全部通过。另检查三份 JS 去除静态 import/export 后语法解析及两个新增 DOM ID；真实浏览器刷新、关闭持锁页面、第二页恢复下载并核对实际提交次数的验收已加入 CI，尚未确认运行通过。未执行 TeX Live 2026 Docker 或生产部署，不宣称跨刷新线上功能已正式上线。

### 私有原生分块上传协议（服务器基础实现）

新增 native_upload.py 和认证 upload-start、upload-chunk、upload-status、upload-commit、upload-abort 五个 POST 接口，仍使用同源 Host/Origin、Bearer 令牌及随机 X-RHMath-Job。health 新增 chunkUpload:1、chunkLimit、archiveLimit 能力字段。仅允许一份内存暂存或一个编译任务，两者互斥；保持原有整包 submit 接口兼容。upload-start 以 X-RHMath-Engine、X-RHMath-Main、X-RHMath-Upload-Size、X-RHMath-Upload-Sha256 绑定参数（可附原有缓存实例头），返回已接收 offset；重复开始仅当任务 ID、参数、大小与摘要完全一致才返回原状态。upload-chunk 使用 application/octet-stream、X-RHMath-Offset、X-RHMath-Chunk-Sha256 及 Content-Length，每块 1..1048576 字节；只接受连续新数据或已接收范围内字节完全相同的重放，拒绝间隙、部分重叠扩展及冲突数据。upload-status 查询服务端偏移；upload-commit 携带完整 ZIP 摘要，必须达到声明大小、SHA-256 一致且有 ZIP 本地文件头才启动原有隔离编译（完整 ZIP 安全检查仍由原生编译器执行）。相同 ID 和摘要的提交重放在已提交任务仍保留期间只返回接受确认，不启动第二个 worker；任务释放/过期后不提供永久幂等历史。upload-abort 仅放弃尚未提交的暂存，已启动任务仍使用原 cancel/status/release 协议。

暂存容量继续遵循 MAX_INPUT=22 MiB，块上限 1 MiB；仅内存暂存，空闲 600 秒或绝对年龄 900 秒过期，服务停止清理；查询或已接收字节重放不续期。服务重启不能恢复暂存，不能跨服务实例或多租户使用。组装归档时存在额外内存副本；总容量没有扩大。暂未接入浏览器分块发送与跨刷新重选 ZIP 恢复，当前网页仍使用原整包提交。后续客户端须核对服务能力、完整原 ZIP 摘要及服务器偏移，再恢复原任务，不能自动回退到新整包任务。

本轮实际本机 Python 3.13.5 执行 test_native_upload.py 四组单元测试均通过（真实 ZIP 及 2 MiB 二进制附件分块重组、重复数据重放、CRC 检查及逐字节核对、错误偏移/摘要/超限、整包摘要/头验证、身份参数、空闲及绝对年龄限制）。模块与测试的本机 Git blob SHA 分别 f6f520f2d770e1b46fda5d3fe78337b0ec8d33de、d1bfe803d345cbed89789702985241ade288d36a，均与仓库一致。新增实际 HTTP 网关生命周期/身份/互斥/重复提交/暂存释放和过期回归，以及 CI 触发、测试和离线交付文件清单；本轮未执行完整 HTTP 集成测试、真实浏览器或 TeX Live 2026 Docker，未部署 Cloudflare 生产。不能称作已经上线的浏览器断点续传。

### 大型 ZIP 浏览器分块上传与跨刷新续传

在服务 health 明确确认协议 1、TeX Live 2026、chunkUpload=1、1 MiB 分块和 22 MiB 总容量时，工作台开放大型 ZIP 可选分块模式，默认仍是整包上传。选用分块时不会在异常后自动切换整包或创建新任务。编译前完整工程预检与工程指纹不变，另计算精确归档 SHA-256 和字节数；提交前恢复日志可选 upload 字段仅保存归档大小和摘要，不保存归档、源码、PDF 或令牌。按服务器确认的偏移显示上传进度；单块 SHA-256、完整归档摘要和任务 ID 由协议核验。网络异常、408/429/500/502/503/504 允许最多四次退避重放（500/1000/2000/4000 ms），每次保持相同任务与分块字节；响应格式、身份、偏移错误不重试。上传期间可以主动暂停本地请求，不等同于服务器取消或放弃；原暂存继续受服务端过期限制。提交确认后恢复原有编译取消、状态及核验结果下载流程。

恢复时先查询原 ID 是否已进入编译；如已提交，不需要再次选 ZIP。未提交阶段须重新选择字节完全一致的原始上传 ZIP，核验大小和 SHA-256 后查询服务器已接收偏移，继续原暂存而不是重新开始。若含合并编辑，请预先导出保存同一归档。没有原 ZIP 或暂存已过期、服务重启、从未成功开始上传时，不保证恢复；用户可明确放弃恢复记录或请求放弃服务器尚未提交的暂存。服务器确认放弃后清理日志。已提交的任务仍需原编译取消协议。持久化与同源互斥沿用原有日志和 Web Locks 机制；不支持跨服务实例、跨设备云同步。总容量仍为 22 MiB。

本轮实际从 GitHub 获取分块发送器、请求验证及日志校验函数，在隔离 JS 环境以 2,097,169 字节合成数据、模拟 fetch/服务端状态、替代非密码学哈希与模拟 AbortSignal 执行 39 项断言通过：分块及提交确认丢失后的同任务重放、模拟启动一次、逐字节重组、进度、从 1 MiB 偏移恢复、错误归档不发送、404 不自动创建、身份/偏移门禁、五次请求上限、日志隐私字段剔除。此次不是实际 HTTP、真实 SHA-256 或浏览器编译测试。四份 JS 去除静态 import/export 后语法解析通过，六个新增 DOM ID 唯一且被代码引用。仓库新增真实 SHA-256 Node 回归、真实私有 HTTPS 浏览器用例（故障注入第二块、刷新、错误 ZIP 拒绝、重新选择精确归档并核对 PDF、确认仅一次 start/commit 和无整包 submit），并加入 CI。尚未确认真实浏览器/2026 容器执行通过，未生产部署，不宣称线上可用或突破 22 MiB。


### 嵌套主文件的原生 SyncTeX 工程路径还原

原生 latexmk 在主文件父目录运行；浏览器原工程根编译模式保持默认行为。大型原生 ZIP 预览显式选择 main 编译范围，以已核验 ZIP 的路径目录为准，支持主文件父目录下的相对路径、工程内部上级引用以及真实 XeLaTeX 产生的含 ./ 和 ../ 的绝对路径。拒绝越出工程根、多个绝对根候选、同一输入编号对应不同路径；只映射工程实际存在且可读的文件，不按同名文件猜测。传统 DVI 仍禁用定位。这仍是近似点定位，不是网页调用完整 libsynctex。

本轮本机 XeLaTeX 2025/dev/Debian 真实生成两页嵌套工程（book/main.tex、book/chapters/one.tex、shared.tex），取得实际 gzip 内的输入路径及点记录，提取代表性记录使用仓库解析器核对两章第 3 行分别在第 1、2 页；包括实际绝对路径 book/../shared.tex。另从 GitHub 重新读取本轮四份模块及回归脚本，隔离 JavaScript 环境执行非 gzip 部分 40 项断言通过（普通工程、嵌套范围、同名章节、合法父路径、越界、歧义、DVI 禁用、可读过滤）。未执行完整 Node gzip 回归、浏览器交互或 2026 Docker；未部署生产，不能据此宣称网页精确定位或完整替代 TeX Live 2026。


### 同一源码行的多页 SyncTeX 循环定位

普通及大型工程共用 PDF.js 预览、独立轻量工作台均使用扩展定位索引。每个文件、行号及页码保留一个代表点，仍按 x > g > 其他及同优先级首记录选择；原始全局首选点保持不变，其余页按页码递增。重复点击同一源码行的定位按钮在匹配的不同 PDF 页之间循环，显示命中序号/总数。改变文件或行、手动翻页、切换结果时重新开始；不跳转到实际 PDF 页数之外；无匹配清除旧标记。仍限制 150000 点，额外索引增加内存占用，未测真实浏览器峰值。仅代表点而非页内全部出现位置；仍不是完整 libsynctex 或精确列定位。

实际本机 XeLaTeX 2025/dev/Debian 使用 \input{part} 重复三次生成三页 PDF，实际 gzip SyncTeX 为 part.tex 三次输入分配编号 5/6/7，三页均记录第 3 行。将实际代表记录写入回归脚本（路径替换为测试目录），从 GitHub 重新读取模块执行原有及新增非 gzip 断言和 150000 点合成压力数据，共 448 项通过；检验首选点兼容、分页优先级、重复行循环、页数限制和换文件/行。实际代码为隔离 JS 执行，不是完整 Node gzip 测试或浏览器。两个预览 JS 语法解析通过，轻量工作台 CI 新增真实三页编译和循环点击验收；尚未确认 CI、2026 Docker 或生产部署。


### 管理员指定缺失宏包的候选安装

native_update.py 新增可重复的 --install PACKAGE，最多 32 个不同的独立宏包名。默认仅输出计划，不下载、不启动安装；显式 --apply 才允许在临时容器联网安装。固定官方 CTAN 镜像入口和 --verify-repo=all；拒绝路径、命令选项、空格、重复、scheme/collection 和 00texlive 内部记录。按安装数据库核验缺失状态，已登记安装的宏包拒绝此模式（升级使用既有全量更新；登记存在但文件损坏的修复不是本功能）。安装后的不可变候选镜像恢复非 root 编译入口，核对请求宏包均进入候选安装数据库、旧镜像环境未变化；不等于逐文件或编译验收。沿用 candidate 审查，必须另跑完整兼容矩阵，管理员审核后才可手工切换。绝不在普通编译任务中联网安装，不接受用户源码或日志自动触发管理员操作，旧服务和镜像不修改。

```sh
# 先输出安装计划（以已审核的本地镜像及实际缺失的官方包名为准）
python3 cloudflare-rh/latex-workbench/native_update.py --previous rhmath-native-2026 --install PACKAGE
# 审核后显式执行同一计划
python3 cloudflare-rh/latex-workbench/native_update.py --previous rhmath-native-2026 --install PACKAGE --apply
# 候选镜像通过完整兼容矩阵后才进入手工审核
python3 cloudflare-rh/latex-workbench/native_candidate.py --previous rhmath-native-2026 --candidate sha256:实际候选镜像ID --run-matrix
```

其中 PACKAGE 与候选镜像 ID 为占位符，不可直接执行。管理员手动 GitHub Actions 更新工作流新增 package_names 单行空格分隔输入；仍须 confirm_update=true，空输入保留全量更新，非空输入不使用 shell 展开执行，参数由 Python 再验证。原生 CI 新增离线计划检查及非法选项拒绝。

本轮本机 Python 3.13.5 实际执行 native_update.py，Git blob SHA 6713c8ea2de5c2796ba24488776cb309bc762f88 与仓库完全一致。使用模拟 Docker、安装清单和候选审查，验证原全量更新命令、指定安装命令、12 类非法输入、已安装拒绝、候选请求宏包存在/缺失、清理和不激活。仓库增加三组 unittest 和 CI 计划验收；未执行完整 unittest 套件、真实 Docker 或联网 CTAN 安装，也未验证候选宏包实际参与 LaTeX 编译。未新增网页安装接口、自动安装或生产部署。


### 已登记宏包缺失文件诊断与候选修复

普通工作台的原生编译结果（本机/私有网关或导入可信结果 ZIP）含缺失文件时新增诊断区。沿用已核验依赖记录，只有导入宏包目录的 tlpdbSha256 与编译结果一致、同名文件候选唯一且未截断、宏包名和修订号与目录一致且为独立 Package 时才列为已登记修复候选。工程相对路径、无同名记录、多候选、目录缺失/不匹配或目录矛盾均单独显示。不据文件名猜测未安装宏包，不把已登记候选当成损坏证据；用户仍应检查实际文件与搜索路径。核查清单仅在本页内存生成，可手动下载 JSON（含缺失相对文件名、数据库摘要、候选名和修订号；分享前请审阅），不包含令牌、完整源码、日志或 PDF，不上传、不执行安装。修改工程或清空编译结果时清除诊断，切换/清除已安装目录时重新计算。大型 ZIP 独立界面未接入此诊断区。

管理员 native_update.py 新增互斥的 --reinstall PACKAGE（可重复，最多 32 项）。仅允许原安装数据库登记的独立 Package，拒绝未安装记录、集合、方案、非法参数及与 --install 同时使用。默认输出计划；显式 --apply 才在独立候选镜像执行 tlmgr --repository 固定 CTAN 入口 --verify-repo=all install --reinstall。保留旧镜像及既有候选审查门禁；检查请求宏包仍在候选数据库，不保证实际缺失文件恢复，也不保证修订号不变。必须进一步验证原失败稿件及完整兼容矩阵，再人工决定切换。修复不是普通编译任务的联网操作。管理员手动工作流已修正先前重复 YAML 片段，并设置 operation=update/install/reinstall、package_names 及 confirm_update 门禁，空名称不得触发指定包操作；原生 CI 加入离线修复计划及互斥参数检查。

本轮本机 Python 3.13.5 对与 GitHub blob SHA 7450fe6b81c4a336930d111a6084c4aeb1db5648 一致的 native_update.py 完成语法检查及 5 组独立 unittest（含 12 类非法参数、三种 CLI 计划、目录准入、模拟候选结果和清理），模拟 Docker/目录/审查，不是实际容器测试。本机 TeX Live 2025 的 tlmgr 帮助确认 install --reinstall 选项用于恢复已登记包文件。重新读取 GitHub 网页源码和新增测试，隔离 JS 实际执行 12 项诊断断言、8 项 DOM ID 检查和 3 项工作流文本检查，共 23 项通过；工作台 JS 静态语法检查通过。未运行完整 Node/Python 仓库套件、浏览器交互、2026 Docker 或联网修复，未核验生产部署。


### 大型 ZIP 独立编译诊断

大型私有原生任务在通过现有结果协议及工程摘要核验后（包括返回 failed/timeout 的无 PDF 结果），新增独立诊断区，展示主文件、引擎、工程摘要、退出状态、依赖计数、安装数据库指纹、字体诊断及构建阶段耗时。日志区最多预览最后 160000 字符；可分别下载返回结果中的完整文本日志及依赖记录 JSON。这里的完整日志指结果 ZIP 已包含的日志，不代表服务器未截断的所有输出。宏包修复候选沿用普通工作台的同数据库交叉核验规则；大型核查清单额外包含已核验工程摘要、主文件、引擎。导入不同宏包目录时两套诊断分别刷新，工程修改、替换、引擎变化或重编译清除旧大型报告，不影响普通稿件。仅本页内存，不上传额外数据、不执行安装；分享报告前应人工审阅路径及日志。

本轮重新读取 GitHub 模块（latex-native-handoff.js blob 85bd963b7751bc0f38674489fd0f283f5afdda8b，latex-workbench.js blob 3dcbba9cc93bae3d3607f9e942fbd4bedac40eaf），在隔离 JavaScript 环境直接执行实际诊断函数，使用模拟 DOM、下载和结果数据，27 项断言通过：失败时打开面板、日志截断和完整下载、依赖记录导出、工程指纹绑定、目录不匹配候选清空、普通稿件隔离、失效清理、无日志/依赖的成功结果。九个新增 DOM ID 均唯一，工作台 JS 静态语法解析通过。真实私有 HTTPS 151 文件浏览器用例已增加依赖及日志下载与 ZIP 内容比较、引擎切换失效检查，未运行确认。GitHub Actions 查询显示原生验收及生产部署失败的任务没有 runner 或执行步骤记录，原因尚不能确认。本轮未运行实际 TeX Live 2026 容器、真实浏览器或生产部署，不能作为完整替代验收。


### 私有原生任务跨刷新恢复的完整构建约束

本机恢复日志 schema 1 向后兼容新增 expected.minted（显式 true/false）及 expected.tlpdbSha256（可选 64 位小写 SHA-256），在正常提交、分块续传、跨标签页读取和仅释放记录阶段均保留。拒绝非法布尔值、传统 DVI 启用 Minted、无效数据库指纹；继续按白名单过滤令牌、源码、PDF、归档数据等。恢复下载仍通过原有 readNativeResult 核验工程、主文件、引擎，新增字段使明确启用/禁用 Minted 和锁定数据库的工程恢复时采用与首次编译相同的校验条件。明确禁用 Minted 的结果不得意外启用；旧版未知配置保持兼容且显示历史核验条件不足的提示。旧记录已遗失字段不可恢复，需以原稿重新核验。原有单任务、分块校验与释放机制不变；未扩大网关根目录 ASCII 主文件限制。

本轮从 GitHub 重读 journal 模块和测试脚本，隔离 JavaScript 运行完整日志测试脚本（替代 Node assert 实现），67 项断言通过；重读实际结果核验器和 journal 源码，以 ASCII 测试编解码及合成结果执行 7 项断言，通过匹配锁、缺少/错误锁、Minted 双向不一致及历史兼容门禁。工作台 JS 静态语法检查通过。未运行完整 Node ZIP 测试套件、实际浏览器刷新、真实 TeX Live 2026 编译或生产部署。


### 大型原生工程的子目录主文件

大型 ZIP 工作台、原生整包/分块提交、本机草稿、私有任务恢复及本机/私有网关统一允许安全 ASCII 相对 .tex 入口，例如 book/main.tex。路径总长最多 512 字符，最多 20 个分量，目录分量最多 240 字符；拒绝绝对路径、空分量、点/上级分量、目录尾点、非 ASCII、选项式前缀、换行及超限。主文件本身沿用原 ASCII 文件名规则；保留完整相对路径，不移动或改写源码。大型目录可选择任意符合规则的 .tex 文件，候选不代表该文件是完整文档。普通编辑器主文件仍为根目录文件名。原生引擎在入口目录编译；现有绘图预处理、自定义索引、术语表、Minted 根目录限制不变；pdfLaTeX/XeLaTeX 的 openin_any=p 仍限制 ../ 上级引用，不降低安全策略。

本轮从 GitHub 重读实际 journal 模块及测试脚本，隔离 JS 执行 105 项断言通过（原测试及新增 19 类路径的双断言），原生 handoff 及大型持久化模块语法检查通过。独立执行网关相同 Python 正则，19/19 路径测试通过；新增网关完整测试及大型 ZIP 回归未运行完整套件。实际本机 XeLaTeX（TeX Live 2025/dev/Debian）与 latexmk 在 openin_any=p/openout_any=p、禁用 shell escape 下编译 book/main.tex 引用两个下级章节，PDF 两页，pdftotext 两个标记、recorder 与 SyncTeX 输入记录通过。默认本机读取策略下 ../shared 可编译，但生产相同 p 策略下实测拒绝，故不宣称支持上级共享文件。2026 容器兼容矩阵新增真实双页嵌套入口验收，尚未运行；未核验真实网页、网关容器或生产部署。


### 嵌套主文件术语表、缩略语、文献及索引构建

本轮解除已显式启用 glossaries 的根目录主文件限制：makeglossaries、latexmk 均在主文件目录运行，术语表与缩略语仍须经过输入摘要稳定、实际输出验证及重新编译；保留整个工程的旧辅助状态拒绝、原有三轮术语表上限、文件读取策略和隔离，不扩大联网或 shell escape 权限。工程根目录的 rhmath-native-build.json 可设置 {"schema":1,"glossaries":true}，主文件如 book/main.tex；普通编辑器的根目录主文件限制不变。大型 ZIP 网页提示已更新。Xindy、绘图预处理和 Minted 的根目录限制未解除。

本机 TeX Live 2025/dev/Debian 使用真实 latexmk、XeLaTeX 和 pdfLaTeX，在 openin_any=p、openout_any=p、禁用 shell escape 条件下，分别编译 book/main.tex 引用 book/chapters/one.tex 的术语表及缩略语工程；makeglossaries 后重编译，两类输入 SHA-256 保持一致，PDF 均为一页、文本标记正确，recorder 与 SyncTeX 均存在。LuaLaTeX 测试在本次 25 秒执行窗口内未完成，不计为通过。另以实际 XeLaTeX/latexmk 编译嵌套 biblatex/Biber 与 MakeIndex 组合工程，日志确认两个工具均被调用，得到两页 PDF，引用、The TeXbook 文献及 Alpha/Beta/Zeta 索引排序通过，生成 bbl、ind、fls、synctex.gz。Biber 与 MakeIndex 原有构建链无需更改；本轮新增验收覆盖。Xindy/texindy 本机不可用，不宣称实测支持。复现执行从仓库读取的四个 Python 函数逻辑和新增预检单测，1 组 unittest 通过（含 3 种陈旧文件拒绝、工程外入口及双产物门禁），不是完整 worker 套件。

TeX Live 2026 容器兼容矩阵新增三引擎嵌套术语表及 XeLaTeX 嵌套 Biber/MakeIndex 验收，并核对项目相对路径的辅助文件。未执行真实 2026 容器、私有网关或生产部署；本机实编不等于完整替代 2026。无正式本地交付文件。


### 子目录绘图预处理与大型 ZIP 构建预检

固定绘图工具运行目录与所选 TeX 主文件目录统一。工程根目录 rhmath-native-build.json 中 graphics.source 仍为无路径的 ASCII 文件名，例如 book/main.tex 对应 book/diagram.svg 时配置 source="diagram.svg"。生成图必须位于该目录，报告记录完整工程相对路径，例如 book/diagram.pdf。保留工具白名单、固定命令参数、原有容器隔离和全工程路径检查；不允许任意 shell 参数、上级源文件或覆盖已有同名图形/目录。大型 ZIP 预检现在调用 nativeBuildConfig 校验绘图、索引、术语表、Minted 与环境锁配置，尽早拒绝不支持的嵌套 Xindy/Minted 或非法配置；服务端仍为最终验证者，JSON 重复键仍由服务端拒绝。

本机真实 TeX Live 2025/dev/Debian 测试在 book/ 目录采用固定预处理命令：Inkscape SVG PDF 6389 字节、Ghostscript EPS PDF 2901 字节、Asymptote PDF 2872 字节；三种图成功被 XeLaTeX/latexmk 合成一页 PDF，pdftotext 核对 SVG、EPS 和正文标记，fls 核对三种图形文件。测试设置 openin_any=p、openout_any=p，LaTeX 禁用 shell escape。MetaPost 在本机 p 策略下拒绝读取发行版 mpost.mp/plain.mp，未通过，不降低读取限制；2026 环境是否同样失败待验收。本机测试是独立工具实编，不是完整 Docker worker 实测。重读 GitHub handoff blob 8bbfc632a3773e4c936d2b0d7dd65a7821c30d9f，实际执行配置函数 14 项断言通过，JS 语法检查通过；新增 Python、ZIP 和四组 2026 嵌套绘图矩阵测试尚未运行完整套件。上次原生兼容矩阵任务 46876285774 失败且没有 runner 或步骤记录，真实 2026 容器、浏览器与生产部署未验收。


### MetaPost 严格读取兼容

本轮解决本机实测的 mpost.mp/plain.mp 绝对路径读取失败：原生任务只从解包前取得的发行树路径中的 metapost/base 读取两个固定文件，单文件限 1 MiB、拒绝符号链接及非普通文件，在主文件目录独占创建临时副本。调用固定 mpost --restricted --mem=mpost 命令后立即清理，异常亦清理；拒绝工程自带同名文件或目录（不分大小写），浏览器预检同步拒绝。没有改动 openin_any/openout_any 或 shell-escape 权限，不安装宏包、不联网。支持根目录及子目录主文件，仍只验证约定的 stem-1.mps 输出，不宣称任意 MetaPost 程序均可运行。此前 MetaPost 实编失败的记录保留为历史。

本机实际 MetaPost 2.10 / TeX Live 2025/dev/Debian：原固定命令在 p 策略下失败；临时放置发行树预加载文件后，book/curve.mp 使用 --restricted --mem=mpost 成功生成 463 字节 MPS，清理预加载文件后，latexmk -norc -xelatex -no-shell-escape 实际生成 3991 字节单页 PDF；pdftotext 正文标记、fls 图形依赖核对通过。该实验采用与代码一致的固定命令和临时副本流程，但没有运行完整 Docker worker。按仓库函数逻辑复现的独立 Python 单测 7 组通过；从 GitHub 重读 handoff blob fb358377e679730c82be2b84204e8f7a8ec91f52 实际执行配置函数 7 项断言及语法检查通过。新增仓库 Python、ZIP 回归及现有根目录/嵌套 2026 MetaPost 兼容矩阵检查尚待完整运行。生产部署、真实 TeX Live 2026 容器及浏览器未验收。


### 子目录 Minted 三引擎构建

解除显式启用 Minted 的根目录入口限制：大型 ZIP 的根目录构建清单可设置 {"schema":1,"minted":true}，主文件如 book/main.tex，外部代码文件如 book/sample.py。latexmk、latexminted 在主文件目录执行；保持全工程保留缓存/配置扫描、仅 latexminted 的 shell_escape_commands 白名单、-shell-restricted、原有 PDF 引擎读取策略（pdfLaTeX/XeLaTeX 为 p，LuaLaTeX 为 r）和 openout_any=p。仍拒绝传统 DVI 模式、导入 _minted、.latexminted_config、*.minted 文件/目录；不支持任意 shell 命令。正常结果与恢复任务继续使用已有 Minted 结果门禁。Xindy 根目录限制不变。

本机真实测试：TeX Live 2025/dev/Debian、latexminted 0.5.0，分别在独立临时目录编译 book/main.tex，使用 minted 环境和 inputminted 引用 sample.py，pdfLaTeX/XeLaTeX/LuaLaTeX 均生成单页 PDF，pdftotext 核对三个正文/代码标记，均生成两个 highlight.minted（187/179 字节），日志明确拒绝 echo RHMathForbiddenMarker，未启用 unrestricted shell escape。按仓库读取的四个 Python 函数逻辑复现，实际 kpsewhich 白名单、工程外/DVI/三种缓存拒绝、模拟错误白名单、实际三份日志缓存检查等共 22 项断言通过；从 GitHub 读取 handoff blob cd542283a651bf0e37e9dd62a6008c7d8da99356，直接执行配置函数 9 项断言及静态 JS 语法检查通过。新增三引擎 2026 兼容矩阵和 Python/ZIP 测试，尚未执行完整 Docker worker、完整测试套件、真实浏览器和生产部署。本机测试不能替代 2026 容器正式验收；Xindy 本机无可执行程序，不宣称支持嵌套入口。


### 原生索引与术语表构建结果一致性

普通编辑器和大型 ZIP 统一调用 nativeManifestConfig 校验根目录构建清单，显式记录 index（默认 makeindex）、glossaries（默认 false）、minted 及可选 TeX Live 数据库锁。私有任务日志 schema 1 继续向后兼容，新增 index/glossaries 的白名单字段，跨刷新和仅释放阶段保留；旧版记录可能缺少原始构建选项，恢复下载显示复核提示。原生结果须与选定索引模式及术语表开关匹配：Xindy 的 compiled 必须取得 xindyVerified，启用术语表的 compiled 必须取得 glossariesVerified，术语表执行次数须为 0–3 的整数，未启用时不得报告执行或成功，成功证据不能对应零轮。review/failed 可保留真实的未验证状态；普通和大型结果界面显示索引模式与术语表证据，默认 MakeIndex 模式不等于实际生成索引。未新增 Xindy 子目录支持；旧结果缺少上述字段时仅能用于未指定相应预期的历史核验。结果声明不是密码学签名，也不代替人工出版质检。

从 GitHub 回读真实 journal、handoff 及两个测试脚本，在隔离 JavaScript 中使用断言替代实现，完整 journal 脚本 114 项断言通过，新增构建测试片段使用 ASCII 测试编解码 24 项断言通过，共 138 项。真实工作台 JS 语法检查通过。未运行完整 Node ZIP/真实浏览器/TeX Live 2026 容器；本轮没有进行真实 Xindy 编译（本机无 texindy/xindy）。CI 检查发现失败任务的 check-run 报告存在注解，但当前连接拒绝读取 annotations 端点；此前原生任务无 runner 与执行步骤，无法认定故障原因。生产部署仍失败。 


### 四类绘图组合构建及结果顺序核验

普通编辑器和大型 ZIP 的统一构建预检返回有序 graphics 源文件名列表，任务日志 schema 1 向后兼容保存该列表；最多 12 个文件名，不重复保存目录路径，拒绝非法名称及同名源。结果核验根据主文件目录及源扩展名推导对应工具和输出路径，拒绝不一致、重名、乱序、越界和漏项；compiled/review 要求全部完成，failed/timeout 可以保留按原计划完成的前缀。旧记录仍兼容，但缺失原始绘图配置时提示不能完整复核。普通及大型结果界面展示预处理记录，不把声明的路径当作可下载的图形文件，也不将结果记录当作密码学签名。

实际本机 TeX Live 2025/dev/Debian（XeTeX 0.999996，MetaPost 2.10）：在单一 book/ 目录、openin_any=p/openout_any=p 下运行 MetaPost restricted（临时预加载并清理）、Asymptote safe、Inkscape SVG、Ghostscript SAFER EPS 四种固定命令；latexmk -norc -xelatex -no-shell-escape -recorder -synctex=1 将四图合成为一页 PDF，pdftotext 验证正文、SVG、EPS 三个标记，fls 实际记录 curve-1.mps、fig.pdf、diagram.pdf、plot.pdf 四个图形，SyncTeX 存在，两临时预加载已删除。此为独立工具组合实编而非 Docker worker。2026 兼容矩阵加入同一工程验收，核对 4 次 graphics 构建、完整有序产物、生成依赖和 SyncTeX。实际从 GitHub 重读 journal、handoff 及测试脚本，在隔离 JavaScript 中使用断言替代实现运行完整 journal 测试 125 项、相关构建结果片段 40 项（ASCII 测试编解码），共 165 项通过；工作台 JS 静态语法检查通过。完整 Node ZIP 测试、真实 2026 容器、浏览器和生产部署尚未验收；Xindy 未实编且仍保留根目录限制。


### 指定宏包安装与修复的离线运行文件审计

管理员可执行 native_environment.py --image rhmath-native-2026 --audit-package amsmath --audit-package ctex。审计使用原有离线、只读、非 root 的隔离容器，根据安装数据库精确选择最多 32 个已登记独立 Package、最多 20000 个 runfiles；仅核验 texmf-dist 内登记文件是否存在、解析后是否仍在发行树内、是否普通文件和可读。每包最多输出 20 条问题相对路径，其余计数省略。非发行树运行文件明确标记未覆盖；没有发行树运行文件不算通过。报告绑定不可变镜像和 TLPDB SHA-256，核对包名、修订号、计数和问题路径。指定安装/重装候选须通过该门禁，未通过时添加 selected-runfile-audit 阻断，不进入自动 CI 兼容矩阵，不激活镜像、不删除镜像。全量 update 保持已有候选审核流程；独立 native_candidate.py 的一般镜像比较不等价于指定安装/重装修复审核。该审计不是内容哈希校验，不审计文档/源码/所有二进制文件，不保证任意稿件编译成功。

本轮本机 Python 3.13.5：按仓库实际 package_file_audit、package_catalog、safe_path 函数复制到隔离临时测试模块，运行 2 组 unittest 通过，包含发行树内链接、越界链接、目录、缺失文件、非法选择、重复路径及示例容量；使用合成数据库映射 kpsewhich 实际定位到本机 amsmath.sty、ctex.sty、fontspec.sty、unicode-math.sty 四个文件，均判定 present。以 nobody 实际执行权限 000 文件测试，正确报告 unreadable=1。模块 py_compile 通过。本机没有 Docker 或官方 2026 完整安装数据库，未执行真实 CTAN 更新/修复、候选镜像审计或完整仓库 unittest；新增候选阻断和报告验证单测、真实 2026 amsmath/ctex 审计 workflow 均待 CI 执行。最近原生验收 46894010127 失败；未完成浏览器及生产部署。不将合成数据库测试视为真实安装数据库审计。


### 网页宏包目录与离线运行文件审计联动

在原生宏包管理面板导入管理员 native_environment.py --audit-package 导出的 JSON（1 MiB 上限，最多 32 包、20000 条运行文件记录计数）。浏览器检查报告版本、范围、镜像 ID、数据库 SHA-256、包名/修订号、计数、问题示例及安全相对路径；必须与已导入宏包目录的镜像 ID 和数据库指纹均一致，且每个包均为同修订号的独立 Package，才显示对应审计证据。目录搜索同步标记已检查、发现问题和未完整覆盖；无发行树文件或存在发行树外未覆盖文件不会显示为完整检查通过。普通和大型工程缺失文件诊断可显示对应目录的离线审计状态，但不能证明该次编译使用了该镜像，不改变原修复候选或导出内容。清除/更换目录及审计报告即时取消不匹配的标记。报告仅保留在页面内存，不上传、不执行 tlmgr、不自动修复，也不验证签名或文件内容。

从 GitHub 回读 handoff blob cfcc921993e7bf4976974af147c6a13c32e88d55 及新增测试脚本片段，使用隔离 JavaScript 断言替代实现与 ASCII 测试编解码运行 34 项断言通过。回读 workbench blob 176606a7b42a6610d2d6e8fb664b245af90593d1，运行实际渲染函数及按钮回调的模拟 DOM 专项 15 项断言通过（含目录切换、清除、缺失诊断及修复候选不变）；JS 静态语法和 4 个 HTML ID 唯一性检查通过。模拟 DOM 测试未写入独立仓库测试文件，尚未运行完整 Node ZIP、真实浏览器、2026 容器或线上部署。原生验收 46894363683 的 job 143506646050 返回 failure、steps=null，专用日志接口返回 404 BlobNotFound，不能确定 CI 失败原因。


### 原稿冷编译复验与候选镜像最终审核

管理员可在可信本机执行：

```bash
python3 native_replay.py --previous OLD_IMAGE --candidate NEW_IMAGE \
  --project original.zip --main book/main.tex --engine xelatex
python3 native_candidate.py --previous OLD_IMAGE --candidate NEW_IMAGE \
  --audit-package ctex --project original.zip --main book/main.tex \
  --engine xelatex --run-matrix
```

OLD_IMAGE/NEW_IMAGE 为本机实际镜像引用，解析后使用不可变 ID。原稿复验只接受既有 22 MiB 压缩包限额，两镜像收到完全相同的原始 ZIP 字节，使用既有隔离 run_job 冷编译、无辅助缓存。宿主预检复用 ZIP 安全验证、工程摘要和构建清单读取；不修改原稿，不自动解除 TLPDB 锁。如固定锁与任一镜像不一致，拒绝复验。检查返回 ZIP 成员、工程摘要、主文件、引擎、版本、安装数据库、绘图顺序及启用的辅助工具证据。报告只保存摘要、环境身份和状态、PDF 字节数/哈希及缺失数，不包含源码、PDF、日志正文或缺失文件名；异常仍可能通过管理员终端显示原生运行诊断。candidateProjectPassed 要求 compiled 且缺失文件计数为零；reproducedFailureResolved 仅表明原失败且出现缺失诊断、候选复编通过，不证明某个具体宏包是唯一原因。review、timeout、依赖缺失均不算通过。PDF 哈希不等于版面或数学正确性验收。候选最终审核可选复审指定宏包及原稿，任何阻断都不运行兼容矩阵，不激活镜像。更新 CI 自动再次审计所选宏包；私人原稿复验只能由管理员显式提交本机文件，不自动上传至 CI。

本机 Python 3.13.5 实际复制并核对 native_replay.py blob 7f295e2b1e6bc4650eafd0173de63b5029f0e27a、test_native_replay.py blob 0a9333a2e736745ba39aa6793f8c64ec5a60ddda，py_compile 通过；隔离模块复用仓库 ZIP 验证与摘要逻辑、采用测试用清单读取替身及模拟 Docker/环境锁，6 组 unittest 全部通过。另实际 XeLaTeX TeX Live 2025/dev/Debian 在 openin_any=p/openout_any=p、禁用 shell escape 下对相同 SHA-256 的两份主文件执行 latexmk：缺少自制测试包 rhmathreplayprobe.sty 时退出码 12，补充相对 TEXINPUTS 搜索目录后退出码 0、一页 PDF，pdftotext 正文和恢复包标记、fls 文件依赖核对通过。此实验是本机搜索目录模拟缺包与恢复，不是 CTAN 重装、完整 worker 或双 2026 镜像实测。新增候选审核单测及 CI 步骤尚未真实执行，完整 2026 容器、真实浏览器、生产部署仍待验收。


### 中文出版工程与 PDF 预检

新增管理员工具 native_pdf_audit.py，针对可信编译产物使用本机 Poppler（pdfinfo、pdffonts、pdftotext），核对 PDF 页数、字体是否嵌入、明确指定的文本标记及显式 ToUnicode 映射。示例：

```bash
python3 native_pdf_audit.py main.pdf --pages 6 --marker 数学出版验收
python3 native_pdf_audit.py main.pdf --require-unicode-maps
```

输入 PDF 上限 64 MiB；仅用于可信产物和隔离管理员环境，不直接处理任意网页上传文件。报告不包含全文或标记原文，记录 PDF SHA-256、页数、字体属性及未找到标记的序号。默认要求所有已发现字体嵌入且至少存在一个字体；显式 Unicode 映射可选为严格门禁。没有显式 ToUnicode 不等同于实际不可提取，反之文本标记通过也不证明所有字形映射正确。不是 PDF/A 标准验证、全文排版或数学证明终审。

2026 兼容矩阵新增原创 ctexbook 六页嵌套中文数学书稿（Fandol 中文字体、Asana-Math.otf、unicode-math、amsmath/amsthm、hyperref、Biber、MakeIndex、两个 include 章节）。验证封面目录、中文标题、定理/公式交叉引用、文献索引排序、13 个文本标记、字体嵌入、章节依赖、辅助文件及 SyncTeX。新增 4 组预检策略单测，两个原生 CI 工作流纳入测试及变更触发路径。

本机实际 XeLaTeX TeX Live 2025/dev/Debian：Latin Modern Math 的族名解析失败，改用发行树内明确的 Asana-Math.otf 文件名后，在 openin_any=p/openout_any=p、禁用 shell escape 下通过 latexmk 实编，得到 6 页、41806 字节 PDF，日志确认 Biber 和 MakeIndex 调用，无 Missing character 或未定义引用警告；pdftotext 13/13 标记通过，pdffonts 9/9 嵌入，3 个 Fandol 字体记录无显式 Unicode 映射。实际运行预检默认通过，严格映射选项退出码 2；第三页渲染抽查显示中文、公式编号、定理证明正常，不代表全书视觉审核。复制回读的 native_pdf_audit.py blob acc531912190828e23e7eccbb818c3b688e7b0b4 和 test_native_pdf_audit.py blob fbfd86609500837ea90f2a1b7543429fa176c859，git hash-object 核对一致，4 组 unittest 通过。未使用 Elegant 原版类实编，未运行完整 2026 Docker worker、浏览器或生产部署。测试文件为临时文件，正式交付仅为仓库代码。


### 在线工作台独立 PDF 出版预检报告绑定

普通原生编译结果与大型 ZIP 原生结果分别新增独立出版预检面板。下载对应 PDF 后，在可信管理员环境运行 native_pdf_audit.py，再导入其 JSON（上限 4 MiB）。解析器严格核对页数、字体记录、嵌入/显式 Unicode 映射计数、文本标记序号与阻断状态；浏览器使用当前 PDF 原始字节的 Web Crypto SHA-256 核对报告指纹，拒绝其他 PDF 的报告。普通和大型面板独立保存当前 PDF 引用与报告，工程编辑、结果替换、清除及失败结果使相关面板失效，异步读取和摘要计算均使用世代号防止旧报告覆盖新结果。只显示前 100 个字体记录，完整报告仍由管理员保存。报告仅在页面内存处理，不上传、不运行 Poppler、不自动批准出版，不验证报告签名，不改变编译成功状态或缓存策略。文本标记为零时明确提示未检查指定文本；没有显式 Unicode 映射不等于文本不可提取。

本轮实际回读 GitHub handoff blob 775f040e76d68ea3f769af0d325a90c77ae0fc8c、测试 blob b9177299cf9560a3c7f4534d8b97b54e3116fba0，隔离 JavaScript 执行新增片段 31 项断言通过（ASCII 测试编解码、确定性哈希替身，非真实 Web Crypto）。回读 workbench blob 4442602000f4382afa1936ece30ad610f0ebea97，执行真实面板函数和异步回调的模拟 DOM 测试 15 项通过，包含报告错误匹配、清除、两个面板隔离、异步摘要/文件读取期间更换或清除 PDF；模拟 DOM 测试未另存为仓库测试文件。JS 静态语法和 10 个 HTML ID 唯一性检查通过。仓库 Node 测试使用真实 SHA-256，HTTPS 浏览器验收新增 Poppler 实际报告导入、跨 PDF 拒绝及大型结果失效隔离用例，尚未运行完整 Node、真实浏览器、2026 容器或生产部署。工作台首次写入返回 404，回读确认未更新，随后重试成功。


### 原生编译后自动 PDF 结构预检

原生 worker 在生成有效 PDF 后，在既有离线隔离容器内调用固定 Poppler pdfinfo / pdffonts 命令，共享 12 秒检查预算，临时输出文件受原容器文件及磁盘资源限制，读取上限每项 1 MiB。Dockerfile 增加 Poppler 依赖；不运行用户提供的命令，不提取全文。可选 publicationPreflight 摘要写入原 schema 2 result.json，不新增 ZIP 成员、不扩大结果归档容量限制。记录 PDF SHA-256、页数、字体记录数、嵌入数、缺少显式 Unicode 映射数及字体嵌入状态。检查超时、工具不可用或无效输出均保留有效 PDF 并报告 unavailable；不因此改变编译成功状态、缓存策略或数学正确性结论。旧版无该字段的结果仍可读取。浏览器检查计数、状态，并在 readNativeResult 中使用当前 PDF 字节的 SHA-256 核验。普通和大型工程分别显示自动预检；清除管理员离线报告不删除同一 PDF 的自动摘要，工程失效时两种证据均清除。未验证 PDF/A、书稿全文内容、期望页数、指定文本、全部字形映射或出版版面。

本轮本机 Python 文件与 Git blob 5929565d48a4acd1dce08f7ba16596e49bdfdad4、370cb361eacb2d2abe434b08a98c7f71544aa5f7 一致，7 组 unittest 全部通过（含原有 4 组及新增 3 组）。上一轮真实 XeLaTeX 2025/dev 中文六页书稿 PDF 实际运行自动预检，9/9 字体记录嵌入，3 个记录无显式 Unicode 映射，耗时约 0.033 秒（单次本机测量），SHA-256 与 PDF 一致；真实 PATH 缺失工具及无效 PDF 返回 unavailable。并非本轮完整 Docker worker 实编。实际回读 handoff 和 workbench，执行隔离 JS 协议/匹配检查及 2 个 HTML ID 检查共 20 项通过（ASCII 测试编解码、确定性摘要替身），JS 静态语法通过。已增加仓库真实 SHA-256 ZIP 测试、2026 兼容矩阵摘要核对、HTTPS 浏览器独立面板验收；完整 Node ZIP 测试、真实浏览器、完整 2026 容器及生产部署尚未通过验收。


### 原生 SyncTeX 查询模式（管理员，非 HTTP）

新增 native_sync_query.py 和原生 worker 的 --sync-query 模式：将已核验的原生结果 ZIP 作为 stdin，指定原工程摘要、主文件、PDF 引擎，进行单次正向或反向查询。复用 docker_args 的离线、只读、非 root、资源限额隔离，不把源码路径直接暴露给宿主或浏览器。管理员调用示例（在仓库 workbench 目录，替换实际镜像和工程摘要）：

```python
import subprocess, secrets
from pathlib import Path
from native_bridge import docker_args, resolve_image
image = resolve_image("rhmath-native-2026")
args = docker_args(image, "rhmath-sync-" + secrets.token_hex(8), "xelatex", "book/main.tex")
args += ["--sync-query", "--sync-project-sha256", "<已核对的64位工程SHA-256>",
         "--sync-source", "book/chapters/one.tex", "--sync-line", "3"]
print(subprocess.check_output(args, input=Path("result.zip").read_bytes(), timeout=90).decode())
```

反向查询改为 --sync-page 1 --sync-x 173.0112 --sync-y 146.719803（示例坐标，仅用于说明格式，实际使用正向返回的页码坐标或已验证的 PDF 页面坐标）。输入 ZIP 上限 124 MiB，SyncTeX 压缩 16 MiB、解压 24 MiB，最多 20000 输入标签、4 个同源别名、256 个定位命中；单次固定工具命令 10 秒，输出读取限 1 MiB，容器原有文件/磁盘及内存限制不变。只允许依赖记录与 SyncTeX 中均出现的 ASCII 工程相对路径，识别跨页动态 Input 标签，拒绝多工程根、冲突标签、越界路径、传统 DVI 模式和错误摘要。查询不需要恢复原始源码，实际文件仅在隔离临时目录写入 PDF/SyncTeX，返回 JSON 不包含绝对输入路径或 CLI 原始正文。工程摘要与结果清单匹配不是来源签名，也不重新证明原始源码；须先核验原始结果 ZIP。libsynctex 自身可能返回邻近匹配，本模式不保证任意行、列或任意页面坐标均有精确匹配。当前未开放 HTTP 查询及网页调用，网页仍为现有近似定位。

本机实际复制并用 git hash-object 核对模块 blob 95088cfd1b1b7f300679642ca44f28f4531dfad2、测试 blob 9d25d4981ff04c0b80bac39372ac5b5d5e6931b3，py_compile 通过，5 组 unittest 全部通过（0.849 秒）。实际 XeLaTeX 2025/dev 在原有 p 读取/写入策略和禁用 shell escape 下生成两页 PDF；删除原始源码目录后，实际 native_sync_query.py 使用结果 ZIP 和原生 synctex view/edit 完成两章第 3 行至对应页面再返回原路径与第 3 行的往返，报告 PDF SHA-256 匹配，临时文件清理通过。测试 ZIP 使用合成的 2026 版本声明与工程摘要，不是 2026 容器真实构建。2026 CI 新增真实 worker 编译结果 ZIP 与两个独立原生查询容器往返验收，尚未执行成功。未完成公网/私有 HTTPS 在线查询接口、真实浏览器坐标联动、生产部署。


### 私有网关就绪任务的原生 SyncTeX 查询

私有单操作者服务新增 POST /rhmath-private-native/sync-query，仅在原任务 ready、未释放、服务未隔离时使用同一 X-RHMath-Job、Bearer 令牌、严格 Host/Origin 认证。health 增加 readySyncQuery:1。请求为不超过 4096 字节 JSON，包含 main、engine、projectSha256、direction；forward 另含 source、line，reverse 另含 page、x、y。拒绝重复字段、额外字段、非有限坐标及非法项目路径。查询只读取服务已经生成的结果 ZIP，不接受浏览器上传查询用归档；复用原离线、只读、非 root 容器参数，无 shell 命令输入。独占查询期间拒绝第二次查询及 release，原编译任务保持 ready；不延长原 TTL，正在执行的查询结束后才允许过期清理。查询容器清理不确认则隔离服务，终止时等待清理。启动/执行/清理分别限 20/65/20 秒，响应至多 65536 字节；查询失败不修改原结果。部署归档必须包含 native_sync_gateway.py 和 native_sync_query.py，示例反代读取超时调整至 120 秒。

浏览器新增 privateReadySyncQuery 请求函数，调用者须提供已核验的工程摘要、PDF SHA-256 和 ASCII 编译快照路径列表；检查返回身份、页数、坐标、命中路径与数量，拒绝失配，读取时限制响应字节数。它尚未绑定工作台点击事件：现有工作台下载后自动释放任务，不改变这一生命周期，不自动保留额外稿件或 PDF。普通网页仍采用近似定位；连续在线定位须另行设计显式保留/释放机制。结果摘要匹配不是来源签名，原生 CLI 可能返回邻近匹配，不保证列级精度。

本机实际复制 native_sync_gateway.py blob ad70397831a8fc57712a343fef4b88084ebe5368、test_native_sync_gateway.py blob aa3c657bcc3c8c002bd769ed69e18bb8683e4cd3，git hash-object 核对一致；使用摘录的实际 bridge 参数函数与模拟 subprocess，4 组 unittest 通过。实际回读 handoff blob 4317c7560435ab5b4dc55db809dada236524fa55 及测试 blob bb9ed467604a00b2f45c4f3478c2743b63d74288，隔离 JS 执行新增客户端测试片段 76 项断言通过，使用模拟 HTTP 响应、ASCII 编解码和确定性测试摘要，不是浏览器/Web Crypto 或真实 HTTPS 实测。新增服务认证、并发、TTL、释放及清理失败策略测试，2026 CI 加入真实编译结果 ZIP 经私有网关 HTTP 双向查询和释放后拒绝验收（回环 HTTP 模拟 Host/Origin，不等于 mTLS 浏览器测试）；完整服务测试、Docker、真实 HTTPS 浏览器及生产部署尚未运行成功。


### 大型 ZIP 网页原生 SyncTeX 定位（显式单次保留）

大型私有 HTTPS 工程新增默认关闭的“本次保留服务器结果用于原生双向定位”选项。勾选后先核对 readySyncQuery:1 能力，并绕过同输入结果复用，确保获得真实就绪任务；选项在开始本次编译时自动取消。仅当返回可用 PDF、SyncTeX 与可读的编译快照时保留任务，否则沿用自动释放。原服务的 ready 结果 TTL 不续期，原有 600 秒窗口内可查询；已开始的查询须完成容器清理后才会清除结果。由于是单操作者服务，保留期间不能提交另一私有任务。

页面内保存任务 ID、工程/实际 PDF SHA-256、可读 ASCII 路径及快照世代号，令牌不复制到新会话对象或持久化记录。持久化恢复记录转换为 releaseOnly，刷新后只能确认释放，不恢复定位会话。大型源码光标按钮和标准 PDF 页双击使用 privateReadySyncQuery，核对服务返回身份及页数，只展示第一个原生命中并说明可能为邻近行；不保证列精度。反向查询只打开编译快照源码，不修改原工程。锁保护查询与释放，过期/404 恢复近似定位，保留释放记录；编辑工程、切换结果、跨标签页记录变化停止旧会话，异步回复不覆盖新的源码或页面。切换/编辑后请在恢复面板释放尚存的任务（不自动延长 TTL）；主动结束可通过定位面板的释放按钮使用既有恢复协议。普通工程及默认大型编译仍沿用自动释放和近似定位。

本轮回读 workbench blob 733bf56665a8d767d8de13cb742d1e5add50e28b、PDF view blob c226d55ad5b6c4ea0037c21796462180ee4bce72、handoff blob 6da0f52e57837c1a57f0494efc670fb04fb28d6c，在隔离 JS 环境执行实际会话函数，模拟 DOM、网络、摘要和任务日志，25 项断言通过（含 3 个 HTML ID 唯一性检查）；另执行新增能力协商测试片段 4 项通过，JS 静态语法通过。新增真实 mTLS 浏览器验收，覆盖显式勾选、原生双向定位、TTL 不变、释放及 PDF 保留，尚未执行成功。未运行完整 Node 套件、真实 Web Crypto 浏览器、Docker 2026 或生产部署。最新原生验收 47011899432、浏览器验收 47011899445 与 Pages 部署 47011899491 均报告 failure；不能据此宣布完整替代 TeX Live 2026。


### 普通工程网页原生双向定位

普通私有编译新增默认关闭的单次原生定位保留选项，能力协商、绕过结果复用、原有最长 600 秒 ready 期限、releaseOnly 恢复和主动释放均与大型工程一致。仅当模式为实际编辑器 tex、编辑器正文与编译 TeX 完全相同、PDF 与 SyncTeX 可用时保留任务；Markdown、自动包装/转换的正文、DVI 或缺少定位数据时仍自动释放。普通定位会话与大型会话独立，但共享原单操作者任务锁，不增加服务器并发或保存期限。主/子文件光标按钮和标准页双击使用原生查询；反向命中打开子文件后再次核对当前工程、PDF、页状态和有效源码行号才选中，不修改源码。仅允许可编辑大小的安全 ASCII 文本路径。原生查询显示首个可能为邻近行的命中，不保证列级精度。工程/结果变更后旧会话失效，保留释放记录；普通和大型正向查询新增 PDF 预览世代捕获，用户翻页、缩放或替换 PDF 时拒绝尚未返回的旧查询。刷新不恢复定位会话，也不保存新令牌。

回读 GitHub workbench blob 14f7309903ee1deb658d444694e345b7a75f6da2、HTML blob 01fa2cb69ae3a97d0c83375b4603d943a129c1fc、PDF view blob 0fd821241258735b7d26ce52b87089f20257ba7d，执行实际普通定位函数与预览世代捕获函数，使用模拟 DOM、网络、摘要、行范围及预览，28 项断言通过（含三个 HTML ID 唯一性检查），JS 静态语法通过。最初模式判断使用 latex，回读真实 HTML 发现实际值为 tex，已修正并以真实枚举重新测试。真实 mTLS 浏览器增加普通工程单次勾选、子文件正向/反向定位、TTL 不变、释放及 PDF 保留验收。尚未执行真实浏览器、完整 Node 套件或 2026 容器；模拟测试不能视为完整在线验收。生产部署仍未确认成功。


### 选择性章节前缀辅助文件复用实验

管理员的 --compare-incremental 模式新增 --incremental-seed-policy prefix-only；不带选项仍为历史 full 对照策略。仅比较已有 .tex 内容修改且其余工程输入一致的工程。prefix-only 从本次真实基线生成的主 .aux 中识别字面、平坦的 \\@input{...aux} 记录，按文档实际顺序选取首个修改章节之前的辅助文件（不按文件名排序）。丢弃首个修改章节及所有后续章节的 .aux，以及主 .aux、目录/图表清单；不重写辅助文件。主文件修改、缺失主辅助文件、重复/含糊/越界输入、嵌套辅助引用、无法映射的源码修改等情况退回无辅助文件的冷编译。此为保守启发式而非任意 TeX 宏的依赖证明，不代表未修改前缀必然不受后文影响。报告新增 seedSelection、availableSeedFiles、seededAuxiliary、texPassesSaved、elapsedMsSaved；seededAuxiliary 仅表示注入了文件，不证明 TeX 实际读取或节省时间。仍必须执行独立 edited-cold 并检查源码摘要、文本、选定辅助文件与 72 DPI 逐页栅格证据；不发布热结果，不支持用户上传辅助缓存，不接入在线服务。保留原资源与隔离约束。2026 CI 新增六章选择性复用用例，并将原千页实验改为选择性策略；小型及中文/图形/文献 full 模式仍保留对照。

本轮本机回读 native_seed.py blob 1e1f231a24c9e93ca4ace70d562a975dbe3a5691，复制后 git hash-object 完全一致，py_compile 通过；独立临时测试脚本使用实际函数运行两组 unittest（含多处修改、7 种回退子例、结构变化拒绝）通过，仓库新增对应测试但完整仓库 unittest 尚未执行。实际 XeLaTeX TeX Live 2025/dev/Debian，openin_any=p/openout_any=p、禁用 shell escape，使用 latexmk 对三份独立工作区执行基线冷编译、修改后选择性热编译、修改后冷编译，真实 pdftotext 和 Ghostscript 72 DPI PPM 栅格流 SHA-256、最终辅助文件摘要比较一致。六章每章3页产生19页，保留5个章节辅助文件、丢弃3个（末章、main.aux、main.toc），基线/热/冷分别1018/738/836 ms，均2轮 TeX。100章每章10页产生1005页，保留99个章节辅助文件、丢弃3个（末章、main.aux、main.toc），基线/热/冷分别5123/4698/5122 ms，均3轮 TeX；修改后的文本哈希 fc80b5278bf6ee0c7da0826d8fb76dbdcc041453aeb1c6860483aa41285ad580，栅格流哈希 c3301bf08f04a51c746ced56d9acf45d677f2a7e902663cdd053b90f808bde21。两份修改稿均验证新标记存在且旧标记消失。仅为单次本机测量，没有减少 TeX 轮次，不能推断稳定加速；本机对照脚本不是完整 native worker 或 native_visual 的逐页解析实现，也不证明全部数学与视觉正确性。正式交付为仓库代码。真实 2026 Docker 实验、完整 CI、网页在线增量编译和生产部署尚未验收。


### 冷暖编译重复对照与性能验收

管理员 --compare-incremental 实验可附加 --incremental-repeats 3（允许 1–3，默认 1），与 full 或 prefix-only 策略组合。每次先生成一次基线辅助状态，再对同一修改稿在独立工作区进行最多三组冷暖对照，顺序 warm/clean、clean/warm、warm/clean，所有热编译均从相同基线状态开始，不继承前一轮热编译输出。每组独立比较工程摘要、全文提取摘要、选定辅助文件摘要、72 DPI 栅格证据及真实 TeX 轮次。跨轮次额外比较冷编译工程、文本、辅助文件、页数和栅格摘要，任一组不通过或跨轮次证据漂移则 comparisonPassed=false。历史 warm/clean/visual 等顶层字段保留第一组，顶层门禁汇总所有组；benchmark.samples 保留每组双方摘要、耗时、轮次、差值、阻断项，另有双方耗时中位数、配对耗时差中位数、减少轮次/更快组数。负收益保留，不将计时用作正确性门禁。最多七次编译，额外文本与栅格比较不计入编译计时；不启用在线缓存或自动发布热结果。2026 六章用例改为三次对照，千页验收仍默认单组以控制资源。

本机实际使用上一轮六章19页书稿的真实基线8个辅助文件（6章、main.aux、main.toc），同一修改稿的7个 .tex 文件，在六份新工作区分别调用 XeLaTeX TeX Live 2025/dev 与 latexmk，openin_any=p/openout_any=p、禁用 shell escape。三组热/冷耗时（毫秒）1221/714、830/710、787/742，各2轮 TeX，均19页，全文提取、最终辅助文件与 Ghostscript 72 DPI 栅格流摘要三组内和跨组一致，修改标记存在。中位热830、冷714、配对节省-120 ms，0/3 更快、0/3 减少轮次；这组样本没有显示完整辅助状态复用的加速价值，不推断普遍性能。实际测试为独立本机脚本复用上一轮基线，并非完整 native worker。复制回读的 benchmark_summary 函数到本机隔离测试脚本，4组专项 unittest 通过（统计、负收益、单组失败、跨组漂移、容量检查），另将上述真实编译结果转换成报告统计输入并验证。未执行仓库完整 unittest（包括新增 CLI 参数拒绝用例）、2026 Docker 重复实验、真实浏览器或在线部署；原生验收 run 47019089035 job 143955956093 返回 failure、steps=null，日志接口返回 404 BlobNotFound。正式交付仅为仓库代码。


### 同一隔离工作目录的 latexmk 状态复用实验

管理员可在原生容器使用 --compare-persistent --engine xelatex --timeout 180，stdin 仍是包含 baseline.zip 和 edited.zip 的实验归档。与仅复制 .aux 的 --compare-incremental 不同，本模式在同一次隔离任务中保留实际基线工作目录与 latexmk 的 .fdb_latexmk、.fls、PDF、辅助文件等生成状态，先核验原始输入，再用经过 ZIP 预检的暂存目录替换发生内容变化的既有 TeX 源文件，随后使用固定 latexmk 命令加 -g 强制至少重新评估编译规则，避免同尺寸、粗时间戳编辑被判定无变化。仅接受安全 ASCII 相对路径的 .tex 输入，不允许源文件增删、外来辅助状态、项目私有 TEXMF、链接或超限/非白名单生成文件。该窄实验不涵盖外部图片、文献、字体与特殊工具的工程。记录真实基线依赖数据库 SHA-256，检查前后原稿摘要，使用独立工作区冷编译修改稿，对照全文提取、选定辅助状态及 72 DPI 栅格证据，且要求修改后热编译至少有一次真实 TeX 运行；计时和节省轮次只作为观察值。实验不返回热编译 PDF，不跨任务持久化，不开放 HTTP/浏览器，不改变正常网络编译行为和隔离边界。

本轮回读 native_resume.py blob a8b9a763b269cdfcb96f71b67dc5849b5635bf8f 和 test_native_resume.py blob 30370c26964b417a9deced56ad86b84e2a226143，复制到本机后 git hash-object 完全一致，py_compile 通过，4组 unittest 全部通过。实际本机 TeX Live 2025/dev/Debian XeLaTeX、latexmk 4.86，在 openin_any=p/openout_any=p、禁用 shell escape 下，对上一轮两份 synthetic book 基线/修改稿使用实际 resume_sources、inspect_tree 函数及独立驱动执行同目录基线、未改重跑、修改后强制重跑、独立冷编译。19页：基线1232ms/2轮、未改72ms/0轮、修改热510ms/1轮、修改冷726ms/2轮；8个最终辅助文件摘要、全文提取及 Ghostscript 72 DPI 栅格流摘要一致。1005页：基线5183ms/3轮、未改85ms/0轮、修改热1875ms/1轮、修改冷5298ms/3轮；102个最终辅助文件摘要、全文提取摘要 fc80b5278bf6ee0c7da0826d8fb76dbdcc041453aeb1c6860483aa41285ad580、栅格流摘要 c3301bf08f04a51c746ced56d9acf45d677f2a7e902663cdd053b90f808bde21 均一致，修改标记存在，前后输入哈希复核通过。此为本机一次测量，不是完整 native worker 实跑或真实2026环境；未证明任意工程的稳定加速，未完成全文数学与版面终审。2026 CI 增加六章及千页同目录实验的真实容器验收（不以耗时为门禁），未执行成功。最新原生验收 run 47021297455 job 143963375013 返回 failure、steps=null，浏览器和生产部署也未恢复。正式交付仅为 GitHub 代码。


### 全发行版宏包运行文件巡检（管理员）

在本目录使用已存在的、经过审查的原生镜像：

```bash
python3 native_distribution_audit.py --self-test
python3 native_distribution_audit.py --image rhmath-native-2026 > distribution-audit.json
```

脚本先解析不可变镜像 ID、环境锁和本地安装目录，再对安装数据库内所有 category=Package 的独立包按名称排序，每批最多 32 包调用已有离线隔离审计。每批校验同一镜像、TeX Live 2026、TLPDB SHA-256、包名、修订号；保留已审计记录和失败批次的包名，不把失败批次计为通过。可通过 --batch-size 1–32 减少单批规模；现有单批 20000 个运行文件上限仍有效，单个超限包不能通过本工具审计。输出为管理员本地 JSON，进度写入 stderr；不安装、不修复、不联网、不改变生产配置。退出码 0 仅表示本次所有批次完成且已覆盖的 texmf-dist 登记运行文件存在并可读；2 表示不完整、缺失或无实际覆盖。otherRunfiles 和 packagesWithoutDistributionRunfiles 明确列出范围外计数，不能据 distributionPresencePassed 推断二进制、文档、源码、内容哈希、CTAN 全量或任意稿件编译已经通过。完整巡检可能需要大量短期容器启动；本版不提供断点恢复或自动部署。

2026-12-03 本轮 Python 3.13.5 实际执行 py_compile 与 --self-test，四组 unittest 通过（分批、排序、范围外计数、超时、身份不一致、缺失文件、空覆盖、目录重复及批次限制）。本机测试源码 Git blob e2f0a2126473defd33a5c74b969b4e0722d47414 与远端回读一致。测试使用模拟审计回调，不是实际全发行版巡检。本机无 Docker，未运行真实 TeX Live 2026 镜像、完整浏览器或生产部署；不声称在线服务已具备全量宏包兼容性。


### 网页全发行版巡检报告联动

主站 LaTeX 工作台的原生宏包管理面板可导入 native_distribution_audit.py 输出的全量 JSON（32 MiB 上限，至多 32768 个独立包），同时兼容原指定宏包报告（仍限 1 MiB/32 包）。逐项重新核验计数、状态、路径和问题示例，再核对镜像、数据库指纹、成功包修订号，以及成功/失败包名的并集与当前目录全部独立包完全相同；拒绝漏包、重复、伪造汇总或错误环境。失败包明确显示为巡检未成功，目录搜索显示每包状态；详情最多显示 100 包，问题优先，失败名单最多显示前 30 项。仅在浏览器内存处理，不上传报告、不安装宏包，不验证签名或当前在线编译服务器。即使覆盖文件存在性通过，也不代表全量 CTAN、二进制及实际文档兼容。

从 GitHub 回读解析器 blob bc2d96ca0c9b5ac3b7f0a72aa627cd5720c9f583，在隔离 JS 环境以 ASCII 测试编解码和断言替代实现运行新增测试，20 项断言通过；实际浏览器、完整 Node 构建及真实 2026 报告未验收。新增测试已接入构建前门禁。相关原生验收 47023772916、Pages 部署 47023772981、浏览器验收 47023773056 均失败，浏览器 job 143971598629 steps=null；不推断具体故障原因，不宣称已上线。


### 跨文件精确引用导航

主站“全工程搜索与引用索引”增加“定位定义与引用”按钮。输入单个完整的区分大小写的标签或文献键，分组显示标签定义、文献定义、标签引用和文献引用，点击结果复用原有源码定位入口。标签与文献同名时分开统计，不将两个命名空间混为一谈。扩展 nameref、vref/Vref、footcite、citeauthor、citeyear/citeyearpar 等字面命令识别，统一 CRLF/LF/CR 行号处理。仍为静态索引，不执行 TeX、不展开宏、条件或自定义命令、不判断文件是否实际参与编译。扫描至多 4000 个索引记录，显示至多 200 项（为四类结果保留初始额度）；达到上限明确提示计数或显示不完整，不能据此认定定义不存在。保留工程变更后的旧索引失效、编辑草稿读取及原有文件大小门禁；不修改稿件。

回读 GitHub 索引模块 blob a5a98295a3efe92f23ae576877ad5cfc8633dfb3 后，以隔离 JavaScript 断言替代实现实际执行原索引及新增导航测试，共 36 项断言通过；检查新增 HTML ID 唯一、忙碌控制、点击回调及索引调用均存在。新增测试纳入原 test-rh-latex-index.mjs，已有构建门禁覆盖。未执行完整 Node 套件或真实浏览器交互。相关浏览器验收 47024805099 和 Pages 部署 47024805124 仍报告 failure，不能认定功能已上线或 TeX Live 2026 已完整替代。


### 工程内标签与文献键按需补全

主站编辑器新增“工程键补全”：在 TeX 主/子文件的 ref、eqref、cref、cite、footcite 等字面引用参数内放置光标，点击后从当前本机工程（含正在编辑的草稿）构建既有索引，按命名空间、区分大小写的前缀筛选定义，去重并最多显示 30 个候选。多键参数保留前面的键及逗号、空白；插入仅替换当前完整字面 token，不自动补右花括号，不修改其他文件，不处理宏展开、自定义引用命令或任意 TeX 语义。注释、转义命令、inline verb、已知逐字环境和 label 定义不提供此类补全。Markdown 主稿不当作 TeX 参与子文件补全索引；未读取文件与索引截断明确提示不完整。异步扫描期间若请求、文件身份、光标、源文本、模式或工程世代变化，丢弃候选；插入前再次核对工程世代、文件及光标。复用已有输入事件和历史记录，不自动替换正文。

回读实际 assist 模块 Git blob bd0f6180aff5ad9e96562432d9b1dc1a565f6e04，隔离 JS 运行原命令辅助和新增补全测试，合计 50 项断言通过；编辑器及工作台剥离 import/export 后静态语法检查通过，新 HTML ID 唯一，忙碌控制、回调绑定及既有构建门禁存在。未执行真实 DOM/IME 交互、完整 Node 套件或真实浏览器；相关 browser run 47025524204、Pages deploy run 47025524250 仍失败，未确认上线或完整替代 TeX Live 2026。


### 统一工程资源补全

主站“工程资源补全”复用原按需引用键补全入口，扩展 usepackage/RequirePackage、documentclass/LoadClass、input/include/subfile、bibliography/addbibresource/bibliographystyle、includegraphics 的字面参数。实际工程文件候选优先，按项目根相对路径提供（支持常见中文文件名，不支持空格、动态路径、上级引用或任意 TeX 搜索路径）；include、bibliography、类、宏包及 bst 去除对应后缀，input、addbibresource 和图形保留后缀。图形候选不保证所选引擎可直接处理。常用标准/中文文档类为未核验建议；已导入原生宏包目录的独立 Package ID 为提示，不证明存在同名 sty，不代表当前编译器安装状态，不安装宏包。列表至多 30 项，保留逗号、前置键、原有右括号及后续正文；工程世代、目录导入世代及镜像/数据库指纹参与过期保护。目录不上传，资源扫描不读取二进制内容。引用补全逻辑仍保留。

实际回读 assist blob 9c25316b4464814a3270011c315f4fb74cf019b9，隔离 JS 运行新旧辅助测试合计 73 项断言通过（其中本次新增 23 项），含中文路径、宏包目录分类、根路径拒绝、注释/逐字环境、参数后缀及中途替换。编辑器与工作台去除 import/export 后的静态语法检查、HTML ID 唯一、回调与构建门禁检查通过。未执行完整 Node 构建、真实 DOM 交互及 TeX Live 2026 实编；浏览器验收 47025991724、Pages 部署 47025991705 均 failure，生产上线未确认。


### 实际发行树资源索引与补全

管理员在本目录执行 `python3 native_environment.py --image rhmath-native-2026 --resources > resources.json`，使用已存在的审核镜像、离线容器、安装数据库与只读发行树。输出兼容原宏包目录的可选 resources 数组（最多 65536 项、32 MiB；普通目录仍为 8 MiB），记录登记的 ASCII 文件名 .sty/.cls/.bst、发行树相对路径、独立包名、修订号和存在/可读性。非普通文件、越界符号链接、缺失记录均不可读；不索引所有字体、文档、二进制或任意 TeX 文件，不验证内容哈希、kpsewhich 搜索优先级、真实引擎可用性或报告签名。

网页在原宏包目录入口导入 resources.json，逐项校验归属、修订号、路径及重复记录。工程文件优先；有实际索引时仅建议发行树内唯一、可读的文件基名，排除同名歧义与缺失，不再以包 ID 或通用类代替实际索引。原目录仍支持旧提示模式。目录变更和同镜像报告替换均使旧补全候选失效。无自动安装、联网或生产部署行为。

隔离 JavaScript 执行新旧编辑辅助 81 项断言（新增 8 项）、索引解析专项 12 项断言通过，编辑器和工作台去除 import/export 后静态语法检查通过。Python 3.13.5 本机以回读函数片段及合成 TLPDB/真实临时文件树执行 8 项断言，包含存在、缺失、非普通文件、越界链接及重复路径；仓库新增原生测试但未执行完整 worker 测试套件。本机无 Docker，未生成实际 TeX Live 2026 资源报告。原生验收 47026714295、浏览器验收 47026714315、Pages 部署 47026714254 均失败，未确认上线。


### 中文数学出版关键资源 Kpathsea 查找验收

管理员 `python3 native_environment.py --image rhmath-native-2026 --resources > resources.json` 的报告新增可选 publicationLookup（固定 zh-math-xelatex-v1）。在原离线、只读、非 root 容器中、解包任何工程之前，对 19 个固定名称调用 kpsewhich，使用 XeLaTeX 的 tex 查找格式及 BibTeX 的 bst 格式；单项最多 5 秒、共享 60 秒预算。记录 resolved、not-found、outside-distribution、unreadable、unregistered、ambiguous 或 error。仅当实际返回文件为发行树内可读普通文件且与唯一登记路径、归属及修订一致时标为 resolved；失败记录不泄露绝对路径或 stderr。没有用户可控的命令或搜索路径，不联网、不安装宏包，不改变编译配置。固定探针涵盖 CTeX、Elegant 三种文档类、AMS、Unicode 字体宏包、超链接、绘图、索引、文献及版面资源；各文档类是可选方案，不要求同时存在。

主站原生宏包管理新增中文数学出版资源解析面板，校验固定名单、顺序、程序、状态、唯一归属及对应可读资源记录；缺少资源目录或身份不一致则拒绝。旧资源目录仍可导入。与缺包日志的同数据库诊断联动时显示离线探针状态，不推断本次编译使用同一镜像，不自动修复。此为环境查找诊断，不检查字体字形、宏包加载、宏展开、文档编译或 PDF 排版。

本机 Python 3.13.5 使用手工复制的原生探针片段（与远端 blob 8266168a0831e41af3e8117b8c0d2786ce333a79 的 3425 字符片段长度和加权字符校验和 448526635 一致）执行 10 项模拟 subprocess/真实临时文件系统断言，均通过。实际本机 XeTeX TeX Live 2025/dev/Debian、Kpathsea 6.4.0/dev 执行全部 19 项固定查找，使用根据本机查找结果生成的合成归属目录，不是真实 TLPDB 归属验证；16 项匹配合成目录，elegantbook.cls、elegantnote.cls、elegantpaper.cls 三项未找到。不能推断 2026 镜像状态。隔离 JS 使用 ASCII 编解码替身回归资源协议共 24 项断言（新增 12 项）通过，工作台剥离 import/export 后静态语法检查通过，两个 HTML ID 唯一。仓库增加 Python/JS 回归用例，未执行完整测试套件、实际 Docker 2026 或真实浏览器。原生验收 47027460855、浏览器验收 47027460807、Pages 部署 47027460974 均 failure，生产上线未确认。


### 中文数学试卷双版本出版验收

新增 exam_publication_fixture.py，使用原创三题（积分、极值、矩阵特征值）最小多文件样例，CTeX/Fandol、AMS、A4 页边距、页眉页脚及 TikZ 函数图像。试题版与解析版共享完全相同的 common 和两份题目源文件；试题版 ZIP 从结构上不包含两份答案文件，解析版才包含并加载。不是正式考研模拟套卷，也不是任意工程的安全删密工具。兼容矩阵分别使用隔离原生 XeLaTeX worker 编译 exam/main.tex，检查两页版面、题号和章节位置、版别、答案文本、工程 ZIP 和实际 recorder 的答案路径、SyncTeX 以及 PDF 字体嵌入与出版预检。新增独立 unittest 门禁，检验源文件隔离、共享题目、错误页数、错版、缺题和答案标记泄露。检查仅覆盖本固定样例，不宣称任意数学公式或 PDF 隐藏数据不存在泄露。

本机真实 TeX Live 2025/dev/Debian 的 latexmk + XeLaTeX，在 openin_any=p/openout_any=p、禁用 shell escape 下分别完成两版编译，pdftotext 逐页文本检查通过，两份 PDF 均恰好 2 页；试题版 36064 字节，10/10 字体嵌入，解析版 49009 字节，12/12 字体嵌入。各有 2 个字体记录无显式 Unicode 映射；最终日志无 Missing character 或 Overfull hbox。PDF SHA-256 为 e85e9be53820e6dce2088941d476748c59084179e90077724f7df66db84304b9 和 da9a2841ec44b67801923ea70942415bb604acdadbf4d15864007b48d2a8878e，仅本次产物指纹。两组 unittest 本机运行通过，样例及测试 Git blob 与本机文件完全一致（b181f6f2924af6a5433c2ffb34b2428b3123b12c / c4102bd4f990df96dc2fb24d722666433dde4297）。未进行逐页人工视觉审校、实际 Docker 2026 worker 验收、浏览器实编或生产部署；本轮新增的是验收样例和自动化门禁，不是已经上线的试卷双版本生成按钮。


### 网页数学试卷双版本出版入口

主站 ZIP 工程管理新增独立试卷出版表单：普通文本标题（最多 80 UTF-16 单元，拒绝 TeX 特殊字符）、试题与解析 LaTeX 正文片段（各至多 512 KiB）。生成根目录 main.tex 与 sections/questions.tex；解析版才读取解析输入并增加 sections/solutions.tex，在新页开始参考解析。使用 CTeX/Fandol、AMS、A4、fancyhdr 与 TikZ；试题正文在两个版本完全相同。不读取当前工程附件、不替换稿件、不执行 TeX、不上传、不持久化表单。试题版不读取解析输入框，不包含解析文件或该文件的 input 命令；不保证试题正文中没有作者误填的答案，不是通用删密工具。导出后使用既有 ZIP 导入入口选择 main.tex，建议 XeLaTeX 编译；暂不直接生成 PDF、不支持任意自定义导言区或附件复用。独立按钮和输入受现有忙碌控制约束。

本机 Node v22.16.0 执行 15 项断言通过，生成器 Git blob 5229df18ae221d009cd7bb8561e7b434528b2706 与实际运行文件相同；测试脚本仅调整本地 import 路径后 Git blob 8dba8b269e60ce7f04bc2606c80a3f5b8477dfc5 相同。以原创积分和矩阵特征值两题及解析，从该生成器输出真实源文件，在本机 XeLaTeX TeX Live 2025/dev/Debian、openin_any=p/openout_any=p、禁用 shell escape 下编译两版成功：试题版 1 页、20167 字节、8/8 字体记录嵌入，解析版 2 页、27948 字节、9/9 字体记录嵌入。两版均有 2 个 Fandol 字体记录未提供显式 Unicode 映射；pdftotext 检测标题、题号、版别及答案标记隔离通过，无 Missing character 或 Overfull hbox 日志；两版题目源字节一致。PDF SHA-256 分别 f1e5a5bba76ef4bd348add56da8d9cc6f55fba53bcb7f5505c45cf099e567fea / 1e432d1d660cace7be3a354ccbebd3aeffdac15dce6676c5287d940e92963a43（仅本次测试产物指纹）。新增构建前测试；工作台静态语法（剥除 import/export 后）、6 个 HTML ID 唯一及忙碌控制检查通过。未实际执行浏览器下载、完整 Node 构建、逐页人工视觉校验或 2026 Docker；浏览器验收 47029011229 与 Pages 部署 47029011179 均 failure，线上发布仍未确认。


### 网页试卷独立 XeLaTeX 编译及 PDF 下载

在双版本 ZIP 出版表单增加“独立编译试题版”“独立编译解析版”“取消试卷编译”“下载本次试卷 PDF”，复用现有浏览器 XeLaTeX 与每次新建的同源 iframe 会话（生命周期隔离，不是安全沙箱）。不读取当前工程、附件或上次编译缓存，不修改主稿、现有 PDF、SyncTeX、撤销历史。每次只编译一个版本，试题版不读取解析字段且请求不包含解析文件；不保证作者没有在试题正文内误填答案。使用独立日志节选及质量警告，校验 PDF 文件头尾，限制 PDF 30 MiB，单次任务 240 秒。新编译、输入更新、取消或页面离开清除本次结果；任务身份、输入世代及 AbortSignal 防止迟到结果进入下载入口。保留 ZIP 往返作为完整原生环境的备选。没有自动上传、自动保存表单、双任务并行或 PDF 出版终审；实际字体与宏包兼容依赖部署的引擎。

本轮回读实际模块并在隔离 JS 环境使用 UTF-8 编解码与断言替身执行 37 项断言（原 15 项、新增 22 项；编译器为模拟回调），覆盖请求文件、引擎、PDF 结果复制、质量警告、无效 PDF、大小限制、过期及取消。工作台剥除 import/export 后静态语法检查通过，6 个新增 HTML ID 唯一。新增 Playwright 真实浏览器验收：两版 PDF 下载并提取试题/解析标记，核对主工程正文、附件列表和原 PDF URL 保持不变，编辑后旧下载失效；尚未执行此用例。浏览器 workflow 增加 .mjs 触发路径。此前浏览器 47029488909 与 Pages 47029488887 均 failure；本轮未运行完整 Node 套件、真实浏览器/WASM 编译、2026 原生容器或确认生产部署，不重复计入上一轮本机 XeLaTeX 实编证据。


### 独立试卷在线编译与双版本结果管理

在上一轮独立 ZIP 导出基础上，试题版及解析版分别使用既有独立浏览器 XeLaTeX 会话编译（固定 240 秒任务预算），不读取当前编辑器工程或附件、不替换主工作台 PDF、SyncTeX 和历史，不复用文档编译缓存。试题版不读取解析输入框。输出需有有效 PDF 文件头和结束标志，单版最多 30 MiB；日志存在问题标为待复核，不代表排版或数学审校通过。独立会话是生命周期隔离，不是安全沙箱。用户须自行确认试题正文不包含答案。

本轮结果槽分别保留两版 PDF，总上限 60 MiB（不含临时编译内存），仅当前页面内存，不持久化。修改标题或试题使两版失效，仅修改解析使解析版失效；重编、失败及取消仅清除目标版，另一版保留。每个任务使用一次性结果令牌，取消、编辑及同版重编后拒绝旧结果，关闭页面清空。下载前仍核对忙碌和中文输入状态。最近一次编译日志单独展示。修复原试卷输入框占位文字因 JS 替换字符串的特殊替换语义导致的 HTML 属性损坏与重复 ID。

实际回读远端生成器及结果管理模块 Git blob e7c09808ed99cec86a752bb2883c5f798f066ce7 和回归脚本，隔离 JavaScript 执行 59 项断言（既有 37 项，本轮新增 22 项），使用 UTF-8 编解码与断言替身、模拟编译返回值，不是实际 Node、浏览器或 TeX 编译测试。工作台静态语法检查通过；HTML 源码 363 个 ID 无重复，旧下载入口已移除，构建测试门禁存在。浏览器真实编译验收脚本新增两版并存、二次下载及选择性失效检查，尚未运行成功。浏览器 CI 47032146950、Pages CI 47032146971 均 failure；未确认生产部署或 TeX Live 2026 实编。


### 工程文件快速标签栏

主站新增固定主文件标签与最多 12 个已打开子文件快捷标签。子文件必须仍在工程中、类型为支持的文本且大小不超过 1 MiB；打开成功后加入，重复打开不重复添加，超出容量时移除最久未访问的快捷标签而非工程文件。标签切换复用原子 stageDependencySwitch（先读取目标、校验并保存当前草稿）；切回主文件或关闭当前标签复用 commitDependencyBuffer，成功后关闭子文件编辑区、恢复主文件焦点；失败保留当前草稿和标签。关闭非当前标签不删除附件。重命名更新标签，移除文件清理标签，导入新工程、载入模板及恢复快照清空旧标签。忙碌及中文输入法组合期间禁用快捷切换；标签状态未变化则不重绘 DOM。

此为单主文件编辑区与单子文件编辑区之上的快速导航，非多独立编辑器实例；不保存每标签光标、滚动、独立撤销栈，不跨页面或云同步。现有“关闭”子文件按钮仍遵守旧的丢弃确认语义，不等同于新的安全关闭标签操作。文件标签不改变编译输入、工程 ZIP 或持久化格式。

真实本机 Node v22.16.0 执行 18 项专项断言全部通过；实际运行模块与测试 Git blob 分别为 be5b875aa80a2f10d318ff7c188c4a8bf811a7ff、cbd0c2fdcbb4591b870f2a8f8d447d2878aa7f1e，远端回读一致。工作台去除 import/export 后静态语法通过，HTML 源码 365 个 ID 无重复。真实浏览器测试脚本新增跨标签草稿保存、主文件焦点恢复、关闭标签不删除附件及 ZIP 字节核对；未通过实际浏览器运行。浏览器 CI 47032933429、Pages 部署 47032933389 均 failure。尚未完成完整构建、真实 TeX Live 2026 容器或生产上线。


### 子文件标签独立编辑位置

快捷标签新增当前子文件光标、选区起止与方向、垂直和水平滚动位置的会话内恢复。切换子文件或返回主文件前捕获位置，只有原子草稿保存成功后才关联保存后的 File 对象；目标文件重新载入后，只有对象身份与 textarea 文本长度一致才恢复。无记录或身份变化时从文件开头开始；错误定位等显式行号优先。主文件仍使用其原有独立 textarea。普通重命名保持文件对象时迁移位置，内容重写导致对象变化时拒绝恢复。关闭标签、LRU 淘汰、删除文件、工程替换和放弃草稿清理相应记录；历史撤销/重做及全工程替换撤销清空位置记录。中文输入法组合期间禁止快捷切换、子文件保存及关闭。位置状态不保存到工程 ZIP 或 IndexedDB，不是独立撤销栈，未实现真正多编辑器实例。

本轮回读实际模块和测试脚本后，在隔离 JavaScript 执行 41 项断言（原 18 项、新增 23 项）通过，使用断言替身，未实际执行完整 Node 构建。工作台去除 import/export 后静态语法检查通过，365 个 HTML ID 无重复。Playwright 验收新增 100 行子文件草稿、反向选区及滚动位置恢复检查；尚未实际通过浏览器运行。浏览器 CI 47033771235、原生 CI 47033771234、Pages 部署 47033771266 均 failure；本轮不声称真实 TeX Live 2026 验收或正式上线。


### 文件类型感知编辑与文献导航

主站按当前依赖路径区分 LaTeX（tex/ltx/sty/cls/tikz/cfg/def/fd）、Markdown（md）、BibTeX（bib）和普通文本（其余支持的文本附件），主文件保持原模式。状态栏显示文件类型；仅 TeX 模式允许 TeX 命令/资源补全、环境闭合及静态 TeX 检查，片段插入仅支持 TeX/Markdown。BibTeX 大纲识别独立行首的字面条目类型和键（最多 200 条），排除行首注释、String、Comment、Preamble；不解析多行条目头、字段值、宏展开或任意嵌套语法，不是完整 BibTeX 解析器或可视化文献数据库。普通文本不生成 TeX 大纲，BibTeX/普通文本使用原文预览而非 TeX 高亮。中文输入法组合期间禁止工程级撤销/重做，组合结束恢复按钮状态。保留工程级历史，不引入可能破坏跨文件原子操作的独立历史栈。

回读编辑器与实时编辑布局纯函数、测试脚本，在隔离 JavaScript 使用断言替身执行 41 项断言（原 23 项、新增 18 项）通过；工作台和编辑器去除 import/export 后静态语法检查通过。新增 Playwright 文献条目导航、禁用 TeX 补全及输入法历史保护用例，未实际执行浏览器或完整 Node 构建。重新查询上轮浏览器 47033771235、原生 47033771234、Pages 47033771266，全部 failure 且 jobs.steps=null，三份日志均 404 BlobNotFound；此前最小 runner 诊断也失败，不能据此确定根因。未跳过验收门禁，未确认生产上线或 TeX Live 2026 全量编译。


### 全工程 BibTeX 文献库检索与重复键诊断

新增独立只读文献库扫描器 bibliographyLibrary 及主站“检索参考文献”“检查重复文献键”入口。仅读取工程 .bib 文件（包括当前未保存草稿），支持多行条目头、花括号或圆括号条目、嵌套花括号与引号字段、字面数值；忽略条目间百分号注释和 String/Comment/Preamble。显示键、类型、题名、作者、年份、刊名、出版社及 DOI 的字面预览；不区分大小写检索，重复键严格区分大小写，显示所有已识别的重复定义位置。点击结果跳到相应源文件行。扫描最多 10000 条及累计 8 Mi UTF-16 字符，字段预览最多 240 字符，结果最多 200 条，问题样例最多 30 个；读取沿用每个文件 1 MiB 限制。超限、不可读或无法识别条目时标记扫描不完整，未闭合条目停止扫描该文件。宏字段或拼接表达式不解析，可能导致后续字段不显示；不是完整 BibTeX/Biber 解释器，不能确认未命中文献不存在或实际被编译使用。只读操作，不修改文献库或自动联网获取元数据。

回读实际扫描器 blob ce1250ddb25d15956f8679b2d3118a4eb83ee145，并在隔离 JavaScript 使用断言替身执行新测试 34 项全部通过（中文字段、多行、圆括号、嵌套、重复、大小写、异常、容量边界）。工作台剥除 import/export 后语法检查通过；367 个 HTML ID 无重复，构建测试门禁和按钮绑定存在。新增 Playwright 当前草稿检索、源码定位、跨文件重复键用例，未实际执行成功。浏览器 CI 47035677157、Pages 部署 47035677134 均 failure；不声称真实浏览器、完整 Node 构建、TeX Live 2026 或生产部署已通过。


### 参考文献已有字段精确编辑（实验）

主站文献库检索结果新增选择编辑与七类已有字段修改（title、author、year、journal、journaltitle、publisher、doi）。仅允许在保存并关闭当前子文件草稿后操作；修改前重新读取全部 .bib 附件（单文件 1 MiB、累计扫描 8 Mi 字符、10000 条），严格 UTF-8 解码并保留 BOM，重新验证唯一字面键与行号位置。拒绝不完整扫描、重复键、目标条目重复字段、宏及拼接表达式、复杂目标字段、缺失字段和不安全新值。仅修改已有字段的精确源码区间，保留原花括号/引号/数字表示及其余字符、混合换行、注释、其他字段与文件；数字表示仅允许数字。新值最多 240 个普通单行字符，禁止 TeX 特殊字符。确认对话框展示原值、新值、路径和键，工程大小检查通过后才替换目标 File，纳入现有工程级撤销/重做。不支持重命名引用键、添加字段、批量修改、解析宏或联网补全；重复检查范围是 .bib 字面条目，不包含 TeX bibitem、动态宏或实际 Biber 后端语义。并非完整 BibTeX 编辑器。

回读实际模块 blob 6318dae593ab316f86154d3ed81a3095bcc2a2ee 后，用断言替身隔离执行 68 项 JavaScript 断言（原 34 项、新增 34 项）通过，涵盖混合 CRLF/LF/CR、BOM 字符、字段边界、重复键/字段、宏、无效值、原输入不变及修改后重新扫描。工作台剥除 import/export 后静态语法通过，371 个 HTML ID 无重复，四个新增控件绑定及构建门禁存在。新增真实浏览器验收用例检查 ZIP 中目标文件完整字节及工程撤销恢复，尚未成功执行。浏览器 CI 47036951302 与 Pages CI 47036950845 均 failure；未实际完成 Node 全构建、浏览器验收、原生 TeX Live 2026 编译或正式部署。


### 结构化新增参考文献（实验）

主站新增 article、book、inproceedings、phdthesis、misc 五类基础模板，按类型验证必填字段（最多 11 类字段）。新键采用 1—120 个安全 ASCII 字符，年份为四位数字，字段为最多 240 个普通单行字符，拒绝 TeX 特殊字符或未知字段。先保存并关闭当前子文件，严格 UTF-8 读取全部 .bib 附件，保留 BOM；检查扫描完整性、重复文件身份、全工程 .bib 字面键和条目容量。允许创建新 .bib 文件或向已有文件末尾追加，原始文本完整保留，新增条目使用原文件首个换行风格（默认 LF）。重新扫描验证条目数量与新键；工作台另检查安全路径、单文件 1 MiB、工程附件数量与总容量。确认对话框显示完整新条目，确认后才修改文件映射，纳入工程撤销/重做。不会自动修改正文引用或文献配置，不自动查询 DOI，不支持复杂字段或任意 BibTeX/Biber 语义；重复检查仍仅针对 .bib 中区分大小写的静态键，不包含 TeX bibitem。字段必填规则是本工具的基础模板约束，不代表所有文献样式的完整要求。

回读实际模块 f71a41e4e778f82f0340a72dc7ab324a6938abc3，在隔离 JavaScript 使用断言替身执行 108 项断言（既有 68 项，新增 40 项）通过。覆盖五类模板、新建和追加、中文、BOM、混合换行、末尾注释、原输入不变、重复键、异常值和容量上限。工作台静态语法检查通过，386 个 HTML ID 无重复，15 个新增控件及构建门禁存在。新增 Playwright 验收用例检查新文件 ZIP 字节、其他文件不变、重复键拒绝及工程撤销，尚未成功执行。浏览器 CI 47037432623 和 Pages CI 47037432304 均 failure；未实际完成完整 Node 构建、真实浏览器、TeX Live 2026 原生编译或正式部署。


### 文献键同步重命名（保守实验）

主站新增原键/新键输入与同步重命名入口。仅在 LaTeX 模式、保存并关闭子文件后执行。严格 UTF-8 读取已支持的文本附件及常见 TeX 辅助文本，保留 BOM；单文件 1 MiB、累计 16 MiB。原键及新键为安全 ASCII 字面键，拒绝仅改变大小写；唯一 .bib 定义必须精确匹配，大小写变体定义或新键冲突均拒绝。按源码区间替换一个文献定义及 .tex/.ltx 中受支持的单行 cite/citep/citet/parencite/textcite/autocite/footcite/citeauthor/citeyear/citeyearpar/nocite 字面键列表（可含星号、至多两个简单可选参数）。不重写 label/ref、bibitem、crossref、宏或其他复杂命令。已扫描文本中的任何未覆盖原键字面位置（包括注释、普通文本、其他文献字段、大小写变体）或新键字面位置都导致拒绝，不进行部分写入。采用 ASCII 键字符边界，不将更长的同前缀键作为原键。最多 499 处引用加一个定义；保留其他字符与混合换行，重新扫描确认定义计数不变，检查工程容量后显示文件及引用计数，确认后一次更新并纳入工程撤销。此为静态词法操作，不解释 TeX 的宏、类别码、动态路径、自定义语法、未导入文件或未识别扩展名，不能保证所有真实编译引用均已同步；必须备份并重新编译核对。保守拒绝可能包含无害注释或文本。未执行实际 TeX 编译。

回读实际模块 f7b16dd4a3d01f574ffb6e75220ac09cef923144 和回归脚本，在隔离 JavaScript 使用断言替身执行 142 项断言（原 108 项、新增 34 项）通过。覆盖多文件、多键、可选参数、星号、BOM、混合换行、原输入不变、大小写冲突、注释及 verb/verbatim、复杂引用、crossref、容量上限。工作台去除 import/export 后静态语法检查通过，389 个 HTML ID 无重复，3 个新增控件与构建门禁存在。新增 Playwright 主文件引用及文献 ZIP 字节核对、整工程撤销用例，尚未真实通过浏览器。浏览器 CI 47038278756、Pages CI 47038278692 均 failure；未完成完整 Node 构建、真实 TeX Live 2026 容器验收或生产上线。


### 参考文献关系分类审计

主站新增独立文献关系审计及分类筛选，汇总已导入 .bib 条目、TeX 类文件中的 bibitem 定义与常见单行字面引用，区分观察到重复定义、未发现字面定义、未发现字面引用、观察到定义与引用及状态未确定，按键统计定义数、引用数并定位代表性源码位置。独立引用索引最多扫描 8 Mi 字符及 10000 条记录，不与大量数学标签共用条目上限；文献库扫描沿用 8 Mi 字符和 10000 条上限。展示最多 200 个键；存在已知跳过文件、扫描截断、无法解析的文献条目或已识别的无效字面键时抑制缺失及未引用判断；发现 nocite 通配符时抑制未引用判断。改进已知逐字环境的结束行识别。该审计不是 TeX/Biber 执行，不解析动态命令、宏展开、外部文件、引用作用域、文献继承或实际参与编译的文件；部分复杂语法可能无法识别且不触发不完整提示，所有结论仅为观察到的字面关系，不得依据未引用提示删除文献。

实际回读索引 blob 6143040463ccc2f8fb34a08931a6c6b6da4ea5f2、文献模块 blob 5f0f079637148a7ad942ae118549293b124e59b2；隔离 JavaScript 使用断言替身执行新增 35 项断言通过。工作台静态语法检查通过，391 个 HTML ID 无重复，两个新增控件及构建门禁存在。新增 Playwright 分类、缺失键、重复键和通配符验收用例，未实际成功执行。

本机另以原创中文 CTeX+BibLaTeX/Biber 样例验证普通引用和 nocite 通配符两版，每版实际 XeLaTeX 三次、Biber 一次，均生成一页 PDF；使用 TeX Live 2025/dev/Debian，非 2026 完整发行版。文献库含 alpha、manual、unused，正文 cite alpha 与故意缺失的 missing，另 nocite manual。普通版 Biber 输出 alpha、manual 两条，并报告 missing 缺失；通配版输出全部三条。两版最终 LaTeX 日志均保留故意设置的 missing 未定义引用警告。对同一源码输入执行实际远端静态审计函数，普通版统计未发现定义 1、未发现引用 1、观察到定义与引用 2；通配版统计未发现定义 1、未发现引用 0、观察到定义与引用 2、未确定 1。与本次受控编译的关键行为一致，不证明任意文档语义一致，未进行 PDF 逐页视觉检查或完整 Node 构建。

浏览器 CI 47039042341 与 Pages CI 47039042374 均 failure；未完成真实浏览器、TeX Live 2026 原生全量验收或生产部署。

### PDF 出版质检模块归并

原 `native_visual.py` 及 `test_native_visual.py` 的实现和全部测试分别归入 `native_pdf_audit.py`、`test_native_pdf_audit.py`。历史记录中的旧路径指归并前版本，仍可通过 Git 历史追溯。固定 72 DPI 逐页像素摘要与 Poppler 字体、文本、页数预检保持独立判据；两者均不能替代出版级人工校样。Docker 原生镜像与 CI 已改用归并后的入口，未删除历史实编证据 JSON。


## 可选 SymPy 符号计算（私有可信操作者）

复用 `native_service.py` 的同源 HTTPS 认证网关，不向公开 Pages 暴露计算服务。Linux 管理员在私有服务的专用虚拟环境中安装 `sympy==1.14.0`（BSD 许可，见 https://github.com/sympy/sympy），执行 `python test_symbolic_worker.py`，然后按原有私有原生服务启动方式增加 `--enable-symbolic`。页面使用现有私有服务令牌，可手动或经明确授权自动规划计算。仅发送计算 JSON，不传模型密钥或完整文档。工作进程限制 512 MiB 地址空间、8 秒 CPU、15 秒网关超时，每次最多一个符号任务。只解析白名单数学语法，不执行任意 Python；这不是面向公众的多租户沙箱。关闭开关或未安装依赖时仍保留原有本机精确计算。定义域、收敛性、数学证明正确性需要单独审核。自动规划最多4项，另消耗一次模型请求。


## 可选 NumPy / SciPy 数值计算

沿用 `--enable-symbolic` 私有可信操作者服务开关与令牌。另在专用虚拟环境安装 `numpy==2.3.5 scipy==1.17.0`，运行 `python test_scientific_worker.py` 后重启服务。计算端只接收有限数值矩阵、向量及区间，不接收可执行代码；限制单个进程 CPU 8 秒、地址空间 768 MiB、单线程 BLAS 和网关 15 秒超时，与 SymPy 共用并发锁。数值结果不是严格数学证明，采样积分没有认证误差界。公开 Pages 不自动获得这些依赖。

新增 `linear_ode`（一阶常系数标量初值问题，2–41个采样点，时间跨度≤100，指数增长尺度≤10）、`quadratic_minimum`（闭区间严格凸二次函数最小值）、`descriptive_statistics`（2–256个样本的均值、中位数、样本方差与极值）。浏览器分别使用解析解、驻点/端点公式和独立复算核对结果，不相容结果进入既有失败恢复机制；不增加核验所需的模型 API 请求。这里只支持上述有界任务，不支持任意微分方程、任意目标函数或统计推断。部署须更新私有服务工作进程并通过 `test_scientific_worker.py`，不能仅更新 Pages 前端。


## 可选 Matplotlib 科研绘图

在同一私有计算虚拟环境安装 `matplotlib==3.10.8`，运行 `python test_plot_worker.py` 后重启私有服务。统一 scientific 工具支持 `plot_function` 和 `plot_surface`（白名单数学表达式、有限区间）。使用 Agg 非交互渲染，二维801点、三维41×41网格，单次 PNG 不超过512 KiB，限制CPU、内存和并发；不执行模型生成的 Python 程序。浏览器验证图像尺寸及签名，移除 base64 后只把计算记录交给模型，真实 PNG 随出版工程保留。有限采样无法证明函数连续性或精确重建曲面。


## 原生 Office 三件套（私有专业服务）

不经过 PDF 或 LaTeX 中间稿：自然语言明确要求 Word、Excel、PowerPoint 或“Office 三件套”时，出版工作台复用现有资料提取和计算记录，请求模型返回结构化文稿规范，经同源私有专业服务的 `office` 操作生成可编辑 DOCX、XLSX、PPTX。也可从“Office 输出”选项显式选择格式。三件套全部生成成功后才显示本次文件及 ZIP 下载，不替换当前 TeX 工程。既有 PDF + Word 配套 Pandoc 路径保持独立；原生 Office 与 PDF 的联合交付暂不支持。

管理员在原有私有服务虚拟环境安装已测试版本：

```sh
python -m pip install python-docx==1.2.0 openpyxl==3.1.5 python-pptx==1.0.2
python test_office_worker.py
```

更新 `office_worker.py` 与 `professional_worker.py`，按已有同源 HTTPS、令牌及可信操作者部署方式重启 `native_service.py`（启用 `--enable-professional`）。不得把私有服务令牌嵌入公开前端。仅将模型生成的有界 JSON 文稿发送至私有服务，不传模型密钥。每份文稿最多12万字符、UTF-8 350000字节，单文件8 MiB，独立子进程超时45秒。现有专业服务并发锁及资源限制仍适用。

DOCX 支持中文标题、段落、节标题与基本表格；公式暂为纯文本，不是 OMML。XLSX 支持1–6张工作表，每表2–200行、1–20列，原生数值及限定的 SUM、AVERAGE、MIN、MAX、COUNT 公式（仅引用本表前面行，普通文本不会执行为公式），不保证公式缓存或重算结果。PPTX 支持16:9可编辑文本型演示文稿，1–30页，每页标题及1–5条要点，尚无图表、母版编辑或原生数学公式。三类文件通过生成库重新读取，禁止执行任意模型代码、宏或外部网络公式。未完成 Office 客户端兼容性、数学真实性、视觉质量及生产环境端到端验收。


### Office 本机生成与独立质检升级

上述私有 Office 路径仍保留；新版工作台优先调用本机 `latex-ai-office-local.js`，使用项目既有 fflate 压缩库与固定 Open XML 结构生成 DOCX、XLSX，无需为这两个格式配置私有服务令牌。PPTX 及含 PPTX 的组合仍需私有服务；独立 OCR、科学计算等可选工具仍按原授权要求运行。无新的运行时网络依赖。Word 新增有界 OMML 分式、幂、下标、根式与组合结构，以及可更新目录字段、页眉页脚、页码、两种基础主题；目录和页码需要客户端更新。不是任意 LaTeX 转 OMML。Excel 新增 PRODUCT、MEDIAN、STDEV、VAR 等限定公式、数值缓存、单表一张可编辑折线图或柱状图（引用同表有效数据）。不执行任意公式，不支持完整透视表。PPTX 私有引擎新增可编辑柱状/折线图、两种主题与有图时的固定双栏布局，嵌入数据拒绝公式和外部超链接标签，尚非任意智能母版或数学公式排版。

构建门禁增加 `node scripts/test-rh-office-local.mjs`，包含真实 fflate 往返；另提供独立固定样例验收（从仓库根目录运行，需安装 LibreOffice、Poppler、Node 依赖和上述 Python Office 库）：

```sh
python cloudflare-rh/latex-workbench/test_office_render.py
```

该命令生成固定样例、独立重新读取 OMML、图表与文件，分别渲染三种格式为 PDF，检查页数，重新保存 XLSX 并核对三项统计结果。使用临时目录和独立 LibreOffice profile，不读取用户文档、不提供公开转换接口、不自动回传资料、不声称一般视觉终审。开发环境实测回读 GitHub blob 4c9d4011196359020845915169a5fce2e660cfb8 输出的14,684字节 OOXML部件 JSON（FNV32 4137590451），经 Python ZIP 封装后由 python-docx/openpyxl 重读；实际 LibreOffice Writer、Calc 渲染分别1页、2页，重算中位数、样本方差、样本标准差为4、4、2。Excel 图表位于另一打印页。实际回读 PPTX 生成函数和辅助函数共4,396字节（FNV32 3273174688，blob 6d8a5384eaeb1d51a86aa49d79937386b80b0747），python-pptx 生成并重读2页和2张原生图表、拒绝3种不安全图表标签；LibreOffice Impress 渲染2页。上述为固定样例，未在本环境执行 fflate 实际打包或整套新增验收命令；未完成公开部署或任意文档逐页视觉优化。


### Office 三件套全浏览器生成与 LaTeX→OMML（实验）

新版工作台将 DOCX、XLSX、PPTX 三种原生生成均路由至本机，不再为基础 Office 创作强制配置私有服务或令牌。模型 API 负责结构化文稿，浏览器负责固定 OOXML 结构、转义、fflate 封装和逐字节重读验证。PPTX 采用宽屏固定母版、学术/商务主题、可编辑文本、图文双栏与原生折线/柱状图；图表复用 Excel 生成器建立内部工作簿。私有专业服务仍保留原兼容接口；独立 OCR、私有数理工具和既有 PDF+Word Pandoc 路径仍有独立依赖。未完成任意高级母版、全面自适应布局或 Office 客户端兼容性验收。

Word equation 块可选结构化 math 或 latex（互斥）。后者复用已锁定的 KaTeX，以 MathML 经浏览器 DOMParser 转换成 OMML，允许分式、上下标、根式、极限、重音、常见数学字体及有界矩阵。输入最多4000字符，MathML 最多20万字符，转换深度24、节点预算800；拒绝宏定义、外部资源、任意 XML 及不支持的数学结构，不将转换失败的公式悄悄变成文本或截图。此为常见 LaTeX 数学子集，非任意 TeX 文档转换器，不保证数学样式、编号及版式完全一致。

构建门禁增加 `scripts/test-rh-office-math.mjs`，本机 Office 回归扩展到三种格式，独立固定样例渲染脚本改为使用本机 PPTX 样例，保留私有引擎回归。开发环境回读实际远端模块后，57 条 Office 断言（压缩接口替身）及30条数学转换断言（MathML 节点替身和 KaTeX 输出样例）通过；未执行项目锁定版本的 fflate 实际打包、完整浏览器转换、当前本机 PPTX LibreOffice 渲染或完整 Node 构建。最新浏览器验收 47110065928 与 Pages 部署 47110066184 均失败，作业步骤缺失，日志返回 404 BlobNotFound；不降低部署门禁，不确认生产上线。固定样例渲染成功不等于任意文档逐页视觉终审。


### 科研统计、原生透视、智能版式与视觉试修

浏览器 XLSX 生成新增根字段 `analyses`（source/name/task），对原始工作表进行完整数值样本的描述统计（线性插值四分位数、样本方差、标准误）、Pearson 相关、样本协方差、含截距一元 OLS、最多三因素的静态分组汇总。所有数值由固定本机代码复算，拒绝缺失值、公式对象和不合法样本，不自动删行；统计输出为独立结果表，不自动随源数据刷新，不提供显著性检验或因果结论。根字段 `pivots`（source/name/row/value/aggregation）另生成真正的原生透视定义、缓存记录、工作簿关系和预计算汇总：单文本行字段、单数值度量，sum/mean/count，最多3张透视表、源/结果总计6表。只接收同质非空原始列，无外部连接；多字段原生透视、切片器和 Microsoft Excel 交互刷新尚未验收。

PPTX 每页新增 layout（auto/standard/two-column/focus/chart），自动依据要点数量、图表选择版式。固定几何区域与保守字体容量估算，有限字号调整，超限拒绝而非删减文字。沿用现有学术/商务母版主题；不是任意智能母版或真实字体逐字测量。

独立视觉质检（受信任的本地生成文件，管理员/开发环境；不作为公共上传转换服务）：

```sh
python cloudflare-rh/latex-workbench/office_visual_audit.py sample.pptx --candidate-dir ./review
python cloudflare-rh/latex-workbench/test_office_advanced.py
```

需要 LibreOffice、PyMuPDF、python-pptx、openpyxl、Node 和仓库依赖。第一条也支持 DOCX/XLSX（只诊断），PPTX 可选文本框边缘风险试修。逐页真实 PDF 像素检查最多60页、8 MiB输入/30 MiB PDF；识别空白与边缘裁切风险，深色/高覆盖背景不参与候选验收。只平移靠近边缘的顶层未旋转文本框，不更改图表、图片或公式；重新渲染后，页数、尺寸、逐页去空白文本 SHA256 必须一致，覆盖率和边缘指标不得超限，至少一页边缘风险消除才保留独立候选。原稿不覆盖，候选仍需人工复核，像素指标不是内容完整性、遮挡或数学正确性证明。暂未接入网页自动渲染/修复链，也未实现 Word/Excel 自动改稿。

本轮62条专项断言通过（实际仓库 JS 模块，工作簿 XML 部件、统计值、版式规划及合成像素；非 fflate 全量构建）。回读实际工作簿生成模块 blob b4eb9f1ba590f169344d41acd174db87c1b3f61c 产生的10,378字节部件 JSON（FNV32 567691351），用 Python ZIP 封装；openpyxl 独立读取原生透视表及3条缓存记录，LibreOffice 重新保存后仍保留透视表、源 A1:B4 和总计8。独立视觉模块、CLI、Python 脚本经 Git Blob SHA 核对一致，实际构造单页 PPTX 边缘文本框，LibreOffice 渲染试修前后边缘像素占墨迹比例从3.33%降为0，覆盖率和渲染文本指纹一致，保留候选。尚未执行新增整套真实 fflate 验收脚本或生产浏览器验收。


### Office 交付结构核验与可审计清单

浏览器原生 DOCX、XLSX、PPTX 在封装前新增固定 OOXML 部件核验：内容类型、唯一主文档关系、内部目标路径、关系标识、孤立部件、外部关系及嵌入工作簿类型。封装后继续逐字节重读对照。用户可独立下载 `office-delivery.json` 或包含成果及清单的 ZIP；清单记录各文件 SHA-256、字节数、部件数、关系数、资料/计算待复核计数，不导出原始提示词、密钥、会话历史或计算私有输入。视觉、Office 客户端、数学内容未验收时显式标记 not-verified，不将结构验证冒充终审。

本轮实际回读仓库模块并执行 Office 本机专项84条、科研统计与视觉诊断专项62条断言，全部通过；原生透视工作簿固定样例的13个部件、8条关系通过结构核验。测试使用压缩与摘要替身，未运行锁定依赖的真实全量浏览器打包或新的 LibreOffice 渲染；完整构建及生产部署仍待验收。正式长期开发需求见 [RHMath 开发总需求](../../docs/RHMATH-REQUIREMENTS.zh-CN.md)。


### 独立视觉报告与网页交付清单关联

从仓库根目录对**受信任的本地生成文件**运行（需 LibreOffice、PyMuPDF、python-pptx 与 Node）：

```sh
python cloudflare-rh/latex-workbench/office_visual_audit.py document.pptx --candidate-dir ./review > office-visual.json
```

DOCX/XLSX 同样支持独立报告（无自动试修）。工具先读取最多8 MiB的原件字节快照，按实际渲染的同一快照计算 SHA-256；PPTX 通过有限边缘试修后才另存候选，报告记录候选字节数及摘要。网页成果区的“导入独立视觉报告（可选）”仅在本机读取 JSON，核对本次成果的格式、字节数、SHA-256、页数及像素指标，并将允许的字段合并到交付清单；其他版本报告被拒绝，重复导入同格式报告替换其记录，不保留候选绝对路径或任意附加字段。网页不上传原件、不要求额外 API Key，也不把外部报告视为经认证的视觉终审；候选文件本身未由网页读取或验收，原始成果不自动替换。该链路目前仍需要管理员或用户主动运行离线渲染与导入，尚不是网页自动调用 LibreOffice。

本轮按 [RHMath 长期开发需求](../../docs/RHMATH-REQUIREMENTS.zh-CN.md) 推进。80 条科研统计、版式与视觉报告断言通过（其中新增18条）；实际回读 Git Blob 0ea4acd778f2fa1dab647ed78d64b595539c6d24、1f67ade5f58f18819d684bc97780de3739e9785b、b3311590fbebd98df4964223af41a25386b746f0 三份脚本，逐一核对字节摘要后在本机执行真实 LibreOffice 渲染与试修：固定单页 PPTX 边缘墨迹比例由3.33%降为0%，原件未修改、候选独立摘要、渲染文本指纹一致；实际报告经仓库新版导入模块核验通过，仍标记来源未认证和视觉未独立终审。未运行包含全部前端依赖的完整高级验收脚本。最近可核实的构建/部署失败，日志接口返回404 BlobNotFound，不能认定生产已上线。


### 视觉试修候选身份核验及防碰撞

导入与当前原件匹配、且记录候选风险改善的 PPTX 视觉报告后，网页可选择本地候选 PPTX 核对实际字节数、ZIP 文件头及 SHA-256。只有匹配才将候选身份核验记录写入交付清单（byte-identity-only）；不核验候选的完整 OOXML 结构、内容或报告来源，不上传候选，不自动替换原件，不将候选纳入成果 ZIP。重新导入 PPTX 报告使旧候选核验结果失效；异步读取和摘要操作均检查当前报告及交付区有效性。拒绝边缘像素数超过总墨迹数的矛盾报告。

离线试修仅平移合格文本框，新增矩形重叠面积不得超过移动前；包含旋转对象或组合对象的页面保守跳过。仍须重新渲染、比较完整页数、页面尺寸、文本摘要及像素指标。矩形检测不是完整的遮挡或视觉质量证明。

本轮实际执行科研、版式及视觉专项92条断言（其中新增12条，摘要使用测试替身）；从前次本地快照重建最新版 Python 脚本并核对 Git Blob SHA 1a77025ead311ecc325ba651d90927737c3e53b0 一致，执行4项几何测试（含真实相邻文本框 PPTX，拒绝新增重叠），均通过。真实 LibreOffice 对固定单页 PPTX 再渲染，边缘墨迹比例3.33%降至0，原件和候选 SHA-256 与报告一致、文本指纹一致。真实候选核验已写入独立高级验收脚本，尚未执行整个脚本或完整前端构建；浏览器验收 47124716779 和 Pages 部署 47124717082 失败，日志仍不可获取（404 BlobNotFound）。不绕过构建门禁，不宣称生产已上线。


### 自然语言输出意图与多元科研分析

自动输出路由区分常见肯定与否定格式要求，避免“生成 Excel，不要生成 PDF”误触发混合交付阻断；兼容“Office 三件套”简短指令、明确排除某种 Office 格式以及用户显式选择。仍为有界规则识别，复杂歧义可通过输出下拉框指定；PDF 与 Excel/PPT 联合交付尚未实现。

Excel analyses 新增 multiple-regression（predictors 为2–5个不同原始数值列，y 为不同因变量列）与 anova-one-way（group 为文本组别列，value 为数值列）。多元 OLS 采用中心化、列归一化、两遍修正 Gram-Schmidt QR、三角求解及条件估计和残差正交复核；拒绝缺失数据、自由度不足、常量因变量及近共线设计。单因素 ANOVA 计算平方和、自由度、均方、F 与 η²，检查平方和分解，拒绝零组内方差；不提供 p 值或显著性结论，不自动认定模型假设成立。统计结果独立工作表，不自动刷新源数据。

本轮实际执行仓库模块的117条科研/视觉/版式断言与27条输出路由及模型规范断言，全部通过（XML部件、合成像素、摘要替身；未执行完整浏览器压缩）。另以本机 NumPy 2.3.5 lstsq 和 SciPy f_oneway 独立复算相同固定样本，回归截距1、系数2和-3、残差平方和4、F=13.5，与仓库计算在浮点精度内一致。最新可核实浏览器验收47125375039及Pages部署47125374837均失败；作业步骤缺失且日志404 BlobNotFound，本机无法解析 GitHub 域名，未完成完整构建或部署，未降低质量门禁。


### PDF 与原生 Office 同任务联合交付（实验）

新版工作台不再直接拒绝明确要求 PDF 与 Office 的联合任务。例如“根据资料生成 PDF 和 Office 三件套”，使用一次主模型结构化响应 `{project,office}`，分别复用原有 LaTeX 工程解析、静态预检及本机 DOCX/XLSX/PPTX 生成和结构核验。仅当全部请求的 Office 文件生成及清单核验成功，才进入 TeX 候选工程应用流程；沿用原工程替换授权、真实编译、有限纠错及 PDF 质检。联合请求与仅源码/禁止编译要求冲突时明确拒绝，暂不支持分阶段书稿模式联合生成。既有 PDF+Word Pandoc 转换仍可通过关闭“原生 Office”并启用配套转换使用；默认 PDF+Word 改为原生联合创作，不是精确格式转换。

本次成功实编的 PDF 交付记录绑定同任务 Office 字节与 SHA-256 清单，完整出版 ZIP 包含 document.pdf、project.zip、delivery.json、请求的 document.docx/xlsx/pptx、office-delivery.json，以及用户选择的日志（如有）。下载前复制并重新计算各 Office 成果摘要，与生成时的清单匹配，并核对当前编译快照未变化；总文件包64 MiB限制涵盖 Office 文件。候选取消或失效不会与其他任务的 PDF 混用；编译失败不会显示完整联合交付，当前版本也不单独交付该失败任务的 Office 部分。联合任务不使用历史 Office 下载缓存，不自动上传 Office 文件至独立服务。跨格式事实、数学内容与视觉一致性尚未独立验证；即使 TeX 自动纠错成功，Office 仍为原始联合模型文稿，两份清单明确标记待复核。

构建门禁增加 `scripts/test-rh-joint-publication.mjs`。本轮实际回读仓库模块执行37条联合出版断言、29条输出路由/规范断言，全部通过；工作台与构建脚本语法通过。专项测试采用模拟 Office 生成及 SHA-256 接口，未执行真实联合模型请求、完整 fflate 浏览器生成或 TeX 联合实编。最新可核实主站浏览器验收47129286783、Pages部署47129286629均失败，作业步骤为空，日志404 BlobNotFound；本机 GitHub 域名解析失败，尚未确认生产部署。不降低构建门禁。


### 联合出版失败时的 Office 部分成果保全

此前联合生成一旦 PDF 编译失败，已生成的 Office 文件无法独立下载。本轮在已应用的同任务工程编译失败（不可修复、未开启修复或已达两轮修复上限），以及已确认编译失败后非取消、非过期的修复异常时，新增部分交付区。复用同任务 Office 成果摘要核验，下载前复制及校验实际字节；单项可下载，或打包 rhmath-office-partial.zip 与 office-delivery.json。清单 jointPublication.pdfStatus 为 not-produced、partial 为 true；成功联合包为 produced、partial 为 false。部分包不包含 PDF，不绑定历史或后续任务 PDF。清单仍标记数学内容、视觉及跨格式一致性未独立验收。取消、工程或配置变化时不从过期任务补发成果；工程修改、新获授权任务或清空对话会清除旧部分交付，已移除按钮不能清除新任务成果。本功能不改变原 TeX 候选确认及质量门禁。

本轮执行47条联合清单与快照专项断言（含新增10条部分交付断言，使用模拟 Office 生成与摘要接口），另对实际提取的工作台函数执行15条模拟 DOM 交互断言；工作台 JS 语法通过。尚未执行真实浏览器或联合编译端到端测试。最近可核实 Pages 47129433493、浏览器 47129433410、原生 TeX Live 47129433399 均失败，作业步骤缺失且日志404 BlobNotFound；生产部署未确认，不降低构建门禁。

### 本机中文出版资源隔离启动（第73轮）

先在联网准备阶段完成 `docker compose build latex`、`docker compose --profile texlive pull texlive` 及 `bash stage-texlive-resource.sh /absolute/new-resource-directory`。断网后，设置 `RHMATH_TEXMF_ROOT` 为已准备目录下的 texmf-dist、`RHMATH_TEXLIVE_RELEASE_FILE` 为 release-texlive.txt，再运行 `bash start-local-publication.sh`。脚本只使用现有镜像（--no-build --pull never），检查实际资源容器仅连接 internal 网络、无宿主端口，前端共享该网络且仍仅绑定127.0.0.1:4173。启动后需等待健康检查，并在本机浏览器明确启用同源按需宏包服务；不是零服务纯浏览器离线，也不等于整个前端容器没有外网路由。须先完成资源准备和镜像转移；本轮未实现自动离线安装包或修复主站 WASM。新的 CI 将执行同一启动脚本，实际编译结果以工作流为准。

### 本机资源完整性转移（第84轮）

联网预置新增 resource-integrity.json：逐文件流式SHA-256覆盖默认及三个引擎实际索引选择的所有文件，包含相对路径、长度、路由摘要和发行标记字节身份。将整个预置目录（含清单）与既有镜像完整转移至离线机器，保留可信原始清单。启动脚本在不拉取、不构建镜像前执行全量复核；旧资源目录缺少清单时须在可信预置环境重新生成：`python3 -B resource_integrity.py write /absolute/texmf-dist /absolute/release-texlive.txt /absolute/resource-integrity.json`。也可使用 RHMATH_RESOURCE_MANIFEST 指定清单绝对路径。校验不提供签名、镜像打包或宿主不可变保证；未覆盖文档/源码和未被任何路由选中的同名文件。不能以此宣称纯浏览器离线编译。
