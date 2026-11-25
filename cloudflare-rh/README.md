# 黎曼观测站 1.2.0
Workers：解压后安装 Node.js 22 LTS，双击 DEPLOY-WORKERS.cmd；或 npm install && npm run deploy。首次按提示登录本人 Cloudflare。Pages 请使用单独的 v1.2 Pages ZIP，内含 _worker.js 和 _routes.json，直接上传到既有 Pages 项目的新部署。自动刷新默认 60 秒，支持 30/60/120/300 秒及暂停，前台恢复立即检查，失败退避重试。上游无新提交时数据不会变化。真实云端及浏览器行为尚需验收。
