# 弱水短链接 · 首版部署与验收
原生 MIT 实现，独立数据库 SHORT_LINK_DB，默认关闭。禁止复用 ACCOUNT_DB、研究 DB 或预览/生产数据库。
- 入口 /toolbox/short-links.html；跳转 /s/<slug>；API /api/short-links/create、list、revoke。
- 生产及预览分别创建 D1、执行 cloudflare-rh/short-links-migrations/0001_short_links.sql、绑定 SHORT_LINK_DB。
- 设置独立 Secret SHORT_LINK_ADMIN_TOKEN（至少 32 个高熵字符，不得使用站点通用管理员密钥）；启用 RUOSHUI_API_GATE=1 且配置原有读/写/敏感限流；确认环境隔离后才设置 RUOSHUI_SHORT_LINKS=1。
- 公开 GET 跳转原子计数、HEAD 不计数；禁用后缀永不复用；无服务器端目标探测。网址校验仅限制协议与明显非公开主机形式，不是恶意内容或 DNS 安全审查。
- 访问量指 GET 跳转次数，不代表真实独立访客。列表上限 200。日志与隐私依 Cloudflare 配置另行审计。
- 当前管理员创建模式，不开放匿名注册。开放创建前须接入账号归属、Turnstile、配额、举报与审核、目标信誉检查；独立域名需确认 DNS、TLS、路由与安全边界。
- 回归：node --experimental-sqlite scripts/test-ruoshui-short-links.mjs；完整构建 node scripts/build-rh.mjs。真实预览绑定、浏览器验证及生产发布单独验收；不能将源码存在视为上线。
