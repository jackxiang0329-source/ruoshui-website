# RHMath 完整源码部署包（Windows）

本 ZIP 是整个固定版本仓库，而非引导包。无需另外下载 RHMath 源码。请完整解压，保留原始 `ruoshui-website-<40位提交SHA>` 文件夹名称。

1. 安装 Node.js 22 LTS（已有 Node 25 可尝试）。
2. 双击根目录 `DEPLOY-RHMATH.cmd`，输入新签发的 Cloudflare API Token（隐藏输入）。
3. 已预填账户 ID 与 D1 数据库 ID；脚本会用 API Token 核对 rhmath Pages 项目及既有 production DB 绑定。
4. 核对终端显示的账户、数据库和版本，输入 Y 后才开始构建、D1 0002—0009迁移、上传及13项生产只读验收。
5. 若失败，不要视为已部署；保留终端错误信息，勿发送密钥。

包含前后端、128个固定语料分片、Lean 原件快照、数据库迁移、自动研究及核验脚本、部署验收脚本。不包含 Node.js、Wrangler npm 缓存、私有 API 密钥或已验证的 dist-rh。构建与发布仍需网络及 Cloudflare 权限；Agent/Lean 后台还需独立配置。旧 releases 目录中的历史压缩包不是本版本的入口。