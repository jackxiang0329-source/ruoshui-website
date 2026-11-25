# 三千弱水 · 数学难题观测站 v2.1.1

新增七项千禧年数学难题及哥德巴赫猜想（共8个专题），QQ 研究交流群 1098718508。黎曼专区功能保持，其他专题为资料及功能预留，不显示虚构压缩率或证明完成率。群号可复制，未设置未验证的加群链接。

Pages：将独立 Pages ZIP 上传至现有独立项目的生产部署，或双击 DEPLOY-PAGES.cmd。Workers：解压整个工程，安装 Node.js 22 LTS，双击 DEPLOY-WORKERS.cmd。需要后台定时采集时使用 DEPLOY-D1.cmd 创建或复用专用数据库 ruoshui-rh-data 并设置 UUID，完成迁移和发布后才会启用15分钟 Cron。已有 D1 配置请继续沿用 wrangler.d1.jsonc，避免基础版覆盖绑定；管理员令牌通过 Wrangler secret 配置。

保留此前所有已实现的黎曼工作区、浏览器自动检查、数据健康、笔记、图谱等功能。未完成 Cloudflare 生产环境和真机浏览器实测。源提交 4aa8e3e5ad5c86a20b40cbb27672be60e9e4af1b。