# rhmath.pages.dev 正式生产部署

本次目标仅为 Pages 项目 rhmath，不修改原 sqrs、ruoshui-rh 或 claymath 项目。生产分支 main。GitHub Actions 已配置为精确验证 rhmath.pages.dev 的项目及生产分支，并在发布后检查首页及 /api/health。

若 Actions 无法运行，登录 Cloudflare 控制台选择已存在的 rhmath Pages 项目，创建 Production deployment，上传 releases/ruoshui-rh-pages-v2.1.1.zip（文件内容无旧域名依赖）。不要部署至 main 预览分支。若使用本地仓库，在根目录双击 deploy-rh.cmd；或进入 cloudflare-rh 双击 DEPLOY-PAGES.cmd。首次需本人在浏览器完成 Cloudflare 登录。若 rhmath 已被他人占用、项目并非本人账号或生产分支不是 main，先确认项目归属和设置，不应擅自覆盖其他站点。

Pages 不启用 Cron；原 D1 专用 Worker 的名称和绑定保持不变。若需后台定时采集，请在 rhmath Pages 中按需求绑定同一专用 D1，保留原采集 Worker。实际域名分配、生产上线与账户权限必须以 Cloudflare 返回结果为准。
