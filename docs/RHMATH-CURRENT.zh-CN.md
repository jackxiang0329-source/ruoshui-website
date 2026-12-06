# RHMath 当前版本、统一入口与验收索引

> 更新日期：2026-12-06。文档对应源码基线 [`1c2217e438ca7cd2aa72c61e873f55373345996b`](https://github.com/jackxiang0329-source/ruoshui-website/commit/1c2217e438ca7cd2aa72c61e873f55373345996b)。本次文档同步不改变算法、运行时、原始验收结果或生产状态。

## 一、源码合并记录

| PR | 合并提交 | 范围 |
| --- | --- | --- |
| [#2](https://github.com/jackxiang0329-source/ruoshui-website/pull/2) | [356afea](https://github.com/jackxiang0329-source/ruoshui-website/commit/356afea281d81afcaac562bc5d16759306593131) | 综合科研阶段成果 |
| [#3](https://github.com/jackxiang0329-source/ruoshui-website/pull/3) | [de5e1a0](https://github.com/jackxiang0329-source/ruoshui-website/commit/de5e1a01fa744c333ed0c4afb825e58128d489d5) | 统一目录、检索、导航与生成器 |
| [#4](https://github.com/jackxiang0329-source/ruoshui-website/pull/4) | [1c2217e](https://github.com/jackxiang0329-source/ruoshui-website/commit/1c2217e438ca7cd2aa72c61e873f55373345996b) | 六模块同页工作台、54 个新增控件前缀隔离、独立科研生成器一致性修复 |

三个 PR 均已合并。按用户要求先合并源码后持续验收；不将源码合并等同于全量通过或生产发布。

## 二、统一平台入口

目标域名为 https://rhmath.pages.dev；以下为源码路由，不保证最新版已经上线。

| 功能 | 路由 | 执行方式 |
| --- | --- | --- |
| 全功能目录 | `/research-hub.html` | 统一索引、浏览器内检索 |
| 科研计算 | `/latex.html#rhResearchConsole` | 浏览器 Worker，专业任务交接本机 |
| 专业数学 | `/latex.html#rhMathConsole` | 原数学引擎 |
| AI 与 Office | `/latex.html#rhPublication` | 原出版逻辑，模型请求需授权 |
| LaTeX 编辑与预览 | `/latex.html#rhEditor` | 原编辑器与双引擎，存在实编阻塞 |
| 文献证据 | `/latex.html#rhEvidence` | 原综述核心，人工筛选及来源追踪 |
| 科研测量 | `/latex.html#rhMeasurement` | 原量纲及一阶不确定度核心 |
| 轻量计算 | `/research-compute.html` | 同一科研控制器，不加载出版引擎 |
| 独立文献与测量 | `/research-review.html`、`/research-measurement.html` | 保留历史入口 |
| 开放数学与 Lean | `/`、`/open-math/problems/`、`/open-math/local/` | 25 个登记页面，独立验证通道 |
| 本机专业实验室 | `http://127.0.0.1:8765/` | 启动可信服务并显式交接 |

现有目录：90 项浏览器计算、162 项专业算法、13 学科、40 套流程、25 个开放数学登记页面。目录规模不等于独立算法简单相加，也不证明全部专业软件、GPU/HPC 或生产服务均可用。远端源码静态核对有 549 个唯一 DOM 标识。六模块同页复用，不等于共享项目数据、文件、模型配置或密钥已经完成；独立入口及历史链接保留。文献与测量仍分别保存/导出。三站生产部署继续独立。

## 三、真实验收与当前阻塞

| 项目 | 证据与状态 |
| --- | --- |
| PR #2 专业全量执行 | [47611427802](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47611427802)：162/162 专业算法、40/40 工作流、41 套 Python 测试、77 项 JS 测试通过；对象为历史 head `2f2a2ec`，不是对当前 UI 的全量证明。 |
| 最新 main 独立科研 | [47617775461](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775461)：成功。 |
| 独立数学 | [47615909477](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47615909477)：上一合并基线成功；最新合并未见单独数学运行。 |
| 最新 main 浏览器 | [47617775539](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775539)：七项 preflight 成功；`scripts/test-rhmath-research-hub.mjs:19` 检索排序断言失败（实际 /b,/a；预期 /a,/b），构建阻断，未进入完整浏览器编译，full-site 跳过。 |
| 最新原生 TeX Live | [47617775578](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775578)：Actual native result ZIP SyncTeX query mode 失败，Docker 子进程非零退出。 |
| 候选浏览器引擎 | [47615191099](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47615191099)：独立诊断分支；候选 XeLaTeX、SyncTeX、双引擎 BibTeX、中文 pdfLaTeX（PDF 58180 字节）实测通过，ctexbook.cls 缺失阻断后续验收。候选修复未纳入 main。 |
| 最新部署 | [47617775517](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47617775517)：Build and validate website 阶段失败，未发布；此前 [47615470004](https://github.com/jackxiang0329-source/ruoshui-website/actions/runs/47615470004) 明确缺少 CLOUDFLARE_API_TOKEN。 |

新增移动端测量计算、文献项目创建及下载测试已经提交，但最新构建失败使其未执行。不能把新增测试代码、目录、模拟环境、候选结果或源码合并当作真实端到端验收。CPU 计时不等于生产性能；GPU/HPC、真实模型 API、完整中文书稿、共享项目数据及物理手机验收仍需分别核验。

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
- [docs/rhmath-batch-integrity-20261206.zh-CN.md](rhmath-batch-integrity-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-batch-preflight-verification-20261206.zh-CN.md](rhmath-batch-preflight-verification-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-batch-publication-verification-20261206.zh-CN.md](rhmath-batch-publication-verification-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-browser-checkpoint-integrity-20261206.zh-CN.md](rhmath-browser-checkpoint-integrity-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-integrated-science-stability-20261206.zh-CN.md](rhmath-integrated-science-stability-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-literature-identity-verification-20261206.zh-CN.md](rhmath-literature-identity-verification-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-multiphysics-performance-20261206.zh-CN.md](rhmath-multiphysics-performance-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-npz-verification-20261206.zh-CN.md](rhmath-npz-verification-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-process-and-kernel-verification-20261206.zh-CN.md](rhmath-process-and-kernel-verification-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-research-workbench.md](rhmath-research-workbench.md)：现行说明
- [docs/rhmath-scientific-file-integration-20261206.zh-CN.md](rhmath-scientific-file-integration-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-shared-input-performance-20261206.zh-CN.md](rhmath-shared-input-performance-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-stream-verification-20261206.zh-CN.md](rhmath-stream-verification-20261206.zh-CN.md)：历史验收档案（保留原对象及原结论）
- [docs/rhmath-verification-20261205.zh-CN.md](rhmath-verification-20261205.zh-CN.md)：历史验收档案（保留原对象及原结论）

本次范围为完整递归 Git 树中的全部 20 份既有 Markdown 文档和新增本索引；原始 JSON 审计证据、第三方许可、上游来源及依赖清单保持原样。
