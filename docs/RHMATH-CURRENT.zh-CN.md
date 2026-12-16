# 弱水百宝箱 · 当前版本、统一入口与验收索引

> **品牌迁移（2026-12-09）**：网站对外统一为「弱水百宝箱（RUOSHUI TOOLBOX）」，标语「万千工具，一站即达。」；RHMath 保留为数学科研专业子品牌。新首页 `/`，开放数学 `/open-math.html`，综合目录 `/research-hub.html`。现有 `rhmath.pages.dev`、GitHub 仓库、`cloudflare-rh/`、`dist-rh/`、API、数据库、历史发布包与技术标识保持兼容。参见 [品牌与目录映射](BRAND.zh-CN.md)。源码整合不等于生产上线；以下旧名称和历史测试按原版本理解。

> 更新日期：2026-12-06。文档对应源码基线 [`3141f662906f376c49ee0430d92a4977e5653945`](https://github.com/jackxiang0329-source/ruoshui-website/commit/3141f662906f376c49ee0430d92a4977e5653945)。本次文档同步不改变算法、运行时、原始验收结果或生产状态。

## 2026-12-16 晚间验收增量（按提交绑定证据）

核查基线：[e13dfbd](https://github.com/jackxiang0329-source/ruoshui-website/commit/e13dfbd95d731c972427ec9e9cda4b6433c47a36)。本节更新现有唯一当前版本索引，不修改运行时、生产门禁或历史结果。

| 基线 | 实际证据 | 结论及边界 |
| --- | --- | --- |
| f583ab4 | [主站浏览器 #2467](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49822079365) | 科研复算旧版本字面量导致失败；组卷参考文件缺失及原生交接制品缺失；独立 SDK XeTeX 字体失败。 |
| 2c58cfe | [浏览器日志](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49824296060/job/153515397029) | 共享引擎版本修复后，实际数学/科研 Worker、任务依赖、批量及成果交接、HTML/PDF、TeX/ZIP、OOXML 下载、组卷接收同一参考 TXT 均通过；完整工作流随后被取消，XeLaTeX WASM 仍失败。 |
| ddb9df8 | [共享项目预检](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49825106056/job/153518025124)；[原生编译 #495](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49825105970/job/153517804178) | 共享项目预检成功；原生 pdfLaTeX、XeLaTeX、LuaLaTeX、中文 Biber、索引及 ctexbook/Fandol 均生成真实 PDF；原生专项不等同浏览器 WASM 或浏览器下载制品的独立原生验收。 |
| e13dfbd | [全站巡检 #962](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49825574622)；[个人工作台](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49825575029/job/153519701073) | 全站巡检成功；真实 Chromium 320/390/768px 布局、暗色、统一检索、模型非密钥配置、项目文件与批量执行通过。未执行物理手机验收。 |

当前阻塞：浏览器 XeTeX 字体初始化（退出码 3）；[直接 SDK 差分](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49822079365/job/153507696977) 的必需 XeLaTeX 探针失败，原生对照与普通 TeX 字体文件读取成功不代表 WASM 字体库读入成功。保留固定资源身份、真实编译及全部发布条件，不以回退到 pdfLaTeX 代替 XeLaTeX 通过。最新 [完整浏览器 #2470](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49825575029) 尚在执行，[生产 #1440](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49825575012) 尚待执行；未确认上线，未核验当前生产凭据。

调度约束：连续 main push 会取消过时的独立主站验收；生产可复用验收仍隔离运行。此次只更新本索引，不变更已通过测试的代码或并发策略；不将文档提交当作软件故障修复。优先保留正在运行的诊断，按实际结果继续定位字体内核与出版制品交接。

## 2026-12-16 主分支复核与生产门禁

审计起点为 [b228da9](https://github.com/jackxiang0329-source/ruoshui-website/commit/b228da96a1430f4d28883fdde04ff3230595f6e2)（研究同源去重及历史编号映射）；该提交查询时无 Push CI 记录。以下均标明实际验收基线，不继承为新提交的全量通过结论。

- 合并 [#197](https://github.com/jackxiang0329-source/ruoshui-website/pull/197) 的 [037f83f](https://github.com/jackxiang0329-source/ruoshui-website/commit/037f83f443899848406674601fc57354119e0ac8)：独立科研、独立数学、阶段式 LaTeX、PostgreSQL、网络实验室和全站巡检成功；[主站浏览器](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49789750193) 与 [生产发布](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49789750549) 失败，deploy 跳过。
- [b502d93 的真实浏览器 UI](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49791126448) 成功。随后 [ac551e6 的发布流水线](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49793646360) 已通过 full-site、个人工作台、轻量科研、短链浏览器、共享项目/模型等预检；截至核查 browser 已失败，其余任务仍在运行。不能视作最新版发布。
- [真实编译日志](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49793646360/job/153408383359)：XeLaTeX 多个生命周期探针仍出现 internal error; cannot read font names，PDF 生成失败。[直接 SDK 差分](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49789750549/job/153395146530) 显示 TFM 例通过而 OTF/TTF 例失败，部分本地字体可读取并计算 MD5；故不能简单归因于前端或文件不存在。保留实际 PDF、字体及原生出版断言，不静默更换引擎。
- [生产配置只读预检](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/49789750148/job/153393989359) 在有效账户/只读令牌/目标数据库 UUID 校验阶段退出；未完成生产配置核验。管理员按 CI 的 CF_ACCOUNT、CF_READ_TOKEN、EXPECTED_DB 对应配置核对，不在仓库或日志粘贴凭据。
- [e63ec6c](https://github.com/jackxiang0329-source/ruoshui-website/commit/e63ec6c13d9d6087dbbda873e248cd8d9da5a986) 修复输入配置诊断：仅列无效字段的固定名称，拒绝非字符串、异常长度与换行，不输出原值，不增加权限，不绕过门禁。[c12f145](https://github.com/jackxiang0329-source/ruoshui-website/commit/c12f1452601908308e2325f80cf8ea587313d1e6) 增加回归。修改后的实际模块体在 JS 隔离环境执行 10 个定向用例（模拟 fetch/timeout）：9 类无效输入零请求，1 类有效输入仅两次 GET。完整 Node 测试、实际构建、移动端及生产配置仍需对应新提交的 CI；未访问 Cloudflare 生产账户。此变更只改善故障定位，不解决字体内核或配置缺失本身。

优先顺序：生产配置合法化与 XeLaTeX 底层字体初始化；随后复核共享项目与组卷真实浏览器失败原因、实际下载及原生编译交接。保持三站隔离、既有路由、默认关闭的候选内核及所有发布门禁。

## 2026-12-09 主分支复核

基线 [`cf1810d`](https://github.com/jackxiang0329-source/ruoshui-website/commit/cf1810dd4dfb395c6cc52cbf1d4752674aaade44) 已合并统一 BusyTeX 默认内核及资源故障隔离。以下为该基线的实际 GitHub Actions 结果，而非当前候选的测试结论：

- [完整站点及主站浏览器](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47858947893)：完整构建和12项前置检查成功；独立引擎生命周期、直接SDK字体差异、真实PDF及项目浏览器验收失败。
- [独立科研](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47858948260)、[阶段式LaTeX](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47858947820)、[中文WASM overlay](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47858947889) 成功；不替代主站完整浏览器验收。
- [原生TeX Live](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47858948198)：Actual native result ZIP SyncTeX query mode 失败。
- [生产发布](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47858948091)：构建成功、浏览器失败、deploy 跳过；不能宣称最新版上线或生产 R2 已启用。旧令牌问题不作为此次失败原因。

本轮候选修复全平台同一入口重复别名的最佳匹配、重复关键词、异常条目以及受限链接解析；沿用原目录、路由及发布门禁。新增回归须通过实际 CI，未改动生产或模型仓库。

## 一、源码合并记录

| PR | 合并提交 | 范围 |
| --- | --- | --- |
| [#2](https://github.com/jackxiang0329-source/ruoshui-website/pull/2) | [356afea](https://github.com/jackxiang0329-source/ruoshui-website/commit/356afea281d81afcaac562bc5d16759306593131) | 综合科研阶段成果 |
| [#3](https://github.com/jackxiang0329-source/ruoshui-website/pull/3) | [de5e1a0](https://github.com/jackxiang0329-source/ruoshui-website/commit/de5e1a01fa744c333ed0c4afb825e58128d489d5) | 统一目录、检索、导航与生成器 |
| [#4](https://github.com/jackxiang0329-source/ruoshui-website/pull/4) | [1c2217e](https://github.com/jackxiang0329-source/ruoshui-website/commit/1c2217e438ca7cd2aa72c61e873f55373345996b) | 六模块同页工作台、54 个新增控件前缀隔离、独立科研生成器一致性修复 |
| [#5](https://github.com/jackxiang0329-source/ruoshui-website/pull/5) | [d3f69cc](https://github.com/jackxiang0329-source/ruoshui-website/commit/d3f69cc311892e350af94ccaf86bc93eb6fa86f7) | 精简至994个文件、模块注册、故障隔离及完整科研回归 |

| [#6](https://github.com/jackxiang0329-source/ruoshui-website/pull/6) | [9471946](https://github.com/jackxiang0329-source/ruoshui-website/commit/947194624b6f89a2f5a8840a608ed68a36189dcf) | 主站构建20处重复执行逻辑归并，保留命令参数及顺序 |

| [#7](https://github.com/jackxiang0329-source/ruoshui-website/pull/7) | [3141f66](https://github.com/jackxiang0329-source/ruoshui-website/commit/3141f662906f376c49ee0430d92a4977e5653945) | 可选工具路由、目录、独立导航与发布契约统一 |

六个 PR 均已合并。按用户要求先合并源码后持续验收；不将源码合并等同于全量通过或生产发布。

## 二、统一平台入口

目标域名为 https://rhmath.pages.dev；以下为源码路由，不保证最新版已经上线。

| 功能 | 路由 | 执行方式 |
| --- | --- | --- |
| 百宝箱首页 | `/` | 九大分类、快捷搜索 |
| 全功能目录 | `/research-hub.html` | 统一索引、浏览器内检索 |
| 科研计算 | `/latex.html#rhResearchConsole` | 浏览器 Worker，专业任务交接本机 |
| 专业数学 | `/latex.html#rhMathConsole` | 原数学引擎 |
| AI 与 Office | `/latex.html#rhPublication` | 原出版逻辑，模型请求需授权 |
| LaTeX 编辑与预览 | `/latex.html#rhEditor` | 原编辑器与双引擎，存在实编阻塞 |
| 文献证据 | `/latex.html#rhEvidence` | 原综述核心，人工筛选及来源追踪 |
| 科研测量 | `/latex.html#rhMeasurement` | 原量纲及一阶不确定度核心 |
| 轻量计算 | `/research-compute.html` | 同一科研控制器，不加载出版引擎 |
| 独立文献与测量 | `/research-review.html`、`/research-measurement.html` | 保留历史入口 |
| 开放数学与 Lean | `/open-math.html`、`/open-math/problems/`、`/open-math/local/` | 25 个登记页面，独立验证通道 |
| 本机专业实验室 | `http://127.0.0.1:8765/` | 启动可信服务并显式交接 |

现有目录：90 项浏览器计算、162 项专业算法、13 学科、40 套流程、25 个开放数学登记页面。目录规模不等于独立算法简单相加，也不证明全部专业软件、GPU/HPC 或生产服务均可用。远端源码静态核对有 549 个唯一 DOM 标识。六模块同页复用，不等于共享项目数据、文件、模型配置或密钥已经完成；独立入口及历史链接保留。文献与测量仍分别保存/导出。三站生产部署继续独立。

## 三、真实验收与当前阻塞

| 项目 | 证据与状态 |
| --- | --- |
| PR #2 专业全量执行 | [47611427802](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47611427802)：162/162 专业算法、40/40 工作流、41 套 Python 测试、77 项 JS 测试通过；对象为历史 head `2f2a2ec`，不是对当前 UI 的全量证明。 |
| 历史 main 独立科研 | [47617775461](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775461)：成功。 |
| 历史独立数学 | [47615909477](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47615909477)：上一合并基线成功；最新合并未见单独数学运行。 |
| 历史 main 浏览器 | [47617775539](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775539)：七项 preflight 成功；`scripts/test-rhmath-research-hub.mjs:19` 检索排序断言失败（实际 /b,/a；预期 /a,/b），构建阻断，未进入完整浏览器编译，full-site 跳过。 |
| 上次原生 TeX Live | [47617775578](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775578)：Actual native result ZIP SyncTeX query mode 失败，Docker 子进程非零退出。 |
| 候选浏览器引擎 | [47615191099](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47615191099)：独立诊断分支；候选 XeLaTeX、SyncTeX、双引擎 BibTeX、中文 pdfLaTeX（PDF 58180 字节）实测通过，ctexbook.cls 缺失阻断后续验收。候选修复未纳入 main。 |
| 历史部署 | [47617775517](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775517)：Build and validate website 阶段失败，未发布；此前 [47615470004](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47615470004) 明确缺少 CLOUDFLARE_API_TOKEN。 |

PR #5 最终代码 `f0d73b0` 已通过真实移动端测量、文献项目创建及下载，独立页面与故障隔离专项、九项前置检查和完整主站构建（[47620238032](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47620238032)）。专业科研 [47620237853](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47620237853) 实测 162/162 算法、40/40 工作流、90/90 浏览器计算、41 套 Python 与77项 JS 通过；专业算法耗时 P95 1.047 秒、最大 2.64 秒，工作流 P95 1.409 秒、最大 1.998 秒（CI 环境，不代表生产性能）。独立数学和科研回归均通过。旧 XeLaTeX 字体读取失败仍阻断完整浏览器，未改动该引擎，不能宣称全面通过。合并后部署 [47620583265](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47620583265) 已通过构建但在生产授权步骤明确缺少 CLOUDFLARE_API_TOKEN，尚未上线。不能把新增测试代码、目录、模拟环境、候选结果或源码合并当作真实端到端验收。CPU 计时不等于生产性能；GPU/HPC、真实模型 API、完整中文书稿、共享项目数据及物理手机验收仍需分别核验。

## 四、构建与部署

```sh
pnpm install --frozen-lockfile
node scripts/build-rh-latex.mjs --check-only
node scripts/build-rh.mjs
```

目录变更后同步生成：`node scripts/rhmath-research-compute.mjs --write`、`node scripts/rhmath-research-hub.mjs --write`。不删除验收断言以掩盖故障。

生产仅使用既有 rhmath Pages 项目与 main，产物 `dist-rh/`。公开 GitHub 仓库不提供 Cloudflare 发布授权。管理员需配置 Actions Secrets 中的 CLOUDFLARE_API_TOKEN 和正确账号 ID（可用同名变量）；不提交或打印令牌。先解决构建、实际验收及目标项目授权，再核对上线地址与 open-math-release.json 的 revision。旧 v3.3.0 ZIP 是历史发布包，不包含最新全部改动。

## 五、统一文档目录

- [README.md](../README.md)：现行说明
- [cloudflare-rh/latex-workbench/PROFESSIONAL.md](../cloudflare-rh/latex-workbench/PROFESSIONAL.md)：现行说明
- [cloudflare-rh/latex-workbench/README.md](../cloudflare-rh/latex-workbench/README.md)：现行说明
- [cloudflare-rh/lean-runner/BATCH.md](../cloudflare-rh/lean-runner/BATCH.md)：现行说明
- [docs/DEPLOY.zh-CN.md](DEPLOY.zh-CN.md)：现行说明
- [docs/RHMATH-REQUIREMENTS.zh-CN.md](RHMATH-REQUIREMENTS.zh-CN.md)：现行说明
- [docs/rhmath-research-workbench.md](rhmath-research-workbench.md)：现行说明

- [历史验收档案合卷](rhmath-verification-archive.zh-CN.md)：原13份文档逐份保留原始正文、Git blob 和固定提交永久链接。

本索引记录此前全量文档同步范围，后续按统一命名及合卷规范维护；原始 JSON 审计证据、第三方许可、上游来源及依赖清单保持原样。

## 六、精简与命名约定（已合并）

- RHMath 新增科研文件统一使用 `rhmath-<领域>-<职责>`（JavaScript/CLI 用 kebab-case；Python 可导入模块保留 snake_case）。既有 `rh-` 发布工具、`latex-` 工作台模块保留兼容名称，不做无必要的全仓改名。
- 当前生成器 `scripts/rhmath-research-compute.mjs --write` 同步一体化工作台嵌入模块及独立科研页，独立文献/测量源码为唯一编辑来源。已有路由、Worker、Python 引擎及权限边界保留。
- 回归合并到 `scripts/test-rhmath-research-compute.mjs`，保留原全部断言；构建与静态校验共用发布文件清单，避免重复维护。历史证据归档合卷，原始 JSON 和第三方许可、旧下载包及来源保持不变。
- 本批专项回归及真实浏览器模块隔离均通过，已合并 main；不声称生产性能提升或所有运行时兼容性均通过。旧文档的 main 分支路径不再保留，归档内提供合并前固定提交链接。

### 模块独立维护约定

- 统一浏览器打包入口：`scripts/verify-rh-latex-dist.mjs` 的 `RHMATH_BROWSER_MODULES` 与 `browserBuildOptions`。保留六个原入口、输出路径、esbuild 参数和独立 Worker，不将所有计算逻辑合为大文件。
- 可选内嵌工具：`scripts/rhmath-research-compute.mjs` 的 `INTEGRATED_TOOLS`。新增工具时登记 kind、root、prefix、title、nav、scripts、aliases；独立 HTML/核心/控制器采用 `research-<kind>.html`、`research-<kind>-core.js`、`research-<kind>.js`。有历史兼容名称时使用显式 alias，不重复源码。根标识与发布路径必须唯一。
- 暂停某个可选工具的综合页嵌入，只将对应 enabled 设为 false 后运行 `node scripts/rhmath-research-compute.mjs --write`；导航、区块及脚本同时更新，独立页面与相关发布资源仍保留。彻底移除工具须另外检查公共链接、数据格式、项目依赖和历史文件，不自动删除用户数据。
- 控制器在各自根节点内查找控件、持有私有状态；缺失资源只停用所属模块，不触碰其他模块。保持原 URL、权限、独立数学/科研 Worker、编译会话与本机引擎的执行边界。不得为追求文件数而合并不同安全域或重型计算引擎。
- 修改后运行 `node scripts/test-rhmath-research-compute.mjs`、`node scripts/test-rhmath-research-hub.mjs`、`node scripts/test-rh-latex-dist.mjs`、`node scripts/build-rh-latex.mjs --check-only`；进一步运行完整构建、真实浏览器及科研全目录验收。DOM 适配器测试不等同于真实浏览器。模块关闭回归检查其他模块、科研计算区和独立资源不变。
- 候选分支前一版 `9a11501`：九项预检、完整主站构建、科研专业引擎和轻量科研 UI 通过；真实移动端同页测量和文献项目通过。完整浏览器仍因既有 XeLaTeX 字体名称读取故障（退出码 3）失败，见 [47619187307](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47619187307) 与 [47619187236](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47619187236)。最终版专项验证已通过，证据见第三节。

### 构建精简后续记录

PR #6 实际合并至 main，改动仅限 `scripts/build-rh.mjs`：20处子进程调用统一执行，6825 到 5019 字符，原命令参数、顺序、失败退出语义保持。九项前置检查、完整主站构建及真实模块隔离专项通过，见 [47620800280](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47620800280)。合并后部署 [47621037312](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47621037312) 实际构建完成，但缺少 CLOUDFLARE_API_TOKEN，未发布。PR #7 已合并：注册表驱动目录、独立导航及发布检查；停用嵌入回落独立入口，不改变公开路径。

PR #7 的 [47621201666](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47621201666) 九项预检、全站构建、真实浏览器模块隔离通过；[47621201764](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47621201764) 专业科研实测162/162、40/40、90/90、41套Python、77项JS通过；[47621201783](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47621201783) 独立数学通过。专业算法P95 1.078秒、最大2.607秒，工作流P95 1.429秒、最大2.059秒（CI环境，不等同生产性能）。旧XeLaTeX退出码3仍阻断完整编译。PR #8 为新候选，归并KaTeX/PDF.js十项发布资源映射，并让轻量浏览器验收读取实际页面脚本依赖、检查真实搜索及HTTP失败资源；尚未完成新候选验收。
