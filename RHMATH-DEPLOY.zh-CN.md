# 三千弱水 · 数学难题观测站：部署入口

当前发布：**v3.3.0**（2026-11-25）。正式站点：https://rhmath.pages.dev/ 。生产分支 `main`。数学爱好者交流群：1098718508。

## 下载与部署

- [Windows 完整部署包](releases/rhmath-local-v3.3.0.zip)：解压后安装 Node.js 22 LTS，双击 `START-LOCAL.cmd` 本地预览，双击 `DEPLOY-RHMATH.cmd` 更新现有 rhmath Pages 项目；`COLLECT-INDEPENDENT.cmd` 用于已有 Lean Git 仓库的本地统计。
- [Cloudflare Pages 直接上传包](releases/rhmath-pages-v3.3.0.zip)：登录 Cloudflare 控制台，选择本人账户下已存在的 rhmath，创建生产部署后上传 ZIP。无需重新创建域名或项目。
- 从源码部署：根目录运行 `node scripts/build-rh.mjs`，再执行 `npx --yes wrangler@4 pages deploy dist-rh --project-name rhmath --branch main`；也可双击 `deploy-rh.cmd`。独立工程位于 `cloudflare-rh/`。

GitHub Actions 工作流 `.github/workflows/deploy-rh-observatory.yml` 需有效的 Cloudflare 账户 ID、Pages Edit API Token（GitHub Secrets）及可用 runner。最终上线状态以 Cloudflare 和 https://rhmath.pages.dev/api/health 的实际响应为准。不要覆盖 sqrs 或其他项目。

## 版本与历史

- v3.3.0：山东大学李嘉旻、刘建亚 2026-11-13 条件性哥德巴赫证明专题；新增论文入口、GRH(N) 与谱假设 S/R 证据卡、定理 1.1/1.2、五步证明路线、1+1.9 历史研究和待解任务。50 项研究资料；不将条件性结论视为已解决。原文：https://mrc.sdu.edu.cn/info/1018/2193.htm 。源码提交 498900647ec75faf345e32c28cc26da469a291be。
- v3.2.0：杨–米尔斯存在性与质量间隙分开记录、Navier–Stokes A/B/C/D、独立扫描报告与 GitHub PR Diff。
- v3.1.0：数学爱好者交流群名称与八大难题资料索引，独立源码样本。
- v3.0.0：双源前沿、工程分析、Mathlib 基准、导入竞赛数据。
- v2.2.0 及此前：视觉重构、数学难题专题、自动刷新、研究工作台及初期部署工程。

为减少主分支重复文件，旧 ZIP、旧单页发布副本和过时的发布说明已从当前目录移除。完整历史仍在 Git 中，[清理前的固定提交](https://github.com/jackxiang0329-source/ruoshui-website/tree/7c2aa79805f3f120c9d2c488da216250be824dc9) 可用于下载旧包或查阅旧说明。此后发布包仅保留当前完整包和 Pages 直传包，不重复积累历史版本。

## 定时采集说明

Pages 本身不执行 Cron。专用 Worker 与 D1 方案保留于 `cloudflare-rh/`（`DEPLOY-D1.cmd`、`schema.sql`、`scripts/setup-d1.mjs`）。已有 D1 配置应继续沿用，勿以基础 Worker 覆盖原绑定；管理员令牌通过 Wrangler secret 配置。当前发布尚未完成真实浏览器及生产环境验收，独立词法统计也不等于 Lean 内核核验或官方竞赛评分。

## 源码目录规范

唯一现行观测站源码：`cloudflare-rh/public/`（网页与数据）、`cloudflare-rh/src/worker.js`（API）、`cloudflare-rh/scripts/`（构建及采集）。旧 `rh-observatory/`、旧 `cloudflare-rh/pages/` 不再参与构建，已删除；如需查看可访问[第二次精简前的固定提交](https://github.com/jackxiang0329-source/ruoshui-website/tree/84f355a9f02454a25a28c119c28be669cdbb7295)。构建产物 `dist-rh/` 和 `dist-pages/` 不提交 Git。两种部署入口与现行压缩包保持兼容。其他 SQRS、AI 聊天和学习模块保持独立，不纳入此处清理。
