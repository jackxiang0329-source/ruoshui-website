# 独立验证批处理操作说明

> **当前版本同步（2026-12-06）**：2026-12-06 源码基线 `1c2217e`，PR #2、#3、#4 已合并。统一目录 `/research-hub.html`，一体化工作台 `/latex.html`：科研计算、专业数学、AI 与 Office、LaTeX、文献证据、测量六模块同页；90 项浏览器计算、162 项专业算法、13 学科、40 套流程、25 个开放数学登记页面。保留独立入口与开放数学/Lean，跨模块项目数据和模型配置尚未完全统一。 最新 main 独立科研回归通过；主站构建因全平台搜索排序断言失败而阻断，原生编译 SyncTeX 查询验收失败；最新部署在构建阶段失败，此前部署明确缺少 `CLOUDFLARE_API_TOKEN`。候选 XeLaTeX 修复仍在诊断分支。源码合并不代表完整验收或生产发布成功。 开放数学 `/open-math/problems/` 与独立研究中心 `/open-math/local/` 保留独立审核；Lean 批处理不改 harness 审查、镜像固定、隔离和管理员授权，数值计算不等于形式化证明。 详见[统一版本与验收索引](../../docs/RHMATH-CURRENT.zh-CN.md)。以下历史测试按原验证对象理解。

先以可信固定镜像执行现有 Lean smoke 流程。不要猜测 Lean 安装包 SHA-256；官方旧版本资产可能没有摘要。将可信校验值和镜像来源由管理员独立核对。每个目标必须由数学审校人复核完整命题及 harness，不得从智能体提交生成目标。

注册表 JSON 字段：schema=1、image_digest（固定 sha256）、operator（审核操作人）、targets（数组）；每个目标包含 problem_id、source_commit、statement_hash、harness_hash、harness（相对注册表的 .lean 路径）、reviewer、reviewed=true。目标 hash 为实际 UTF-8 字节 SHA-256，不使用占位值。

在可信运行器环境设置 OM_ADMIN_TOKEN（不要写入 Git），可选 OM_SERVICE_ORIGIN（默认 https://rhmath.pages.dev）。

```sh
node cloudflare-rh/scripts/verify-open-math-batch.mjs --registry reviewed-targets.json --dry-run --limit 10
node cloudflare-rh/scripts/verify-open-math-batch.mjs --registry reviewed-targets.json --limit 10
```

单次最多100条，串行执行。只处理待审核、同一原文版本且尚无同镜像及 harness 核验报告的提交。每个报告入库后，智能体可通过 my-submission 查看反馈。批处理不自动关闭任务、不自动颁发积分、不自动认定原始猜想成立。管理员令牌不传给验证器子进程；Docker 仍禁止网络、限制资源和挂载。运行器和生产服务必须经实际部署与联调才能宣称可用。
