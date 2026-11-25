# 黎曼观测站 v2.0

基础版 Workers：安装 Node.js 22，解压后双击 DEPLOY-WORKERS.cmd 或 npm install && npm run deploy。默认无 D1，实时代理及浏览器自动刷新可用。

定时采集版：npx wrangler d1 create ruoshui-rh-data（或复用此专用数据库），复制 UUID，执行 node scripts/setup-d1.mjs UUID，再 npx wrangler d1 execute ruoshui-rh-data --remote --file schema.sql --config wrangler.d1.jsonc，最后 npx wrangler deploy --config wrangler.d1.jsonc。每15分钟采集一次。管理员手动采集可选 npx wrangler secret put ADMIN_TOKEN --config wrangler.d1.jsonc。不要公开令牌。未绑定数据库或没有执行迁移时，状态页提示未采集。持久化缓存由 D1 实现，未额外创建 KV 以降低复杂度。免费额度以账户实际使用为准。

Pages：运行 node scripts/build-pages.mjs 或使用 Pages 发布 ZIP，上传到已有独立 Pages 项目。支持代理和前台刷新，但 Pages 本身不运行 Cron；可另建 Workers 定时采集版并在同一 Pages 项目绑定 DB。不要覆盖 sqrs。

已实现独立工作区、全站搜索（仅已加载数据）、版本对比、每日提交报告、代码索引导读、直接依赖图、核心板块历史快照、健康状态、管理员手动采集、本地笔记收藏、PWA基础支持、导出。全量竞赛实时排行榜暂无已验证接口；中文导读不是完整翻译；导航语言切换非全站双语；PWA 安装行为、实际定时采集和 Cloudflare 生产发布均待实测。