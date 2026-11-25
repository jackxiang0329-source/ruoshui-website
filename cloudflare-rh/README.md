# 三千弱水 · 数学难题观测站 v3.3.0

正式站点：https://rhmath.pages.dev/ 。完整部署说明见 [统一部署入口](../RHMATH-DEPLOY.zh-CN.md)，本版本说明见 [v3.3.0](../RHMATH-v3.3.zh-CN.md)。

本目录是当前生产源码。 `public/` 为网页与数据，`src/worker.js` 为后端接口，`scripts/build-pages.mjs` 从当前源码构建部署目录。Windows 可双击 `DEPLOY-PAGES.cmd` 发布既有 rhmath 项目的 main 生产分支；`COLLECT-INDEPENDENT.cmd` 运行本地独立源码分析。

Workers 与 D1 独立方案保留：`DEPLOY-WORKERS.cmd`、`DEPLOY-D1.cmd`、`schema.sql`、`scripts/setup-d1.mjs`。已有 D1/Cron 绑定请使用原配置，不要用基础版覆盖；Pages 本身不执行 Cron。当前源码无需依赖任何旧发布 ZIP。
