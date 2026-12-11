# 三千弱水 · 弱水百宝箱与其他站点部署手册

> **品牌迁移（2026-12-09）**：网站对外统一为「弱水百宝箱（RUOSHUI TOOLBOX）」，标语「万千工具，一站即达。」；RHMath 保留为数学科研专业子品牌。新首页 `/`，开放数学 `/open-math.html`，综合目录 `/research-hub.html`。现有 `rhmath.pages.dev`、GitHub 仓库、`cloudflare-rh/`、`dist-rh/`、API、数据库、历史发布包与技术标识保持兼容。参见 [品牌与目录映射](BRAND.zh-CN.md)。源码整合不等于生产上线；以下旧名称和历史测试按原版本理解。

> **当前版本同步（2026-12-06）**：2026-12-06 源码基线 `1c2217e`，PR #2、#3、#4 已合并。统一目录 `/research-hub.html`，一体化工作台 `/latex.html`：科研计算、专业数学、AI 与 Office、LaTeX、文献证据、测量六模块同页；90 项浏览器计算、162 项专业算法、13 学科、40 套流程、25 个开放数学登记页面。保留独立入口与开放数学/Lean，跨模块项目数据和模型配置尚未完全统一。 最新 main 独立科研回归通过；主站构建因全平台搜索排序断言失败而阻断，原生编译 SyncTeX 查询验收失败；最新部署在构建阶段失败，此前部署明确缺少 `CLOUDFLARE_API_TOKEN`。候选 XeLaTeX 修复仍在诊断分支。源码合并不代表完整验收或生产发布成功。 固定 main 提交后执行 `pnpm install --frozen-lockfile`、`node scripts/build-rh-latex.mjs --check-only`、`node scripts/build-rh.mjs`。生产须通过构建、真实验收、既有 rhmath 项目授权和安全门禁；Actions Secrets 恢复 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`（后者也可用同名变量）。不要提交令牌，不重建项目。核对 `open-math-release.json` 的 revision，旧版本号不能证明最新上线。 详见[统一版本与验收索引](../docs/RHMATH-CURRENT.zh-CN.md)。以下历史测试按原验证对象理解。

[返回项目总览](../README.md)

本手册统一维护数学难题观测站、书房与私人 AI 对话、独立对话部署及聊天记录格式。当前仓库根目录即源码目录；历史外层发布包中的 source/ 指同一源码根目录。历史部署方案仅用于旧站迁移，不覆盖正在运行的站点。

## 目录

- [弱水百宝箱 rhmath](#数学难题观测站-rhmath)
- [书房与私人 AI 对话 sqrs](#书房与私人-ai-对话-sqrs)
- [独立 AI 对话部署（非 sqrs 私人对话）](#独立-ai-对话部署非-sqrs-私人对话)
- [旧版书房合并方式（仅迁移时参考）](#旧版书房合并方式仅迁移时参考)
- [聊天记录 ZIP 导入导出技术规范](#聊天记录-zip-导入导出技术规范)
- [上游 chat-demo 使用及开发参考](#上游-chat-demo-使用及开发参考)

## 数学难题观测站 rhmath

数据库与安全专项开始执行，见 [数据库与安全规范](RUOSHUI-SECURITY.zh-CN.md)。生产迁移仍需核对既有 DB 绑定、备份并通过实际验收。

此历史章节锚点保留，现对外品牌为弱水百宝箱；发布清单 homepage 为 `ruoshui-toolbox`，部署仍以既有 rhmath 项目为唯一目标。

历史发布包：**v3.3.0**（2026-11-25）；最新 main 源码另见版本索引，尚未确认生产上线。正式站点：https://rhmath.pages.dev/ 。生产分支 `main`。数学爱好者交流群：1098718508。

### 下载与部署

- [Windows 完整部署包](../releases/rhmath-local-v3.3.0.zip)：解压后安装 Node.js 22 LTS，双击 `START-LOCAL.cmd` 本地预览，双击 `DEPLOY-RHMATH.cmd` 更新现有 rhmath Pages 项目；`COLLECT-INDEPENDENT.cmd` 用于已有 Lean Git 仓库的本地统计。
- [Cloudflare Pages 直接上传包](../releases/rhmath-pages-v3.3.0.zip)：登录 Cloudflare 控制台，选择本人账户下已存在的 rhmath，创建生产部署后上传 ZIP。无需重新创建域名或项目。
- 从源码部署：根目录运行 `node scripts/build-rh.mjs`，再执行 `npx --yes wrangler@4 pages deploy dist-rh --project-name rhmath --branch main`；也可双击 `scripts/deploy/deploy-rh.cmd`。独立工程位于 `cloudflare-rh/`。

GitHub Actions 工作流 `.github/workflows/deploy-rh-observatory.yml` 需有效的 Cloudflare 账户 ID、Pages Edit API Token（GitHub Secrets）及可用 runner。最终上线状态以 Cloudflare 和 https://rhmath.pages.dev/api/health 的实际响应为准。不要覆盖 sqrs 或其他项目。

### 版本与历史

- v3.3.0：山东大学李嘉旻、刘建亚 2026-11-13 条件性哥德巴赫证明专题；新增论文入口、GRH(N) 与谱假设 S/R 证据卡、定理 1.1/1.2、五步证明路线、1+1.9 历史研究和待解任务。50 项研究资料；不将条件性结论视为已解决。原文：https://mrc.sdu.edu.cn/info/1018/2193.htm 。源码提交 498900647ec75faf345e32c28cc26da469a291be。
- v3.2.0：杨–米尔斯存在性与质量间隙分开记录、Navier–Stokes A/B/C/D、独立扫描报告与 GitHub PR Diff。
- v3.1.0：数学爱好者交流群名称与八大难题资料索引，独立源码样本。
- v3.0.0：双源前沿、工程分析、Mathlib 基准、导入竞赛数据。
- v2.2.0 及此前：视觉重构、数学难题专题、自动刷新、研究工作台及初期部署工程。

为减少主分支重复文件，旧 ZIP、旧单页发布副本和过时的发布说明已从当前目录移除。完整历史仍在 Git 中，[清理前的固定提交](https://github.com/jackxiang0329-source/ruoshui-website/tree/7c2aa79805f3f120c9d2c488da216250be824dc9) 可用于下载旧包或查阅旧说明。此后发布包仅保留当前完整包和 Pages 直传包，不重复积累历史版本。

### RHMath 在线 LaTeX 工作台（开发增量）

入口：`/latex.html`，研究站导航直接进入。复用已锁定的 Siglum/BusyTeX 引擎、中文 CJK 字体准备及 Markdown 转 LaTeX 版式；源码与附件仅在浏览器内处理。支持 pdfLaTeX、XeLaTeX、主文件与项目依赖、取消/超时、PDF 预览下载、生成源码和日志下载、手动保存本机草稿。首次加载依赖 Siglum 资源站；自定义字体、宏包、完整多轮参考文献处理及移动设备兼容性须实际验证。编译成功不代表数学证明正确。

源码构建前先运行 `pnpm install --frozen-lockfile`，再执行 `node scripts/build-rh.mjs`；构建使用现有固定版本运行时校验和 esbuild，将工作台及 worker 放入 `dist-rh/static/latex/`。生产工作流核对静态页面和运行时文件，但不等于真实浏览器 PDF 验收。旧 ZIP 不包含此开发增量。

主站工作台新增 ZIP 原始工程往返、UTF-8 子文件新建/编辑、文件/目录冲突检测、已知工程路径的日志行定位及临时资源失败重试。ZIP 压缩文件上限 22 MiB，解压文件总量上限 21 MiB，根目录主文件上限 1 MiB；不承诺加密 ZIP、ZIP64 或所有旧编码文件名兼容。重要数据请导出 ZIP。完整工程默认使用 IndexedDB 自动保存（正文、设置、附件及子文件未保存编辑草稿），页面加载尝试恢复。事务级版本比较拒绝不同标签页的陈旧覆盖；保存失败暂停自动保存并提示。突然关闭页面、浏览器配额、清除数据等情况下不保证落盘，不能代替 ZIP 备份。构建执行项目 ZIP 和诊断回归测试，不替代真实浏览器编译。

手机默认采用本地 PDF.js 单页 Canvas 渲染，支持前后翻页和缩放，保留原 PDF 下载。构建复用既有 PDF.js 固定依赖与资源目录，并补齐 Siglum 的浏览器哈希兼容映射。新增快照格式、版本冲突及 DOM 合约自测；真实 IndexedDB、真实 WASM PDF、移动浏览器尚需验收。

新增轻量源码编辑辅助：行列位置、章节导航、跳行、文字查找和确认后全量替换、数学片段、桌面缩进及编译/保存快捷键；非 Monaco，暂不提供完整语法树或高级补全。独立构建命令 `node scripts/build-rh-latex.mjs dist-rh-latex` 不依赖研究语料或生产数据库；新增独立真实浏览器验收工作流 `rhmath-main-latex-acceptance.yml`，使用 PDF 字节、文本标记、手机分页、中文子文件、工程恢复、ZIP 和错误输入检查。不读取生产密钥；实际执行通过前不得宣称验收成功。

增加原创中文论文、标准 book 类书稿、竞赛讲义、TikZ 示例工程；另提供明确标注需自行提供合法依赖的 ElegantBook 自定义入口，不冒充原版 Elegant 模板。新增静态资源提示（input/include/图片/bib 文件）、文献索引工具提示、引用和字体日志告警及 PDF 文件头尾检查。外部 TeXlyre 链接不传输稿件。所有模板均须实际浏览器验收，PDF 头尾检查不替代真实 PDF 解析。

已选择性整合研究分支的独立 TeXlyre/BusyTeX Docker 配方、三引擎、BibTeX/Biber/MakeIndex、SyncTeX 下载、样例与浏览器验收至主线，未合并数据库或研究语料。主站通过独立地址及手动 ZIP 迁移，不自动传稿；大体积资源不进入 Pages。参见 `cloudflare-rh/latex-workbench/README.md`。实际 Docker 构建、浏览器 WASM 三引擎及文献验收、独立公网部署尚未确认。本机工程库支持最多 12 份命名完整副本、合计 64 MiB；另存、打开、删除均为 IndexedDB 事务，不修改旧副本，不提供跨设备同步。源码语法高亮为独立阅读区，保留原生编辑器和输入法兼容，不宣称 Monaco 已集成。新增可编译 TeX 工程 ZIP（Markdown 先转为 TeX，不修改原稿），独立版优先识别完整文档作为主文件，提供 ElegantBook/Note/Paper、Unicode、文献及索引设置建议，须用户确认，未分发原版类文件。原生 TeX Live 2025/dev 的真实验收记录见 `cloudflare-rh/latex-workbench/native-evidence.json`；与 TeX Live 2026 浏览器验收分开。

### 定时采集说明

Pages 本身不执行 Cron。专用 Worker 与 D1 方案保留于 `cloudflare-rh/`（`DEPLOY-D1.cmd`、`schema.sql`、`scripts/setup-d1.mjs`）。已有 D1 配置应继续沿用，勿以基础 Worker 覆盖原绑定；管理员令牌通过 Wrangler secret 配置。当前发布尚未完成真实浏览器及生产环境验收，独立词法统计也不等于 Lean 内核核验或官方竞赛评分。

### 源码目录规范

唯一现行观测站源码：`cloudflare-rh/public/`（网页与数据）、`cloudflare-rh/src/worker.js`（API）、`cloudflare-rh/scripts/`（构建及采集）。旧 `rh-observatory/`、旧 `cloudflare-rh/pages/` 不再参与构建，已删除；如需查看可访问[第二次精简前的固定提交](https://github.com/jackxiang0329-source/ruoshui-website/tree/84f355a9f02454a25a28c119c28be669cdbb7295)。构建产物 `dist-rh/` 和 `dist-pages/` 不提交 Git。两种部署入口与现行压缩包保持兼容。其他 SQRS、AI 聊天和学习模块保持独立，不纳入此处清理。

从研究站源码目录独立部署：进入 `cloudflare-rh/` 后双击 `DEPLOY-PAGES.cmd`；`COLLECT-INDEPENDENT.cmd` 用于本地自主统计。Workers 独立方案继续使用 `DEPLOY-WORKERS.cmd`，勿覆盖已配置的 D1/Cron。

---


### 开放数学独立研究与中文译文服务（开发增量）

入口：`/open-math.html#local`；协议：`/open-math-agent.txt`。
独立任务、译文和事件使用已有 `DB` D1 绑定，但不改动原黎曼统计表。新增迁移为 `cloudflare-rh/migrations/0002_open_math.sql`。生产端需在已有 rhmath Pages 项目的绑定数据库执行该迁移（如在 Cloudflare 控制台 D1 中执行，先核对数据库和生产环境）；不能把未绑定或未迁移状态误认为空库。管理员使用已有 `ADMIN_TOKEN` Secret，普通智能体使用管理员签发的独立令牌，不共享管理员令牌。

从仓库根目录运行 `node scripts/build-rh.mjs`。Node 22 需要支持 node:sqlite；构建会执行 SQLite 模拟 D1 的权限、状态机、迁移与译文测试。实际 Cloudflare D1 的绑定、迁移和联通必须另行验证：GET `/api/open-math/local/health`，返回 200 且 storage=true、ok=true 才表示数据库可读；仍不表示 Lean 验证已启用。

管理员接口（POST JSON，Bearer 管理员令牌）：
- `/api/open-math/local/admin/agent`：name；签发专用令牌，响应仅显示一次。
- `.../admin/revoke`：id；撤销智能体并释放有效租约。
- `.../admin/task`：problem_id、kind；服务端核对上游原始陈述及版本，kind 支持 proof、disproof、formalization、translation、reduction。
- `.../admin/translation`：problem_id、source_commit、statement_hash、title_zh、statement_zh、state、source_license；reviewed 时另需 reviewer、publication_authorized=true。只有审校译文公开。管理员须真实核对许可及数学陈述，不得伪填。
- `.../admin/review`：id、state（rejected / archived）、note；拒绝后任务回到队列，归档后关闭。不提供 accepted 状态，禁止将人工归档冒充 Lean 核验。
- GET `.../admin/submissions`、`.../admin/submission?id=...`（同样需要管理员令牌）。

批量翻译（Node 22+）：
```sh
node cloudflare-rh/scripts/translate-open-math.mjs --offset 0 --limit 20 --out drafts.jsonl
node cloudflare-rh/scripts/translate-open-math.mjs --offset 0 --limit 20 --out drafts.jsonl --translate
node cloudflare-rh/scripts/translate-open-math.mjs --offset 0 --limit 20 --out drafts.jsonl --translate --store
```
第一条只生成研究任务包，不调用模型。第二条使用明确配置的 OpenAI 兼容接口（OM_TRANSLATION_URL 完整 chat/completions URL、OM_TRANSLATION_MODEL、OM_TRANSLATION_KEY）；第三条需要 OM_SITE 和 OM_ADMIN_TOKEN，将机器草稿存入 D1。请通过安全环境变量提供密钥，不提交到 Git。工具按当前目录知名度顺序分页、按编号和原文哈希跳过已经处理的记录；目录随时可能更新，后续需重新扫目录以查漏。公式定界片段逐字比较只是初步检查，不能替代人工数学审校；机器稿不会覆盖已审校译文。JSONL 含原始陈述及草稿，仅限授权研究用途；不要直接公开许可未核实的文件。

当前限制：独立 Lean 内核执行器、完整原站活动流复现、多智能体同题并行角色分配尚未启用；本站数据与原站贡献完全分离。生产部署成功必须以实际页面与 API 响应为准；现有 v3.3.0 ZIP 不包含这些新增开发源码。


### 独立 Lean 核验与可视化审核（开发增量）
站长入口：`/open-math-admin.html`。管理员令牌只保留于页面运行内存，不写入浏览器持久存储；离开页面或断开连接时清除。生产 D1 还需执行 `cloudflare-rh/migrations/0003_open_math_verification.sql`，此前必须完成 0002。没有迁移或 Docker 环境时不得报告核验已上线。

离线核验工作流：
1. 管理员从待审核提交中独立审查目标数学陈述、归约条件和 Lean 形式化的对应关系，制作可信 harness，不能从提交者提供的声明直接构造目标。例如仅用于自测的形式如下（不是任何研究问题的正式陈述）：
   ```lean
   import Mathlib
   theorem om_target : True := by
     __OM_TACTICS__
   #print axioms om_target
   ```
2. 审核后台选择 harness 文件，计算 SHA-256 后导出核验任务包。提交内容必须是受限的 tactic 片段（例如 `trivial`），不是完整 Lean 文件。当前策略只允许部分常用 tactic，复杂嵌套及自定义语法可能被拒绝，不能视为数学反例。
3. 管理员准备经过审查且已拉取的 Lean/Mathlib 镜像，固定至不可变 SHA-256 摘要。镜像的 `/usr/local/bin/om-check` 必须在预先构建的 mathlib 项目上下文中以 lean 检查传入的文件路径，并原样返回退出码及输出；禁止读取密钥或连接外部服务。运行器不会自行拉取镜像。生产应使用隔离专用宿主、最小权限和常规容器安全策略；容器隔离不是绝对安全保证。
   ```sh
   node cloudflare-rh/scripts/verify-open-math.mjs --job job.json --harness reviewed.lean --image registry/name@sha256:YOUR_DIGEST --operator "真实审核人" --out verification-report.json
   ```
   镜像摘要示例为占位符。真实运行限制：无网络、只读文件系统、非 root、2 GiB 内存、2 CPU、90 秒超时、有限输出。接受编译通过状态还要求读取目标定理的公理清单，且只允许 propext、Classical.choice、Quot.sound。
4. 审核后台导入 JSON 报告。记录绑定提交哈希、原文哈希、上游版本、harness 哈希与镜像摘要；重复记录被拒绝。报告由管理员上传，尚无远端可信签名或自动调度，不能将其当作不可伪造的证明凭证。报告本身也不会自动关闭任务或宣布解决原题。
5. 区分编译通过、数学陈述一致性、独立专家复审与原创成果认定。若当前镜像不存在或执行失败，应真实记录失败。

构建新增运行器策略自测（不调用 Docker 或 Lean）及 SQLite 核验记录回归测试。生产环境尚需真实 Lean 正反例、错误陈述、容器逃逸风险评估和端到端测试。


### 同题协作与研究档案（开发增量）

先执行 `cloudflare-rh/migrations/0004_open_math_collaboration.sql`，依赖前两项开放数学迁移。新增 `om_helpers` 与 `om_publications`；原黎曼站的数据表不受影响。主任务维持独占证明提交权，四类辅助角色只共享研究笔记。协作接入参见 `/open-math-agent.txt`。没有自动贡献比例、积分分配或 Lean 证明认证。

本站开放数学页增加：
- `#atlas`：以实际上游查询计数生成来源/学科分类地图；分类可能重叠，并非完整问题图谱。
- `#prizes`：按上游奖金排序检索，展示含 prize 字段的候选条目；不是完整悬赏名录。
- `#zhcatalog`：审校译文标题及陈述的中文检索；历史译文需再次核对原文版本。
- `#records`：匿名失败笔记统计及管理员登记的论文、预印本和札记。
- 站长后台：研究资料公开登记，须核对 HTTPS 链接、原作者、贡献与许可。
生产验收需确认 D1 0004 迁移、权限回归测试及前端真实联通。新增功能并未复制上游未公开活动流或替代原站完整档案。



### 真实 Lean 镜像构建与翻译断点修复

新增 `cloudflare-rh/lean-runner/Dockerfile`、固定入口 `om-check` 及 `cloudflare-rh/scripts/build-lean-runner.mjs`。参考构建版本为 Lean 4.19.0 / Mathlib commit c44e0c8ee63ca166450922a373c7409c5d26b00b；其他上游定理可能需要不同工具链及导入，不能直接断言兼容全部题目。

管理员须独立核对 Debian bookworm 兼容基础镜像的不可变摘要及 Lean Linux x86_64 发布包 SHA-256，通过环境变量 OM_LEAN_BASE_IMAGE 和 OM_LEAN_ARCHIVE_SHA256 提供。执行 `node cloudflare-rh/scripts/build-lean-runner.mjs` 构建本地镜像并检查四个真实 Lean 测试夹具（正确证明、失败证明、sorry、额外公理）；也可手动运行 GitHub Actions 的 Open math Lean container smoke test 工作流，填写上述两个输入。不自动发布镜像或开放执行端点。实际构建可能受上游缓存、依赖、镜像及运行器资源限制，成功必须以四个测试真实运行结果为准。镜像 ID 允许采用本地不可变 sha256:... 或远端 repo@sha256:... 格式，不接受可变标签。基础镜像与 Lean 包哈希不得猜测，构建配方尚未实际运行。

翻译工具以问题 ID、上游提交、陈述哈希三者共同去重，复用本地匹配译稿并重新执行公式保留检查。增加 `--self-test`，默认不调用模型。版本迁移、机器译稿及公开审校均不得冒充完整翻译完成。

### 贡献记录、翻译进度与生产验收（开发增量）

新增 `cloudflare-rh/migrations/0005_open_math_credits.sql`，依次执行 0002—0005。独立服务健康接口核对全部十张研究表，返回 `schema: "0005"`；这只是数据表存在性检查，不替代完整迁移及权限回归测试。

- `/open-math.html#history`：本站活动的过滤及游标分页。
- `/open-math.html#metrics`：实际存储的译文版本数、待审校版本数、已审校问题数、本站 UTC 活动日历、人工审查贡献榜。
- `/open-math-admin.html`：待审校译稿每页 20 条，贡献登记必须对应人工归档的提交，主研究者为提交者，其他候选人须有提交前同题研究笔记。管理员须核对实际采用的内容及公开署名授权；每份提交同一智能体最多登记一次。积分为人工研究贡献评价，不是 Lean 核验或数学成果认证。

生产工作流 `.github/workflows/deploy-rh-observatory.yml` 默认保持静态站部署，不自动迁移数据库。仅当仓库变量 `ENABLE_OPEN_MATH_D1_MIGRATIONS=true` 且 `RHMATH_D1_DATABASE_ID` 等于既有 rhmath Pages 生产配置的 DB 绑定 ID 时，才依次执行四项开放数学迁移。必须事先备份目标库、核对绑定并确保部署令牌具有该数据库的 D1 编辑权限；不会自动创建新的 D1 库。若绑定不存在或不匹配则停止，避免误改其他项目数据库。启用迁移后生产验收要求独立服务健康接口返回 schema 0005。

每次 GitHub 构建生成 `/open-math-release.json`（revision、openMathSchema、builtAt），生产工作流核对实际网站版本等于当轮 GITHUB_SHA，并检查主站和管理员页面标识。不启用迁移时只能认定静态版本核对成功，不能认定独立服务已上线。生产依然需实际访问和真实数据验证；全量翻译及 Lean 自动核验不因这些部署检查而自动完成。

## 书房与私人 AI 对话 sqrs

此版本以 `sqrs.pages.dev` 线上公开网页及其引用的静态资源为底稿。公开首页保留书目筛选、搜索、查看详情和阅读札记，删除公开页面上的编辑、导入、删除和资料链接写入控件。首页导航新增「AI 对话」，页脚新增「站长后台」。

- `/` 是公开只读书房。浏览器只读取 `GET /api/study`。旧站访客的编辑原先只保存在各自浏览器，本版本也没有清除旧浏览器数据。
- `/admin/` 验证站长密钥并签发限时 HttpOnly Cookie。可维护书目、札记与资料链接，保存待发布改动后，点击「发布到书房」写入 D1。发布冲突会提示重新载入。原站导出的 JSON 可在后台导入，先检查其中的私人内容，再决定是否发布。
- `/chat/` 是可安装的私人多模型聊天 App。页面和模型 API 使用同一套登录会话。第三方模型密钥在 Cloudflare Secrets 配置，详见 `scripts/config/providers.example.json`。
- 首页的固定文案、项目卡片版式、HTML、CSS 和代码继续在源码中维护。后台管理的是阅读档案、札记和资料链接。

### 对话页面布局

对话消息和输入框共用居中宽度。窗口变窄时桌面侧栏切换为抽屉，当前草稿和对话保持打开。模型选择及模型服务设置在顶栏。

### 私人对话登录

打开 `/chat/`，使用私人对话口令登录。登录有效期为 8 小时。在「设置 → 模型服务」可以退出，服务器会撤销当前会话。更换 `CHAT_LOGIN_TOKEN` 后重新发布，旧会话随之失效。

对话默认保存在浏览器。登录后在手机和电脑分别打开「设置 → 数据管理 → 开启同步」，便可同步文字对话、改名、分支和单条删除。两个设备同时修改时会保留本机副本。附件原件留在添加附件的设备，超出单条数据库大小的对话可通过 ZIP 导出。导入 ZIP 或删除全部本地记录后会暂停同步，云端记录可在重新开启时取回。打开新版对话或登录页会移除旧版保存在浏览器中的 DeepSeek API Key 和网关口令。

侧栏「搜索对话历史」可搜索标题、问题、回复和附件文件名。回复中的 Markdown 表格支持复制、下载 CSV 和全屏查看。私人对话的页面需要联网，安装版应用也需要登录。对话时所用的上下文和附件会发给选择的模型服务；启用备用模型时，符合切换条件的请求也会发给备用模型。

### 对话工具

登录后点顶栏「工具」。GitHub 可按仓库和分支浏览目录，预览 UTF-8 文本文件，将文件附加到草稿，或打开 `.tex` 源文件。公开仓库可直接读取。如果 Contents API 触发公开访问限流，工具会读取 GitHub 的公开源码归档，浏览器读取此备用归档的上限为 12 MB。私有仓库需要在 Pages 生产环境加 `GITHUB_READ_TOKEN` Secret，使用只允许目标仓库 `Contents: Read-only` 的细粒度令牌。

LaTeX 使用 Siglum/BusyTeX 的 TeX Live 2026 浏览器编译器，支持主文件、附带依赖、编译日志、引擎选择和 PDF 下载。对话里的 `latex` / `tex` 代码块可打开编译器，公式片段会自动补齐文档结构和常见数学宏包。回复下方的「导出回复（PDF / 纯文本）」把 Markdown、表格和公式转换成 LaTeX，中文回复使用随编译加载的 CJK 字体。该入口提供 UTF-8 纯文本下载，以及典雅书稿、学术论文、清雅讲义、竞赛题解、留白简刊五种版式，支持编译 PDF 和浏览器打印。典雅书稿采用 ElegantBook 风格的书名页眉和分色题解标题，使用标准 LaTeX 宏包即可编译。自动生成的 LaTeX 会把常见 Unicode 数学符号、上下标转换为等价命令。PDF 默认先用当前聊天模型润色适合编辑的说明段落，公式、题干、结论及表格留在原处。润色失败时使用原稿。首次编译从 Siglum 下载引擎、宏包和字体，编译在浏览器中进行。主文件上限 1 MB，附带依赖合计上限 20 MB。自定义模板需要提供其 `.cls`、`.sty`、字体及其他项目依赖。添加依赖目录时，目录里的相对路径会保留。编译前会检查 Markdown 公式中未闭合的花括号和环境，以及重名项目文件。资源临时加载失败时会重建编译器并重试一次。完整 TeX 由引擎报告源码错误和缺失依赖，编译面板提供生成的源码下载。引擎项目源码见 https://github.com/SiglumProject/siglum 和 https://github.com/SiglumProject/busytex 。

从一条回复导出时，先在「导出正文（Markdown）」查看和编辑整理后的稿件。自动整理去除可识别的开场白、明确标注的草稿段落和结尾邀约。「恢复原文」可以取回完整回复。编辑后的同一份稿件可编译或打开独立的 A4 预览。该预览借鉴 [mdnice](https://github.com/mdnice/markdown-nice) 将 Markdown 内容、公式渲染和排版主题分开的做法。

触屏设备上的回复操作直接显示「导出」。手机编译完成后可以在当前页面翻页预览，也可以下载 PDF。支持文件分享的浏览器会提供「保存或分享 PDF」，通过系统菜单保存到手机。私人对话中的手机编译优先经本站加载 TeX 资源，加载失败时可重试原始资源地址。

生图使用 Cloudflare Workers AI 的 FLUX.1 schnell。需要在 Pages 生产环境配置名为 `CHAT_AI` 的 Workers AI 绑定和重新部署。使用 Cloudflare 账号共享的 Workers AI 额度。生成图片可下载或附加到草稿。

### 六家模型接入

在 Cloudflare 打开 **Workers & Pages → sqrs → Settings → Variables and Secrets → Production**。给需要使用的服务添加 Secret，再重新部署。登录后在「模型服务 → 服务商接入状态」查看并刷新模型。该状态表示服务器已发现 Key，实际可调用模型以各家账户权限为准。

| 服务商 | Secret | 默认文字模型 | 可选模型变量 |
| --- | --- | --- | --- |
| OpenAI | `UPSTREAM_OPENAI` | `gpt-5.4` | `MODEL_GPT` |
| Anthropic | `UPSTREAM_ANTHROPIC` | `claude-sonnet-4-6` | `MODEL_CLAUDE` |
| Google | `UPSTREAM_GEMINI` | `gemini-3.5-flash` | `MODEL_GEMINI` |
| 火山方舟 | `UPSTREAM_DOUBAO` | `doubao-seed-2-1-pro-260915` | `MODEL_DOUBAO` |
| 阿里云百炼 | `UPSTREAM_QWEN` | `qwen3.6-plus`、`qwen-vl-ocr` | `MODEL_QWEN`、`MODEL_QWEN_OCR` |
| 月之暗面 | `UPSTREAM_KIMI` | `kimi-k2.5` | `MODEL_KIMI` |

豆包、千问、Kimi 预设使用中国区 API。涉及区域或专属接入点时，可以在现有 `PROVIDERS_JSON` 中按同 ID 覆盖预设，指定相符的服务商、协议和功能。继续支持原有的自定义模型和 OpenRouter。配置项只保存在 Cloudflare，站点登录口令与 API Key 分开管理。

GPT 提供原生联网搜索和代码解释器，Claude 提供搜索、网页阅读和托管代码执行，Gemini 提供 Google 搜索、链接理解、代码执行及短视频输入。豆包提供联网搜索与识图。千问提供原生联网搜索、识图和独立 OCR 路由。Kimi 提供思考开关、识图和带文字层的 PDF 文件抽取。Kimi PDF 先传到月之暗面抽取正文随后请求删除其临时文件。网页阅读和代码工具由服务商运行，需在「模型服务」手动开启。作品台支持编辑、下载代码和预览静态 HTML/SVG。

生图模型按需启用。对已设置 Key 的服务商，另加普通变量 `MODEL_IMAGE_GPT`（例如 `gpt-image-2.5-flare`）、`MODEL_IMAGE_GEMINI`（例如 `gemini-3.1-flash-image`）或 `MODEL_IMAGE_DOUBAO`（填写火山方舟 Seedream 模型 ID）。`MODEL_VIDEO_DOUBAO` 填已开通的 Seedance 模型 ID 后可提交视频任务和刷新状态。新增模型与媒体服务按对应供应商的可用额度计费，原 Cloudflare FLUX 生图仍在菜单里。

### AMD、NVIDIA 与 API 中转站

在原 Pages 项目 **Workers & Pages → sqrs → Settings → Variables and Secrets → Production** 添加以下配置。设置保存并应用到生产部署后，登录对话，打开「模型服务」并点击「刷新模型」。

| 服务 | 配置项 | 值 |
| --- | --- | --- |
| AMD 国际版 | `UPSTREAM_AMD_TOKEN_LAB`（Secret） | [Token Lab](https://notebooks.amd.com/tokenlab) 的 API Key |
| AMD 中国区 | `UPSTREAM_AMD_TOKEN_FACTORY`（Secret） | [Token Factory](https://developer.amd.com.cn/radeon/tokenfactory) 的 API Key |
| NVIDIA NIM | `UPSTREAM_NVIDIA`（Secret） | [NVIDIA API Catalog](https://build.nvidia.com/models) 的开发试用 Key |
| 中转站 | `RELAY_BASE_URL` | 服务商的 OpenAI 兼容地址，例如 `https://relay.example/v1` |
| 中转站 | `UPSTREAM_RELAY`（Secret） | 同一个中转站发给你的 API Key |
| 中转站（可选） | `RELAY_MODEL_IDS` | 上游模型 ID，以逗号或换行分隔，例如 `model-a,model-b` |

有目录的中转站通常只需配置 Base URL 和 Secret。服务端读取其 `GET /models`，对话请求发送至 `POST /chat/completions`。没有目录接口，或者只想启用部分模型时，填写 `RELAY_MODEL_IDS`。更多中转站可以各用一个 Secret，并通过 `PROVIDERS_JSON` 添加完整聊天地址、模型 ID 和兼容协议。以中转站实际开放的端点和能力为准。

在「设置 → 模型服务 → 本机 API 配置」可添加多个带独立名称、模型 ID 与密钥的配置。支持跨域的 OpenAI 兼容中转可使用浏览器直连。中转需要经站点转发时，在 Pages 的 Production 环境将可信中转的 HTTPS 来源填入 `DEVICE_API_ALLOWED_ORIGINS`，以逗号隔开，例如 `https://relay-one.example,https://relay-two.example`。设置生效后，在对应的本机配置勾选「经站点转发」。配置里的 API Key 保存在使用它的设备上。

AMD 模型 ID 自动取自官方目录。国际版跳过明确标记为非免费的模型，入门点数有有效期。中国区模型走免费试用的每日点数额度，目录中的 `free` 表示调用是否消耗零点。聊天模型出现在对话模型下拉框。AMD 的 MinerU 文档识别、OmniVoice 语音合成、Clef、d3 和 d3-flash 的是非判断由「工具 → AMD 工具」按目录展示。中国区服务用于个人开发与测试，服务条款说明会记录请求与输出，请勿提交隐私或保密材料。

NVIDIA 读取 `https://integrate.api.nvidia.com/v1/models`。聊天下拉框使用该目录的模型 ID。「工具 → NVIDIA 工具」提供内容分类和嵌入向量 JSON 下载。部分多模态模型支持上传图片。上游试用端点返回 404 的目录条目和需单独申请的视频检测入口在 NVIDIA 工具内显示单独的状态。开发试用可能限流，公开目录也可能比该 API 的目录更广。

中转站会处理发给它的会话内容和附件。页面与模型 API 均需站点登录，浏览器接收服务商名称、状态和模型 ID。服务商的 API Key 仅保存在生产环境的 Secrets 中。

### 通用联网搜索

私人对话默认使用公开来源。时效性问题自动检索，其他问题可手动开启「智能搜索」。后端按主题查询已接入的官方 RSS、公开 GitHub 仓库发行记录、新闻索引和论文数据库，并把可核对的来源交给模型。检索只使用当前问题，官方订阅源在同一 Worker 实例内缓存三分钟。没有足够资料时，会显示提示。

如需扩大网页检索覆盖范围，可在 Pages 的 Production 环境添加 `SEARCH_SEARXNG_URL`，指向启用了 JSON 格式的自有或受信 SearXNG 实例。公开来源找不到资料时，仅在同时配置 `SEARCH_ALLOW_TAVILY_FALLBACK=true` 和 `TAVILY_API_KEY` 的情况下才使用 Tavily 补查。

Tavily 每次只接收当前一条消息的检索文字。能识别发布方时，先在官网和官方文档中搜索，找不到结果再查询全网，最多提供 5 条带链接的参考资料。没有官方依据时，回复会提示无法从官方资料确认。可在问句中写 `site:developers.cloudflare.com` 限定域名。免费方案的额度见 [Tavily 官方说明](https://docs.tavily.com/documentation/api-credits)。

### 对话附件

选择常用的回答模型后，可直接附加图片、PDF 或受支持的文本文件。没有原生 PDF 能力时，浏览器先读取 PDF 的文字和页码。没有文字层的页面转为图片。所选模型没有识图能力时，站点只把相应图片发给已配置的 AMD 或 NVIDIA 识图模型，再把识图结果交给所选模型回答。浏览器解析 PDF 每个最多 8 MB、100 页和 6 万字符，每条消息合计最多 10 张图片或扫描页。

### MinerU PDF 识别

在 Cloudflare Pages 的 Production 环境添加 Secret `MINERU_API_KEY` 后重新部署。在聊天页的「工具 → MinerU PDF 识别」上传 PDF。网站单文件上限为 32 MB，MinerU 会识别文字、公式和表格，并生成 Markdown、TeX、结构化 JSON 及包含原始资源的完整 ZIP。含插图的文档可下载 ZIP 后保留资源目录。

### 在 Cloudflare 发布

1. 在原有 `sqrs` Pages 项目所在账户创建 D1 数据库（例如 `sqrs-study`），执行 `study/migrations/0001_study.sql`、`study/migrations/0002_chat_sessions.sql` 和 `study/migrations/0003_cloud_chat_history.sql`。可在 D1 控制台运行 SQL，或用 CLI 执行：

   ```bash
   npx wrangler@4.163.0 d1 execute sqrs-study --remote --file=study/migrations/0001_study.sql
   npx wrangler@4.163.0 d1 execute sqrs-study --remote --file=study/migrations/0002_chat_sessions.sql
   npx wrangler@4.163.0 d1 execute sqrs-study --remote --file=study/migrations/0003_cloud_chat_history.sql
   ```

2. 在现有 Pages 项目的 **Settings → Bindings**，把上述数据库绑定为 `STUDY_DB`。在 **Variables and Secrets** 分别新增 `STUDY_ADMIN_TOKEN` 和 `CHAT_LOGIN_TOKEN`，各用一个独立的随机密钥。示例生成命令：

   ```bash
   node -p "require('node:crypto').randomBytes(32).toString('base64url')"
   ```

3. 原项目若使用 Cloudflare 直接上传，准备好账号、数据库绑定和密钥后，可在仓库根目录双击 `scripts/deploy/deploy-sqrs.cmd`。也可解压外层交付包，再把内层的 `sqrs-pages.zip` 上传到原 `sqrs` 项目的新部署。使用 Git 集成时，先将源码合入该项目生产仓库，构建命令设为 `pnpm build:study`，输出目录设为 `dist-study`。本发布包来自线上公开文件。若原项目另有未出现在首页的路由、文件或 Worker 逻辑，请先把那些资源合进构建产物。
4. 发布后检查公开书房与后台。用新浏览器打开 `/chat/`，确认需要登录，再验证模型列表和退出。配置六家原生模型时只需添加对应的 `UPSTREAM_…` Secret。需要自定义模型时再填写 `PROVIDERS_JSON`。
5. 旧版个别浏览器中的札记不会自动发布。已有旧版 JSON 导出可从后台导入。若未导出，可在原浏览器打开后台，点击「读取旧版浏览器数据」，检查内容后再发布。点击读取和导入时，内容仅在当前后台草稿里。

### 重新构建

在仓库根目录用 Node.js 22.12+ 与 pnpm 执行：

```bash
pnpm install --frozen-lockfile
pnpm type
pnpm lint
pnpm build:study
```

---

## 独立 AI 对话部署（非 sqrs 私人对话）

基于 DeepSeek 官方 `chat-demo v0.1.1`（MIT）改造。前端保留历史导入、会话分支、Markdown、KaTeX 和 Mermaid。Cloudflare 网关支持管理员配置的 OpenAI Chat Completions 与 Anthropic Messages 接口，供同一界面切换模型。

### Cloudflare Pages

以下为独立对话早期发布包的操作说明；仓库当前不保留该旧 ZIP。现行源码直接使用本节末尾的构建命令生成 dist/，不影响 sqrs 或 rhmath。

1. 如仍使用历史外层发布包，先解压。在 Cloudflare「Workers & Pages」中创建独立的 Pages 项目，选「Direct Upload / Drag and drop」，将里面的 `cloudflare-pages.zip` 直接上传。该 ZIP 已包含 `_worker.js` 和 PWA 文件。项目名可取 `ruoshui-chat`。成功后用控制台显示的地址。
2. 到项目「Settings → Variables and Secrets」，选择 Production 环境，添加以下值。API Key 和应用口令都使用 Secret 类型。
3. 配置环境变量后创建一次新部署，再访问自己的网址。在「设置 → 模型服务」输入应用口令并连接。出现模型后，在输入框上方切换。

| 名称 | 填入内容 |
| --- | --- |
| `APP_ACCESS_TOKEN` | 自己生成的随机口令，至少 16 字符。用于打开网页中的模型网关。 |
| `PROVIDERS_JSON` | `scripts/config/providers.example.json` 中的 JSON 数组。保留要用的模型，替换示例中的端点和模型 ID。 |
| `UPSTREAM_OPENROUTER` | OpenRouter API Key。使用示例中的 OpenRouter 路线时设置。 |
| `UPSTREAM_CUSTOM` | 自己的 Chat Completions API Key。使用示例中的自定义路线时设置。 |
| `UPSTREAM_ANTHROPIC` | Anthropic API Key。使用示例中的 Claude 路线时设置。 |

如果认领的是临时 **Workers** 预览，在认领后的 Worker「Settings → Variables and Secrets」添加相同变量并部署变更即可。该路径使用 Worker 自己的 `workers.dev` 地址。Pages 部署使用独立的 `pages.dev` 地址。

应用口令可用 Node.js 生成：

```bash
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

#### 配置模型

- `id` 是应用自己的固定标识，`label` 是选择菜单里的名字，`model` 是上游要求的模型 ID。
- `endpoint` 填完整 HTTPS 接口。OpenAI 兼容服务通常以 `/chat/completions` 结尾，Anthropic 兼容服务以 `/messages` 结尾。`keyEnv` 指向存放该密钥的 `UPSTREAM_…` Secret。
- `images`、`pdf`、`thinking` 和 `search` 按上游能力设置。OpenRouter 可将 `thinking`、`search`、`pdf` 设为 `openrouter`，图像支持则显式设为 `true`。官方 DeepSeek 直连在 App 内填写自己的 Key。
- 给主模型设置 `fallbackId` 并在 App 设置中启用备用模型。收到 HTTP 429 或 503 且备用模型支持当前请求的附件和联网功能时，网关会在回复开始前尝试一次备用模型。
- 第三方路线的附件支持 PDF、PNG、JPEG、GIF 和 WebP，由模型配置决定。每条消息最多 10 个文件，请求附件合计最多 8 MB。OpenRouter 路线支持联网搜索和读网页，引用是否显示取决于上游是否返回引用数据。独立的录音转写入口沿用 DeepSeek 语音 API，第三方路线也可用系统键盘听写。回复朗读可使用设备语音。

### 安装到手机

- iPhone 用 Safari 打开部署地址，从分享菜单点「添加到主屏幕」。
- Android 用 Chrome 打开部署地址，从菜单点「安装应用」或「添加到主屏幕」。App 的「设置 → 模型服务」也提供安装入口。
- 安装后可以从主屏幕独立打开。首次加载成功后，离线可以打开缓存的应用界面和浏览本地历史。聊天请求需要联网。聊天记录按设备、浏览器和网址保存，需要迁移时用设置里的 ZIP 导出和导入。

### 从源码重新部署

需要 Node.js 22.12+ 和 pnpm。Windows 用户也可在仓库根目录双击 `scripts/deploy/deploy-cloudflare.cmd`，脚本会构建并停在 Wrangler 的项目选择和部署流程。

```bash
pnpm install --frozen-lockfile
pnpm type
pnpm lint
pnpm build
npx wrangler@4.163.0 login
npx wrangler@4.163.0 pages deploy dist
```

手动上传时用 `dist` 中的内容。先访问 `/api/health`，应返回 `{"ok":true}`。配置口令和模型后，在 App 中连接并发送消息。免费托管与各家模型 API 的账单分别计算。

### 上游

DeepSeek chat-demo v0.1.1，https://github.com/deepseek-ai/chat-demo 。MIT 原始许可证见 `LICENSE`。

---

## 旧版书房合并方式（仅迁移时参考）

此节保留原旧站合并部署说明；当前默认使用上文的 pnpm build:study 完整站点构建，而非旧 sqrs-pages.zip。

目标地址为 https://sqrs.pages.dev/chat/ 。书房首页的「AI 对话」可打开聊天，聊天侧栏的「返回书房」可回到首页。手机安装时先打开 `/chat/`。iPhone 在 Safari 分享菜单选择「添加到主屏幕」，Android 在 Chrome 菜单选择「安装应用」。

### 发布到现有 sqrs 项目

`sqrs-pages.zip` 包含从线上核对的书房首页和它引用的公开资源，以及聊天 App。原书房脚本、数据模块、样式和图标按原文件保留，首页只增加导航链接。若实际项目还有未出现在首页引用中的页面、资源或服务端路由，请用原项目的完整构建目录合并后发布。

1. 如有原始构建目录，或有其他页面、服务端路由，请按下节合并。Cloudflare Pages 每次发布使用完整构建产物。
2. 在 Cloudflare 的 **Workers & Pages → sqrs** 打开现有项目。若是直接上传项目，在 **Create a new deployment** 选择 **Production** 并上传内层 `sqrs-pages.zip`。如果项目采用 Git 自动部署，请将同样的改动合入该项目绑定的仓库和生产分支。
3. 上线后打开 https://sqrs.pages.dev/ ，点击「AI 对话」。访问 https://sqrs.pages.dev/chat/api/health 应返回 `{"ok":true}`。
4. 到 `sqrs` 项目 **Settings → Variables and Secrets** 配置 `APP_ACCESS_TOKEN`、`PROVIDERS_JSON` 及使用的 `UPSTREAM_…` 密钥。打开聊天设置的「模型服务」，使用网关口令连接。可参考 `scripts/config/providers.example.json`。DeepSeek 官方 API 可在 App 中单独配置。

### 使用原站构建目录

```bash
pnpm install --frozen-lockfile
pnpm build --sqrs
node scripts/merge-study.mjs "/path/to/original-pages-output" "../sqrs-production"
```

脚本把原站构建目录复制到 `sqrs-production`，写入聊天资源，再向首页主导航追加链接。已有 Workers 或 Functions 时，应在原入口挂载 Chat 的 `handleApi(request, env, '/chat/')`，仅对 `/chat/api/*` 转发，避免替换原 Worker。把该项目生产分支对应的完整构建目录发布到原项目。

书房本地数据和聊天数据各有自己的存储键。这个部署使用原书房网址，收藏、资料链接和札记可继续在原浏览器打开。旧临时 Workers 网址上的聊天记录可通过 App 中的历史导出和导入搬到新地址。

---

## 聊天记录 ZIP 导入导出技术规范

chat-demo 使用 `export_format_version: 3` 的历史会话 ZIP，导出文件名为 `deepseek_data-日期.zip`。字段定义见 [format.ts](../src/services/chat/history/format.ts)，实际校验规则见 [schema.ts](../src/services/chat/history/schema.ts)。

### 归档结构

导出按以下顺序写入：

```text
manifest.json                                      格式版本，必须是首个条目
chat_sessions/{session_id}.json                    全部会话 JSON（含消息树）
chat_session_index.json                            会话索引
chat_sessions/{session_id}_files/{file_id}_{file_name}  全部图片原件
```

导入也支持“会话 JSON → 该会话图片”交错排列、索引在末尾的顺序。`user.json` 可位于 manifest 与会话之间，导入时跳过；本项目不导出账号信息。图片按 `FILE.export_path` 匹配。

可选字段允许缺省；时间接受以 `Z` 结尾、带可选小数秒的 UTC 时间。校验后只保留已定义字段，未知类型或无法解析的内容片段直接丢弃；容器和元数据字段不合法仍会导致导入失败。

### 导入与替换

1. 用户确认覆盖后，先读取首个条目检查格式与版本；不符合时直接失败，不中止正在生成的回答。
2. 检查通过后停止生成，导入期间禁止修改会话。逐条解析会话并写入 IndexedDB 暂存区，按 `FILE.is_image` 保留图片身份，再读取图片原件并回填 MIME。图片按文件 ID 去重；字节识别仅补充具体 MIME，无法识别时仍按图片处理。
3. 校验索引与会话一一对应、消息树和 ZIP 完整性后，在同一个事务中用暂存内容替换全部本地会话与附件。校验或提交失败时保留原有记录；中断遗留的暂存在下次导入前清理。

消息树以 `id` / `parent_id` 还原，父消息 ID 必须小于子消息 ID、角色交替、根为提问。`current_message_id` 决定当前分支；其他节点默认选中 ID 最大的子消息。缺失原件的附件保留文件名和大小，不进入后续请求；有原件的导入图片在首次用于请求时上传。

导入时一次性转换为正式消息，正文、思考用时、模板标识、工具结果与阅读链接签名都保存在本地消息字段中，不保留原始消息副本。展示、请求与导出统一读取这份消息。只支持当前数据格式，不提供旧数据库迁移。

### 展示与上下文

- 展示提问、正文、思考、附件，以及搜索、打开网页、页内查找步骤。搜索状态和查找词存在时用于展示；`READ_LINK` 有合法 URL 时展示链接与标题，仅含签名的记录用于请求上下文。展示链接仅接受 HTTP / HTTPS。
- `TIP`、`CONTENT_RISK`、`PARTIAL_FILE_READ`、`TOOL_IMAGE_SEARCH` 等没有对应展示的内容直接丢弃，不显示占位或提示；工具分组等未映射到本地消息的元数据也不保留。完整转换规则见 [toLocal.ts](../src/services/chat/history/toLocal.ts)。
- `FINISHED` 转成已完成，`INCOMPLETE` / `WIP` 转成已停止，`FAILED` / `CONTEXT_LENGTH_EXCEEDED` / `TIMEOUT` 转成错误，`CONTENT_FILTER` 转成拒绝。思考与搜索开关保存在回复中。
- 错误回复的模板文案显示为红字和感叹号提示，正文和思考独立展示。拒绝及其他非错误模板使用正文样式，拒绝回复丢弃普通正文和思考，可复制模板，不能重新生成。模板统一单独展示，不混入工具步骤前的说明文字。
- 错误与模板回复保留在消息树中，其所在轮次不进入后续请求上下文。
- 已完成或已停止、有正文、非拒绝且不含服务端模板的回复可以进入上下文。
- 续写统一由本地消息的 `prefix` 与回复状态、内容决定：新生成的回复设置 `prefix: true`，导入的回复统一设置 `prefix: false`，不能继续生成。模板回复与含工具块的回复也不能续写。`prefix` 不发送到 API；只有允许续写的回复才会作为末尾 assistant 发送。
- 请求从当前消息回传正文及 `READ_LINK` 工具块中的签名、URL 和标题，供服务端恢复网页上下文。历史思考和其他工具块不回传，见 [../reply.ts](../src/services/chat/reply.ts)。

### 导出范围

导出完整消息树与当前分支，只附带本地存在的图片原件；非图片附件仅有元数据。所有消息都从当前正式消息转换为归档片段，包含搜索状态、页内查找词、模板正文、思考用时，以及成功阅读链接结果的签名、URL 和标题。导入后修改的内容、状态和附件以当前值为准，不回写原始归档。具体映射见 [toArchive.ts](../src/services/chat/history/toArchive.ts)。

本地错误和拒绝提示以导出时的界面语言写入 `TEMPLATE_RESPONSE`，导入后保留文案且不参与上下文；正常空回复和达到长度上限的回复不补造提示。已有模板原样保留，重复导出不会重复追加这些提示。

导出开始时保留列表和已加载会话的内存快照，未打开的会话再逐条从 IndexedDB 读取，不写入界面详情缓存。读取期间会话被删除而无法取得内容时，整次导出失败；导出标题采用开始时的列表快照。

归档不保存 API Key 或应用设置，也不能完整恢复本地运行状态：正文引用角标、非图片附件原件、模型、思考签名、原工具调用 ID、结构化错误信息（类型、状态码及重试操作等）、用量明细、非当前分支的选择，以及 `latestReminder` 快照不会保留。新提问的快照按当前设置生成。

### 模块与 ZIP 支持

| 文件                                                                           | 职责                           |
| ------------------------------------------------------------------------------ | ------------------------------ |
| [format.ts](../src/services/chat/history/format.ts)、[schema.ts](../src/services/chat/history/schema.ts)                             | 归档类型与字段校验             |
| [toLocal.ts](../src/services/chat/history/toLocal.ts)、[toArchive.ts](../src/services/chat/history/toArchive.ts)                     | 归档与本地消息转换             |
| [importArchive.ts](../src/services/chat/history/importArchive.ts)、[exportArchive.ts](../src/services/chat/history/exportArchive.ts) | 条目读取、暂存与归档组装       |
| [zipReader.ts](../src/services/chat/history/zipReader.ts)、[zipWriter.ts](../src/services/chat/history/zipWriter.ts)                 | ZIP 读写及路径、大小、CRC 校验 |
| [../backup.ts](../src/services/chat/backup.ts)                                                   | 导入导出入口与串行队列         |

支持单卷 ZIP32 的 STORE / DEFLATE，导出使用 STORE。ZIP64、加密、分卷及非 UTF-8 的非 ASCII 文件名不支持；条目名统一按 NFC 比较。不另设业务大小上限，但受 ZIP32 容量和浏览器资源限制，导出会生成完整下载 Blob。

---

## 上游 chat-demo 使用及开发参考

以下为上游静态聊天示例的中文说明，不代表私人 sqrs 的全部运行规则。

基于 DeepSeek API 的静态聊天示例。无需应用后端，浏览器直接请求配置的 API 服务。

点击 [在线体验](https://deepseek-ai.github.io/chat-demo/) 即可使用，也可以前往 [Releases](https://github.com/deepseek-ai/deepseek-chat-demo/releases) 下载压缩包，解压后双击 `index.html` 在本地使用，无需安装或构建。首次使用时，请在设置中填写 API Key。

### 运行

准备 Node.js 22.12+ 和 pnpm：

```sh
git clone https://github.com/deepseek-ai/chat-demo.git
cd chat-demo
pnpm install
pnpm dev
```

打开 http://localhost:8090 。

生成静态产物：

```sh
pnpm build
```

产物位于 `dist/`，可部署到静态服务器，也可直接打开 `dist/index.html`。直接打开时，浏览器和 API 服务需允许 `file://` 页面的存储与跨域请求。

### 功能

- 多会话、自动标题、重命名与删除；编辑提问、重新生成和切换消息分支。
- 流式回答、深度思考、智能搜索、链接阅读与来源引用；支持停止和符合条件的继续生成。
- 附件上传、粘贴与拖拽，语音输入和回复朗读；移动端录音时输入框首行显示实时频谱。
- Markdown、代码高亮、KaTeX 公式和 Mermaid 图表。
- 简体中文与英文、浅色与深色主题、移动端布局、位置设置、历史导入导出。

### 数据

API Key 和设置保存在浏览器 localStorage，会话及附件原件保存在 IndexedDB，本地数据按浏览器用户配置和站点源（origin）隔离。发送对话、上传附件和使用语音功能时，相应内容会提交给配置的 API 服务。

设置中的历史导入导出使用 ZIP 格式。导入会在确认并校验成功后替换全部本地会话和附件；导出包含会话与本地可用的图片原件，不包含 API Key、设置或非图片附件原件。格式与保留范围见本手册的「聊天记录 ZIP 导入导出技术规范」。

设置 → 数据管理 → 删除所有对话，会在确认后清空全部本地会话、附件原件和未发送的草稿，停止正在生成的回复并回到新对话。API Key 和其他设置保留，已上传到 API 服务的文件不受影响。

### 开发

| 命令          | 用途                |
| ------------- | ------------------- |
| `pnpm dev`    | 启动开发服务器      |
| `pnpm build`  | 构建到 `dist/`      |
| `pnpm type`   | TypeScript 类型检查 |
| `pnpm lint`   | oxlint 检查         |
| `pnpm format` | oxfmt 格式化        |

[rspack.config.ts](../scripts/config/rspack.config.ts) 默认连接 `https://api.deepseek.com`。`createConfig({ apiOrigin, devServer })` 支持自定义 API 地址和开发服务器代理。

聊天默认使用 `deepseek-flash`，通过 Anthropic 兼容的 Messages / Files API 通信；语音使用 ASR / TTS 接口。请求使用搜索、链接阅读、标题和 `latest_reminder` 等扩展，接入服务需支持相应能力。附件实际支持的格式以服务端校验为准。

```text
src/
  app/                 应用布局、主题与全局样式
  components/          聊天、设置、Markdown 等界面组件
  i18n/                中英文文案
  services/
    api/               API 请求、SSE 与协议类型
    chat/              会话、消息分支、本地存储与历史导入导出
    markdown/          Markdown 解析、代码高亮与图表
    speech/            录音与朗读
  utils/               通用工具
```

### 许可证

[MIT](../LICENSE)。构建会将许可证复制到 `dist/LICENSE`，分发时请一并保留；第三方依赖遵循各自的许可证。

---

原八份 Markdown 文件及英语上游说明仍可在[合并前的固定提交](https://github.com/jackxiang0329-source/ruoshui-website/tree/dcf86970bd956ab7fb4f364344b783607028488c)中查阅。后续仅维护根目录 README.md 与 docs/DEPLOY.zh-CN.md，避免重复增加说明文件。

## 仓库目录维护

根目录仅保留自动识别所需配置、README 和许可证。Windows 部署入口统一在 `scripts/deploy/`（双击后自动切换到仓库根目录），Rspack、Oxlint、Oxfmt 及模型示例统一在 `scripts/config/`。请通过 `pnpm dev`、`pnpm build`、`pnpm lint`、`pnpm format` 使用对应配置；直接运行开发工具或编辑器插件时需显式选择新配置路径。`tsconfig.json`、`wrangler.toml`、pnpm 清单和锁文件保持原路径。



### 免费本地批量翻译（推荐，不需要付费 API）

不使用 Google Cloud 付费接口，改用开源 LibreTranslate + Argos Translate，在自己的 Windows 电脑上运行英文→简体中文模型。软件和翻译请求不按字符收费；首次需下载模型，之后可离线翻译。速度取决于本机 CPU / 内存，数学术语质量通常不如 Google，译稿必须保留“机器初译、待审校”状态。Cloudflare Workers 本身不运行这类 Python/Argos 模型，因此翻译在本机完成，再把审核后的结果写回网站。

**Windows 快速运行：**

1. 安装并启动 Docker Desktop、Node.js 22+，克隆本仓库。
2. 在仓库根目录打开 PowerShell，运行：

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\cloudflare-rh\scripts\run-open-math-free-translation.ps1 -Limit 10000
```

3. 首次启动会下载英文、中文语言模型；脚本只把服务绑定到 `127.0.0.1`，不会公开暴露翻译接口。模型持久保存在 Docker volume。
4. 批量译稿保存为仓库根目录 `open-math-free-drafts.jsonl`。再次运行相同命令，会按题目 ID、上游提交和原文 SHA-256 跳过已完成译稿；需要更多批次时可指定 `-Offset` 或重新从0开始。默认只生成本地草稿，不会自动发布。
5. 结束后可运行 `docker compose -f docker-compose.open-math-free.yml down` 停止服务；保留 volume 可免于重新下载模型。若要清除模型文件，需另行删除对应 Docker volume。

也可直接运行 `node cloudflare-rh/scripts/translate-open-math-free.mjs --self-test` 检查公式保护，再用 `--execute --limit 10000` 开始翻译。默认接口为 `http://127.0.0.1:5000/translate`，可以通过 `LIBRETRANSLATE_URL` 更改；只有自建实例启用了 API Key 时才需要 `LIBRETRANSLATE_API_KEY`。如需将未审校草稿写入本站 D1，须另外配置 `OM_ADMIN_TOKEN` 并显式加 `--store`；不要把密钥写进仓库。

Google Cloud Translation 另有每月前50万字符的 NMT 免费额度，但它仍要求 Google Cloud 结算账户和配额管理；本项目不要求你开通或使用付费服务。LibreTranslate 官方托管站点不等于永久免费生产 API，真正零 API 账单的方式是自托管。

### 可选：Google 官方批量翻译（可能产生费用；无需配置）

这是付费备用方案，不是本站推荐默认方案。你不需要配置或运行它；优先使用上面的免费本地 LibreTranslate/Argos。若自行启用 Google Cloud Translation Basic v2，仓库新增 `cloudflare-rh/scripts/translate-open-math-google.mjs` 和手动工作流 `Open Math Google bulk translation`。它自动扫描原站公开目录，每页最多50题、并发获取详情，按原文版本与 SHA-256 去重；文本分组每次最多128段且不超过4500个 Unicode 码点，已识别的 LaTeX、反引号代码、链接不发送翻译，恢复后比较原始片段。分隔公式可能损失句子上下文，所以译稿仍为机器草稿；未闭合公式等异常拒绝处理。仅保护可识别的定界片段，不承诺覆盖任意数学标记。

1. 在 Google Cloud 项目启用 Cloud Translation API，配置结算与配额，并创建限制为该 API 的密钥。将密钥保存到 GitHub Actions Secrets：GOOGLE_TRANSLATE_API_KEY；不要提交或发送给浏览器。
2. Actions → Open Math Google bulk translation → Run workflow。默认只扫描，不产生翻译 API 调用；明确勾选 execute 才翻译。limit 默认10000，max_chars 默认450000 为单轮保守预算，不是月度预算；应在 Google Cloud 设置实际配额并核对结算。
3. 草稿缓存用于续跑，也可从私有 workflow artifact 下载。默认不提交草稿到公开站点。若已经部署 D1 且配置 OM_ADMIN_TOKEN secret，可勾选 store 写入未审校草稿。公开发布仍必须核对许可与译文，不得将模型译稿冒充已审校内容。GitHub 缓存可能过期或被清理，应备份私有草稿台账。
4. 本机也可执行 `node cloudflare-rh/scripts/translate-open-math-google.mjs --limit 10000 --max-chars 450000` 仅盘点；配置密钥后添加 `--execute`，如需入库再添加 `--store`。单次预算不足时停止在当前页前，重新执行可跳过已保存的同版本草稿。翻译接口失败不会无限重试。
5. 源代码语法及离线策略测试进入构建门禁；真实 API、上游目录稳定性、生产数据库仍须独立运行验收。未配置 Google 凭据时不会自动翻译全站。

### 在线 LaTeX 运行环境自检

构建记录固定上游版本及本地 worker/JS 文件 SHA-256；下载临时失败有限重试，哈希不匹配立即失败。主站提供用户触发的资源实际哈希校验及固定公开样例 pdfLaTeX/XeLaTeX 真实试编译，独立于当前稿件。自检失败显示阶段和原因；自检通过不等于复杂模板通过。部署工作流核对清单与线上字节一致。GitHub Actions 若未分配有效 runner（步骤为空），本代码无法修复平台故障；需另查账户 Actions 状态及 runner 日志。

ZIP 导入新增中央目录与本地记录一致性校验、数据描述符、重复路径及目录冲突、重叠记录、CRC 校验，并在 deflate 流式解压过程中限制实际输出；不支持 ZIP64、加密、多卷、非 UTF-8 旧文件名或符号链接。旧浏览器可使用 stored ZIP。主文件自动排序优先完整文档，用户仍须确认。新增 ElegantNote/ElegantPaper 原版类入口示例，未分发或验收原版类文件。

主站 LaTeX 增加规则式编译诊断（宏包、字体、引擎、环境、括号、公式、文献、交叉引用、容量及网络等），仅提供建议，不擅自修改数学源稿。中文 CJK 字体准备同时检查可读取的子文件。当前预览失效后独立保留本次页面会话的上次成功 PDF（30 MiB 以内），明确标记旧版本，不作为当前编译成功；刷新或主动清除即释放。内置 PDF 预览支持直接跳页。浏览器验收仍须实际运行。

LaTeX 编辑器新增本地常用数学命令/环境前缀补全、显式插入环境结束及当前文件括号/环境静态检查（可跳转源码行）。中文输入法组合期间不补全；补全前再次确认光标与源文件一致，所有源码修改须用户主动点击。静态检查跳过常见 verbatim/注释和转义符，不展开宏或解释 catcode；不替代 TeX 编译。未引入 Monaco 或外部 CDN。

全工程搜索和引用索引支持已导入、可编辑的 UTF-8 文本（单文件 1 MiB），含当前子文件草稿。字面标签、ref/eqref/cref、常用 cite 命令、bibitem 及常见单行 BibTeX 键进行静态定位；重复/未找到定义仅为提示，未分析宏、实际 include 图或外部文献库。索引上限 4000 条、界面显示最多 200 条。编译前依赖检查增加取消任务防止旧结果覆盖。

主站新增会话内完全相同输入的成功 PDF 复用（最高 30 MiB，依赖以不可变 File 对象身份比较），明确标记未重新执行 TeX，提供强制重新编译；不宣称实现了引擎级增量编译，重新导入文件会保守地失去命中。空闲自动编译默认关闭，仅由主文件输入触发，4 秒防抖，中文输入法组合期间不触发，工程 I/O、隐藏页面或取消时清除待执行任务，不会循环重试失败。编译期间锁定编辑器。浏览器真实验收仍待执行。

主站编译期间主文件与手动保存保持可用，编译使用生成 TeX 和不可变附件 Map 快照，其他工程结构/引擎控件锁定。编辑代数变化后旧任务不更新当前 PDF 或定位日志，只允许保留上次成功 PDF（30 MiB）。自动模式任务结束后合并最新修改并再防抖，不并发执行 TeX，也不循环重试未修改的失败稿件。浏览器真实并发编辑回归已加入，尚未运行。

### LaTeX 构建资源缓存及离线复用

`RHMATH_LATEX_ASSET_CACHE=/path/to/cache` 开启内容寻址缓存，仅保存固定 manifest 和两个运行 JS 文件，每次读取均重新计算 SHA-256；下载损坏时拒绝写入，缓存缺失或损坏时在线重新取得。已有缓存、已安装锁定 npm 依赖时，可设置 `RHMATH_LATEX_OFFLINE=1` 运行 `node scripts/build-rh-latex.mjs dist-rh-latex`，缺失或不匹配即明确失败；不意味着浏览器 WASM 宏包可离线运行。构建回归测试前移到远程运行资源下载之前。生产与独立验收工作流共享按固定运行版本/脚本内容锁定的资源缓存，不缓存用户稿件、凭证或 PDF。若 runner 未启动（空执行步骤），缓存和构建改动无法修复平台故障。

完整 TeX（含 documentclass 或 document 环境）主站按原始输入编译及导出，不擅自注入 CJKutf8 或更改导言区；对普通中文 article/book/report 缺少中文宏包的情况提供建议。Markdown/公式片段仍按原逻辑包装。自动引擎识别文首 magic comment、Elegant/ctex 类、Unicode/CJK 宏包与 Lua 需求；显式选择保留并提示冲突。LuaLaTeX 工程可原样导出至高级编译器，主站不假装支持 Lua 编译。此分析是保守词法识别，不展开宏或推断全部子文件依赖。

主站工程目录导入新增完整工程根目录选择（先预览候选根主文件再确认替换）、依赖目录保留外层目录名/自定义前缀、严格 UTF-8 主文件读取、附件下载。打开主文件前检查与现有依赖的路径冲突；保存未修改子文件时保留原 Blob 字节（BOM、CRLF 不被 textarea 归一化覆盖）。实际修改后的子文件按 UTF-8 文本重新编码；主文件 textarea 仍可能归一化行尾和 BOM。主站继续要求根目录主文件，不自动重写嵌套目录的引用；嵌套主文件建议使用独立高级编译器。

主站依赖文件管理新增可折叠目录树、路径筛选、按文件移动/重命名及复制。操作保留不可变 File 对象字节，检查路径冲突与工程大小限制；移动仅提示最多 20 处旧路径字面匹配，不自动重写源文件，也不保证发现宏生成的路径。工程改动使旧 PDF 及引用索引失效；编辑中须先保存或关闭子文件。真实浏览器复制/移动后 ZIP 字节核对已加入验收脚本，尚待运行。

在线环境自检扩展为四个固定公开样例：pdfLaTeX/XeLaTeX 基础公式、pdfLaTeX CJK（显式加载 arphic）、XeLaTeX ctex/Fandol 多文件。每项新建独立引擎，单项失败继续后续项；整体超时 240 秒，取消后未执行项目不计通过。报告只含固定样例结果、PDF 字节数与错误类别，可下载；不包含私人稿件、附件或引擎详细日志。PDF 头尾与日志检查不等于验证全部中文字符；Elegant 原版及浏览器完整验收仍独立。

在线自检增加远程 BusyTeX WASM 文件头检查（Range 0–7，若服务器返回完整响应也仅读取前八字节并取消流，允许 200/206，检查 MIME 和 WASM v1 魔数；不等同完整 WASM SHA-256 或编译成功）。即使检查失败仍尝试实际引擎。四项固定公开样例通过本地 PDF.js 提取并核对英文、中文及子文件标记；PDF 结构、日志或固定文本任一不通过均不标记成功。不读取当前私人稿件，不上传内容。真实浏览器验收仍待运行。

编译日志分为明确工程相对路径和行号的可定位诊断、无法确定归属的普通错误/警告；不再从无文件名的 TeX l.N 猜测主文件位置，即使单文件工程也可能在系统宏包中报错。支持中文/空格路径、去重、日志首尾限额及草稿修改后诊断失效。Markdown 或生成包装文档的行号提示下载编译用 TeX 核对，不映射为原稿行号。

主站新增可选原生 textarea 实时语法高亮与行号（非 CodeMirror/Monaco）。装饰层仅通过文本节点及固定类别渲染，不接收输入；原 textarea 保留已有编辑、补全、保存、编译与诊断逻辑。开启时采用不折行源码视图及同步滚动，超过 48000 字符/3000 行、中文输入法组合或系统高对比度时回退普通编辑。主文件、子文件均支持。无需增加 npm 依赖；真实移动端滚动、字体对齐及浏览器回归仍待验收。

主站及独立高级编译器共享可选 `rhmath-project.json`（原生 RHMath 格式 v1，最大 8 KiB，计入文件数量/大小限制）。默认不导出清单，普通 ZIP 保持原有结构；勾选后保存主文件、模式、引擎及模板，高级版另存宏包集与 Biber/BibTeX/MakeIndex。导入时严格白名单校验，清单不进入 TeX 输入，明确确认后才恢复配置；拒绝缺失主文件、未知字段、文献后端冲突、无效编码及保留路径冲突。不记录 API、密钥、URL 或执行命令，不触发自动编译。主站无法恢复 LuaLaTeX 及高级文献/索引功能；高级版原始 Markdown 工程需先从主站导出可编译 TeX ZIP。未经过浏览器实际导入验收。

高级工程导入主站并确认恢复配置后，额外保留 LuaLaTeX、宏包集、文献及索引参数，随当前本机工程和命名副本保存，并在勾选配置清单时原样带入重新导出的 ZIP（主文件名可变化）。未验收的高级流程禁止在主站误编译；可以显式清除迁移配置或选择主站引擎（只清除 Lua 标记，文献/索引设置仍保留）。载入新模板/示例/主文件或另一个工程时清除旧迁移配置。高级版恢复没有文献设置的清单时，宏包集回默认、文献和索引关闭并提示重新核对；Auto 引擎采用主文件静态建议。未勾选清单时导出需确认不会携带高级配置。旧 IndexedDB 快照保持兼容。

高级编译器的可选工程配置清单现在记录主文件目录编译设置（`advanced.scope: "main"`）；缺省/旧版清单为工程根目录。主站仅支持根级主文件，遇到声明嵌套主文件的清单明确拒绝并提示高级版，不自动更换入口。旧版本严格字段校验器可能拒绝新增字段，请使用更新版或不含清单的 ZIP。

## LaTeX 发布静态资源门禁

`node scripts/verify-rh-latex-dist.mjs dist-rh` 校验独立 LaTeX 页面、工作台 bundle、3 个 TeX JS 资源及固定版本清单、PDF.js 主模块/worker/许可证、CMap/ICC/字体/WASM 目录，拒绝缺失、空文件、符号链接和超过 Pages 单文件 25 MiB 的相关资产；对 3 个 TeX JS 资源重新校验大小与 SHA-256。主站构建和生产发布前执行门禁；发布后新增 HTML 和 PDF.js 主资源的字节比对，PDF.js 非哈希命名资源采用 no-cache。生产 Cloudflare 令牌和账号仅注入授权检查、D1 迁移、发布步骤，不注入安装依赖或构建步骤。门禁测试使用合成文件，不代表真实 WASM 或整个站点容量验证；当前 Actions 运行器启动故障尚未解决。

主站 Siglum 0.2.2（上游标签 v0.2.2，提交 328cd9f01ce94948282d86f6039ed55c69d99863）初始化存在模块全局 Worker，取消时 unload 不会终止尚未完成的网络/WASM 初始化。新增初始化互斥门禁：取消或超时立即允许编辑/保存，但旧 init 未结束前拒绝新编译及自检；结束后再次释放旧实例。若上游网络初始化永久挂起，需保存工程后刷新；不声称可中断所有上游请求。接入 onProgress 阶段提示，不显示伪造百分比；旧任务回调被忽略。上游 fetchTexLivePackage 返回包或 null，additionalFiles 在传输前由引擎复制；未更改其行为。测试覆盖模拟异步引擎竞态，真实 WASM 待验收。

主站引擎生命周期门禁由 init 扩展为完整单次操作（创建、初始化、字体/宏包预扫描、编译、清理），自检及重试共用门禁。依据固定 Siglum 0.2.2 源码，unload 不会撤销未结束的上游异步操作，且直接终止活跃 worker 时仍可能有宏包回调向空 worker 发送消息。因此取消/超时立即放弃结果并恢复编辑/保存，旧引擎自然结束后统一 unload；其间不可新开编译。不是硬中断，网络与计算可能继续；如永久挂起须保存后刷新。通过覆盖公开 generateFormat() 禁止本工作台每次单文件编译成功后的可选后台格式生成，避免卸载后重新创建 worker；不删除已存在的上游磁盘格式/aux 缓存，也不声称关闭所有上游后台任务。测试为异步模拟，实际 WASM 尚待验收。

主站增加默认关闭的实验性“独立编译会话”：每次编译或固定自检样例在独立同源 srcdoc iframe 中加载固定 session.js，父子消息核对来源窗口、源站和协议，用户源码只通过结构化消息传递、不拼接 HTML，不上传到其他编译服务。停止/超时移除 iframe、取消父端监听并拒绝旧结果；是否真正中止全部上游网络请求取决于浏览器，不能保证，仍需真实浏览器验证 iframe Worker 和 OPFS 兼容性。该 iframe 并非安全隔离边界；常规模式保持默认，实验失败可手动关闭，不自动降级。构建和发布门禁检查 session.js；真实浏览器验收新增取消后立即重新编译并核对 PDF 内容。

主站文献兼容性：固定 Siglum v0.2.2（328cd9f01ce94948282d86f6039ed55c69d99863）worker.js 的真实编译流程自动调用 bibtex8 并进行后续 TeX 轮次，Biber 明确不内置。此前将迁移清单的 BibTeX 与 Biber 一律拦截，现允许仅启用 BibTeX 的根级工程尝试编译，保留高级设置以供 ZIP 往返；不强制执行与源码无关的后端，不改写源码，LuaLaTeX/Biber/MakeIndex 仍明确引导高级版。静态依赖检查区分传统 BibTeX、biblatex 的显式 BibTeX 后端与默认 Biber；LuaLaTeX 稿件可继续检查依赖而非在检查阶段被拒绝。主站浏览器回归加入真实配置 ZIP 恢复与双引擎 PDF 文献、编号核验。上游源码支持不是本站 WASM 实编通过；生产部署仍受阻。

主站接入固定 Siglum 0.2.2 返回的 `syncTexData`，常规/独立会话均传递，原始文本限 24 Mi 字符。复用高级版保守 SyncTeX v1 点解析（仅标准单位与页面坐标），原始 TeX 与实际编译源码完全一致时支持主/子文件光标到 PDF、双击 PDF 近似回到源码；生成 Markdown/片段只可下载 SyncTeX 和编译用 TeX，不猜测编辑行号。源码/子文件草稿变更清除当前结果，旧 PDF 仍仅在上次成功区；完全相同会话缓存附带 SyncTeX。渲染共享高级版像素限额。不是完整 libsynctex 实现，浏览器真实 WASM/坐标定位仍待验收。

主站内置 PDF 预览复用高级版目录/正文搜索组件，提供内部书签页码导航、指定页范围文本搜索（最多100页，每页262144字符），取消/换稿隔离；深层书签达到深度限制明确提示不完整。连续异步书签点击只允许最后一次结果生效，主站手动翻页、SyncTeX 跳转会取消待处理的目录跳转；换页先移除旧画面，避免页码与旧页不符。原生预览切换内置预览时排队一次光标定位，加载后执行，不需第二次点击。超出标准 PDF 页面范围的 SyncTeX 点不绘制、不反向跳转。共享模块新增回归，主站浏览器脚本新增搜索与切换定位验收，真实浏览器尚待运行。

源码编辑安全修复：补全替换整个显式命令/环境名（包括光标右侧后缀），保留已有花括号、可选参数和星号；扫描注释、转义、行内 verb 及常见逐字环境，禁止在不确定上下文中插入。环境闭合仅允许 begin 后同一行无正文，且后续不存在明确同名 end（保守拒绝，不自动重写现有证明）。补全/静态诊断操作核对当前子文件身份、源码及模式，避免相同文本的不同章节被错误跳转。不是完整 TeX 解析器，不处理自定义 catcode 或宏展开；实际编译仍需验证。

新增原创 `ctexbook` 中文书稿模板（XeLaTeX/Fandol、独立章节、目录、定理和公式交叉引用），不依赖 Elegant 类，不冒充 Elegant 原版。根据固定三种 Elegant 类的源码声明，新的 Elegant 入口显式选择 `bibend=bibtex`，并在文档类之前向 ctex 传递 `fontset=fandol`；不修改已有用户稿件。原版仍需完整 TeXGyreTermesX 或 TeX Gyre Termes/Heros 字体及宏包，浏览器 BibTeX/biblatex 组合未验收。静态检查报告原版字体需求与文献后端风险，默认 Biber 仍建议高级编译器。增加 ctexbook 原生验收与主站浏览器验收步骤。本机从模板模块生成真实四页 PDF（34148 字节）；目录、中文证明、公式编号 1.1 与最终日志已核查。不是 WASM 验收。

主站编译、依赖检查与编译用 TeX/ZIP 导出共享异步引擎规划：从实际主文件追踪明确的根相对 input/include、项目内 usepackage/RequirePackage、documentclass/LoadClass；最多100个依赖，每个文本最大1 MiB，循环引用只扫描一次，未引用的备选章节不参与引擎选择。显式主文件声明及手动引擎优先，子文件 magic 注释不覆盖；Lua 自动识别可导出高级工程。只做静态扫描，动态宏名、条件分支、搜索路径及间接系统宏包不保证识别；不改写源码。中文 arphic 预取排除注释、逐字与双反斜杠示例，但仍保守扫描全部已导入 TeX 文本以兼容动态引用。规划期间锁定工程修改。新增回归测试，真实浏览器待验收。

工程导入入口校验：清单指定的主文件必须为有效、非空、大小合规的根级 UTF-8 文件；不再静默选用其他文件。选择其他可用主文件会取消不匹配的恢复选项；确认导入再次校验所选文件和配置对应关系，未恢复配置时重置自动引擎及 paper 默认模板，避免沿用前一工程。主入口扩展名变更在替换确认中明确提示，不自动重写依赖路径。新增独立回归与浏览器失败路径测试；真实浏览器待验收。

编译缓存失效修复：主站和高级版一旦真正开始新编译（强制或非缓存命中），即撤销旧成功结果的复用资格，失败、取消、超时后普通编译须实际重跑。主站仍可独立下载上次成功 PDF，不把它当作当前成功结果。主站缓存按 PDF 字节、日志和 SyncTeX 文本的保守 UTF-16 字节估计合计限制 30 MiB；高级版先检查输入类型与合计容量再复制，避免超限 SyncTeX 的预复制；发布成功后才记忆缓存。此限制只约束缓存产物，不是整个浏览器内存限制。新增高级版独立测试并纳入主站构建门禁；真实 WASM 待验收。

在线环境自检读取部署清单时限制解码后正文 16 KiB，按清单声明大小逐块读取每个 JS 资源（单文件最大 25 MiB），超过或不足立即失败并清理 reader；核对固定上游清单 SHA-256，而非仅验证摘要格式。禁止资源重定向，不将自检误称为完整 WASM 哈希检查。浏览器验收修复异步依赖扫描后的快照编辑时序、重载后折叠附件面板及子文件保存等待，仍需真实浏览器运行。

主站故障报告：将引擎返回错误与实际 TeX 日志分开保留，未返回日志时仍可下载真实错误信息，不伪造 file:line。日志保留首尾约 4 Mi 字符、错误首尾约 1.2 万字符、页面仅显示约 16 万字符，截断明确提示；诊断与建议扫描首尾并丢弃切断的半行，避免将截断后缀误认为真实文件行号。未定位错误保持不猜测行号，Class Warning 纳入警告，错误消息含 warning 字样不再误分类。新增逻辑测试，非真实浏览器验收。


## 统一 BusyTeX 固定资源安装（受信发布环境，显式授权）

候选 CI 已验证中文 XeLaTeX/LuaLaTeX、同页 pdfLaTeX→XeLaTeX→pdfLaTeX，以及15项固定资源的本地字节（854860625 字节）。这不等于生产已安装。候选工作流仅保留静态桥接及小型上传计划附件；完整资源必须按该工作流从固定构建的容器中提取（参见其 docker cp 循环），不得把上传计划当作实际资源。应使用审核过的固定源码版本及相应的构建产物，不从任意 PR 附件执行代码。

安装前由授权管理员核对 Cloudflare 账号、生产/预览专用桶及其绑定。此安装器仅支持默认 jurisdiction 的 R2 S3 endpoint；不创建桶、不调整绑定、不改变网站默认引擎。先在受信环境安装 boto3==1.43.18、botocore==1.43.18，并使用 Node 22。执行：

- python scripts/install-rh-unified-r2.py <完整资源目录> （默认预演，重新核验全部本地固定字节，不请求 R2）
- python scripts/test-rh-unified-r2-install.py （SDK Stubber 契约回归，不请求 R2）

需要实际安装时，从受信环境的秘密管理器注入 RHMATH_R2_ACCOUNT、RHMATH_R2_BUCKET、RHMATH_R2_ACCESS_KEY、RHMATH_R2_SECRET_KEY；凭据只授权目标独立桶，不写入仓库、聊天、命令行或日志。RHMATH_R2_CONFIRM 必须等于固定版本 texlyre-busytex-assets-v1.4.1-rhmath-zh-v1 与冒号及目标桶名的拼接。确认实际配置、操作预算与目标后，管理员显式执行 python scripts/install-rh-unified-r2.py <完整资源目录> --apply。

安装器先验全部资源，然后依次读取并核对固定对象。仅对象确实缺失时，使用 PutObject 的 If-None-Match: * 和 Content-MD5 条件创建；无论写入成功或返回不明确，必须再次按完整流 SHA-256、长度、类型、版本元数据核验。已有对象不覆盖，异常停止，已写对象保留。部分成功后可重新执行；损坏对象须独立人工处置，脚本不删除。依据 Cloudflare R2 S3 条件操作与兼容性文档：https://developers.cloudflare.com/r2/api/s3/conditional-operations/ 。SDK 请求契约测试并非真实 R2 写入验证。

完成安装后仍须独立验证 Pages 生产绑定 RHMATH_BUSYTEXT_ASSETS 与 RHMATH_BUSYTEXT_RELEASE，并在可信预览或生产路由启用后运行 scripts/verify-rh-unified-remote.mjs 对实际同源资源全量读回。完整读取约855 MB；明确授权后执行。桥接的发布、默认引擎启用、实际浏览器验收及生产发布门禁是独立步骤；安装器不会自动执行，也不绕过旧 Siglum 验收。当前未实际运行生产安装。
