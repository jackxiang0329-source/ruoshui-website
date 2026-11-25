# 黎曼观测站 v2.0 发布说明

- Pages: releases/ruoshui-rh-pages-v2.0.zip，上传到既有独立 Pages 项目的新部署（不是 Workers ZIP）。
- Workers: releases/ruoshui-rh-cloudflare-v2.0.zip，解压后双击 DEPLOY-WORKERS.cmd。
- 后台无人访问时的定时采集：使用完整工程中的 DEPLOY-D1.cmd，创建或复用 ruoshui-rh-data，输入该数据库 UUID 后初始化并发布专用 Worker。每15分钟触发一次。后续升级请继续使用 wrangler.d1.jsonc 配置，避免移除 D1 绑定及 Cron。
- 管理员手动采集：可选 npx wrangler secret put ADMIN_TOKEN --config wrangler.d1.jsonc，不得把令牌提交到 GitHub。
- API /api/health 返回版本及 D1 绑定存在与否；/api/status 返回健康数据或按访问探测结果。
- 仅发布已核实的 Core 1–13 快照，不伪造实时模型排行。完整中文证明、全站双语、全量实时竞赛接口、PWA 安装及 Cloudflare 实际生产验收尚未完成。D1 替代独立 KV，不需要额外缓存资源。
- 静态语法、109个页面 ID、5项模拟路由检查、186个历史提交数据完整性、ZIP DEFLATE 与 CRC 已校验。未运行真实浏览器和 Cloudflare 生产环境测试。
