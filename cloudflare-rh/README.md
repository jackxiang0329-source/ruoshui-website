# 三千弱水 · 黎曼观测站 — Cloudflare 完整工程
Workers：解压整个工程，安装 Node.js 22 LTS，双击 DEPLOY-WORKERS.cmd。首次按提示在浏览器登录 Cloudflare。部署 ruoshui-rh，勿覆盖其他项目。或 npm install 后 npm run check、npm run deploy。网址以 Wrangler 实际输出为准。Worker 入口提供健康检查 /api/health 和六个白名单公开 JSON 接口的缓存转发。无需数据库或额外 API 密钥。
Pages：双击 DEPLOY-PAGES.cmd；或控制台新建 Pages Direct Upload 项目，上传 public 文件夹，或者单独的 ruoshui-rh-pages-assets.zip。不要把整个工程 ZIP 上传到 Pages 静态资源入口。已有 Git 集成项目按原有部署方式发布。Pages 无 Worker 转发，浏览器尝试公开接口。
Workers Git 集成：仓库 jackxiang0329-source/ruoshui-website，根目录 cloudflare-rh，部署命令 npx wrangler deploy。
内置 186 个历史数据点，在线图谱按需加载。JS 语法、页面 ID、Worker 模拟路由和 ZIP 解压 CRC 已检查。未验证真实 Cloudflare 部署或完整浏览器行为。源版本 220417c9576051b634db1332faf9b636ae153b16。