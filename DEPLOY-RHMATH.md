# RHMath 完整源码部署包（Windows）

本 ZIP 是整个固定版本仓库，而非引导包。无需另外下载 RHMath 源码。请完整解压，保留原始 `ruoshui-website-<40位提交SHA>` 文件夹名称。

1. 安装 Node.js 22 LTS（已有 Node 25 可尝试）。
2. 双击根目录 `DEPLOY-RHMATH.cmd`，输入新签发的 Cloudflare API Token（隐藏输入）。
3. 已预填账户 ID 与 D1 数据库 ID；脚本先验证 D1 确实存在，再检查 Pages 生产环境的 DB 绑定。若 DB 绑定缺失，会先通过 D1 API 验证数据库，再通过 Cloudflare Pages PATCH API 添加 DB 绑定并回读确认；若现有 DB 指向其他数据库则停止，不会自动切换或覆盖。令牌需有 Pages Write、D1 Read/Write。
4. 核对终端显示的账户、数据库和版本，输入 Y 后才开始构建、D1 0002—0009迁移、上传及13项生产只读验收。
5. 若失败，不要视为已部署；保留终端错误信息，勿发送密钥。

包含前后端、128个固定语料分片、Lean 原件快照、数据库迁移、自动研究及核验脚本、部署验收脚本。不包含 Node.js、Wrangler npm 缓存、私有 API 密钥或已验证的 dist-rh。构建与发布仍需网络及 Cloudflare 权限；Agent/Lean 后台还需独立配置。旧 releases 目录中的历史压缩包不是本版本的入口。
### D1 绑定自动修复
如果生产环境尚无名为 `DB` 的 D1 绑定，部署程序会先验证指定 D1 UUID，然后只为生产环境补上 `DB` 绑定，保留其他 D1 绑定。若 `DB` 已指向另一数据库，则拒绝修改并停止；请先人工核对。绑定成功后重新读取 Pages 项目，只有确认 UUID 一致才继续迁移。

源码 ZIP 不含 `.git` 目录；部署器会直接使用压缩包原始提交 SHA，不会为了读取 Git 元数据启动无意义的 Git 子进程。

### 修复上传成功但所有数据库接口 503
根目录 wrangler.toml 属于 ruoshui-chat，不能用于 rhmath。发布脚本将已构建 dist-rh 复制到独立临时目录，确保不存在任何 Wrangler 配置及部署重定向，使用已验证的 Pages 控制台生产绑定发布，随后检查 13 项线上接口。若已有成功构建的 dist-rh，双击 REPAIR-RHMATH-D1.cmd 即可仅重新发布，不再执行构建或 SQL 迁移；仍需输入已有令牌并确认。修复脚本不会修改其他站点或覆盖冲突数据库绑定。
