# RHMath 媒体下载（Cobalt）
独立可选工具：`/toolbox/media.html`。沿用 [Cobalt](https://github.com/imputnet/cobalt) 官方 [API 协议](https://github.com/imputnet/cobalt/blob/main/docs/api.md)，不复制 AGPL-3.0 上游代码至 MIT 网站，不使用官方公共实例绕过验证。若修改或分发上游，按其许可提供对应源码及声明。

管理员按 [官方自部署说明](https://github.com/imputnet/cobalt/blob/main/docs/run-an-instance.md) 在独立 Linux/Docker 主机部署固定版本，配置有效 HTTPS 域名、API key、请求与下载限额、并发、流量预算、出站网络保护、升级和日志隐私策略。实例需允许浏览器访问其签名下载链接；媒体文件不经 RHMath Worker。仅公开且有下载许可的内容，禁止绕过 DRM、登录和付费限制。

在既有 rhmath Pages 生产环境配置：
- COBALT_API_URL：独立授权实例 HTTPS 根地址，不带查询或路径。
- COBALT_API_KEY：实例 UUID v4 格式 API key，作为 Secret。
- RHMATH_MEDIA_ACCESS_TOKEN：另行生成至少 24 字符高熵访问口令，作为 Secret；仅分发给授权用户。不是上游 API key。
未配置则返回 503。可用性探测仅代表配置齐全，非真实后端健康检查。服务端不主动记录下载链接或保存历史；上游及基础设施日志另行管理。公开开放前需要独立的身份/限流方案，不能把共享口令公开发布。

本轮实现视频、音频、无声视频、画质、音频格式、单链接及多媒体选择、取消和错误提示。支持平台以实例版本为准，RHMath 额外实施域名允许清单，不承诺小红书。local-processing 暂不支持。测试：node scripts/test-rhmath-media.mjs（模拟上游，非真实下载）。真实验收需授权实例和可合法下载样本，检查桌面/手机、网络/超时、限流、签名链接、服务成本和无关功能回归。生产发布继续保留原门禁。

新增高级画质、音频码率、命名、可选元数据移除，以及经同源口令鉴权的实例状态探测。探测仅返回受限版本和平台列表，不转发上游密钥，不证明真实媒体下载可用。拒绝公共 Cobalt 官方域名及显式内网域名/地址；域名形式检查不替代管理员的 DNS、出站网络与上游限流配置。探测、解析共享单一操作锁，清空后旧请求结果不得回填。真实浏览器使用明确标记的同源模拟响应检查 UI，不是实际 Cobalt 下载验收。

## 独立媒体主机模板（候选）
模板位于 `scripts/deploy/cobalt/`。需要已有 Linux/Docker 主机和 HTTPS 反向代理；不是 Cloudflare Pages 内置运行时。

1. 从 Cobalt 官方包选择已审核的版本与镜像摘要，在模板目录创建本地 `.env`，设置 `COBALT_IMAGE=ghcr.io/imputnet/cobalt@sha256:<已核对摘要>`、`COBALT_API_URL=https://<你的媒体域名>/`。不采用自动更新或不固定的 latest。
2. 先执行 `node check-config.mjs` 检查 `.env`，再执行 `node init-keys.mjs`（Node 22），产生本地 keys.json 与 rhmath-media-secrets.local。两个文件不能提交；确认容器运行用户对挂载的 keys.json 有最小读取权限（不要直接公开文件），按需配置 UID/GID 或 ACL。失败时检查已有配置，不会覆盖既有密钥；本次创建失败时会清理本次创建的文件。
3. 使用 `docker compose config --quiet` 检查配置后运行 `docker compose up -d`。模板仅绑定 127.0.0.1:9000；另行配置 TLS 反向代理、拒绝访问内部地址的出站策略及流量预算。反向代理应关闭 URL 查询及令牌日志。初始限额：单实例、1 CPU、1 GiB、30 分钟视频、每分钟 10 次解析、每分钟 20 次 tunnel 请求。按实际压力测试调整；应用层限制不等于全主机流量上限。
4. 把对应配置安全写入现有 rhmath Pages 的环境变量和 Secrets，不在代码或 Actions 日志中打印。上游 API key 必须符合 Cobalt UUIDv4 格式；RHMath 拒绝官方 cobalt.tools 及其子域、IP 字面量、无效或过长密钥配置。
5. 在媒体页面输入访问口令，点击“检查实例状态”。此操作使用上游 GET / 核对版本和登记平台，不证明解析鉴权或下载成功；之后以自有或获授权的公开视频测试视频、音频、无声模式以及真实文件保存。核对签名 URL 有效期及文件内容。只有完整链路验收后才能标记生产可用。

高级选项新增 4320p/240p/144p、音频码率、文件命名和可选元数据移除。限流显示上游提供的合法 Retry-After 秒数；不进行自动重试。服务端仅允许固定实例 URL，浏览器从上游直接下载；主机名检查并非 DNS 级安全证明，仍须部署出站网络防护。
独立 CI 为 `.github/workflows/rhmath-media.yml`，Node 22 下执行语法检查和模拟网关回归。该门禁不替代主站构建、真实 Docker 实例或生产验收。

## 有界批量解析
每行一个完整 HTTPS 链接，单批最多5个不同链接，去除片段后去重，严格串行；鉴权、配置、限流错误暂停批次，普通单项失败继续。手动继续使用原批次参数和当前访问口令。撤回权限或修改访问口令取消活动请求；清空隔离旧请求回填。结果仅页面内存保留，不自动打开或保存文件，签名链接过期可单项重新解析。客户端取消不保证上游立即停止。新增队列合同及独立桌面/移动 Chromium 模拟网关验收；生产服务仍需真实授权实例。

## 本地媒体处理（独立候选引擎）
入口 `/toolbox/media-local.html`；FFmpeg.wasm wrapper 0.12.15、单线程 core 0.12.10。浏览器内转换 MP4/WebM、提取 MP3/WAV、移除音轨、压缩和裁剪；输入最大 32 MiB，默认只处理前 120 秒，裁剪最多 120 秒，输出最大 64 MiB，最长 180 秒，取消终止 Worker。固定参数，不接受任意命令，不联网处理原件。处理结果仍需保存。引擎缺失时明确停用，不影响 Cobalt 或主站。

`node scripts/stage-rhmath-media-engine.mjs <独立 npm 依赖目录> <新资源目录>` 仅为真实 CI/本地开发准备资源；生产默认不打包 WASM、不自动上线。正式发布前须审核 FFmpeg/core 及全部编解码依赖的许可、对应完整源码和构建材料，核对 WASM 大小与 Pages 单文件上限；需合规的同源资源路由、MIME、CSP、缓存及流量预算。不可将临时测试资源直接复制到生产发布。真实 Chromium 测试使用自行生成的 PCM 样本，检查 WAV 文件头、采样率、声道及无上传。当前代码未宣称所有编解码模式真实验收。

### 截图、内嵌字幕与九项真实验收（候选）
本地处理新增指定时间 PNG 截图、首条已有文本字幕轨提取为 SRT；不将指定时间帧称为自动关键帧检测，不承诺图像字幕识别或语音转写。视频转码宽度取偶数以适配 H.264 等编码器；取消期间文件读取完成后不再写入已终止的 Worker。Chromium 验收生成原创 PCM 及带视频、音频、文本字幕的 MKV 测试夹具，通过浏览器实际执行全部九项操作，由独立 ffprobe 检查视频/音频编码、偶数分辨率、静音音轨、裁剪时长；检查 PNG 签名和尺寸、SRT 时间及正文、WAV 格式参数，并确认无原件上传。原生 FFmpeg 仅用于测试夹具生成与结果独立核验，不是生产页面依赖。测试结果须以对应提交 CI 为准；引擎生产资源及真实 Cobalt 下载仍分别需要部署和验收。

## 字幕工作台
入口 `/toolbox/media-subtitles.html`；不需要 FFmpeg、Cobalt 或模型。UTF-8 本机文件或粘贴编辑，SRT/WebVTT 转换及 TXT 正文导出，±3600 秒、毫秒精度偏移。输入 1 MiB、5000 条上限；全负时间条目删除，跨零截断，顺序和重叠给出警告；样式、区域、定位、自定义标识不保证保留，TXT 可能含原有标记。字幕作为纯文本处理，不执行标签、不上传、不保存历史。运行 `node scripts/test-rhmath-media-subtitles.mjs`。不包含语音识别。

本机离线语音转写另见 [Whisper.cpp 本机工具](rhmath-transcription.md)，不提供网页自动识别或云端模型部署。

### 密钥初始化故障恢复
如果任一目标密钥文件已存在，初始化拒绝执行，不修改已有文件；普通创建或写入失败时清理本次新建文件。两文件操作不是跨文件原子事务，强制终止或磁盘异常仍可能留下文件，须由管理员检查并安全恢复，不能自动覆盖旧凭据。使用 `node scripts/test-rhmath-cobalt-keys.mjs` 验证格式、配对、权限及残留保护。测试仅在临时目录生成临时凭据，不生成生产密钥。

## 可选同源 R2 大文件资源路由（候选）
沿用 BusyTeX 只读固定资源模式，独立绑定 `RHMATH_MEDIA_ENGINE_ASSETS`、独立命名空间 `rhmath/media/`、固定 wrapper/core 版本；不复用 LaTeX 桶的凭据或改变其路由。默认禁用，缺失配置或身份不符返回 503，不下载外部 CDN、不读取用户文件。9 项允许资源使用正确 MIME 和流式全对象响应；支持 GET/HEAD，拒绝其他方法、额外路径、查询参数。Range 按全对象 200 返回，不实现分段下载。manifest 必须核对九项对象大小和 metadata 后才启用页面。这是配置与元数据校验，**不是逐请求哈希读回证明**。

### 管理员审核与部署（不自动执行）
1. 审核并固定上游 wrapper 0.12.15 和单线程 core 0.12.10，留存依赖来源、发布摘要、全部相关许可证及对应源码/构建材料；使用已有 staging 脚本生成私有准备目录。不得将大 WASM 直接打包到 Pages，资源准备目录应在 `cloudflare-rh/public` 之外。
2. 执行 `node scripts/prepare-rhmath-media-r2.mjs plan <staging-dir> <new-plan.json>`。清单含九项大小、SHA-256、对象 key、MIME 和 customMetadata；`pins` 是供运行时配置使用的 JSON 字符串，不是密钥。生成清单本身不证明依赖可信。
3. 管理员使用受限 R2 写入权限逐项上传审核后的对象（例如 R2 S3 API 的 PutObject），严格采用计划的 key、contentType、metadata.sha256 与 metadata.release，不覆盖已经使用的固定 key。分别将九项实际 R2 对象读回另一目录，保留计划中的相对 name，然后运行 `node scripts/prepare-rhmath-media-r2.mjs verify <readback-dir> <plan.json>`。该步骤对实际读回字节做 SHA-256 校验，不能以原始 staging 目录冒充读回。
4. 绑定 RHMath Pages 的独立媒体资源 R2 bucket 为 `RHMATH_MEDIA_ENGINE_ASSETS`，设置 `RHMATH_MEDIA_ENGINE_PINS` 为审核计划的 pins 字符串。先在预览环境明确设置 `RHMATH_MEDIA_ENGINE_ENABLED=1`，检查全部对象、响应头、真实浏览器九项媒体处理及无原件上传。随后按既有生产门禁发布，不自动打开生产绑定。关闭变量可停用媒体资源，不影响 Cobalt、字幕或 LaTeX。R2 请求与流量成本应单独评估。
5. 新增路由由 Pages Worker 处理，故其 MIME/CSP/缓存响应头在代码中设置；_headers 的静态资源规则不替代 Worker 响应头。测试用本地 HTTP 资源服务器仍可独立运行，无需 R2。
参考 Cloudflare 官方文档：https://developers.cloudflare.com/pages/platform/limits/ 和 https://developers.cloudflare.com/r2/api/workers/workers-api-reference/ 。

本轮本地 Node 22.16.0 通过两项回归：固定路由（模拟 R2）及资源清单/字节哈希（合成资源）。真实 R2 上传读回、Cloudflare 环境、实际 WASM 执行及生产许可审核尚未完成；不宣称已部署。

### 整合版资源链路验收
新增文件流模拟 R2：根据固定资源清单生成仅供测试的文件读取适配器，经过正式媒体资源路由，逐项检查九项真实字节 SHA-256、HEAD、关闭零读取和长度失配；26 MiB 合成对象分块流式传输已在 Node 22.16.0 本地通过。`node scripts/test-rhmath-media-asset-stream.mjs` 纳入构建和 CI。真实浏览器 WASM 验收改用该适配器读取实际 staging 资源并经同一正式路由响应，不再直接读取静态引擎文件；要求 manifest、worker、core JS 和 WASM 均经路由。浏览器改动待 CI 执行，本地文件流测试不等于实际 R2、真实 WASM 或生产发布通过。

### 限流冷却与手动恢复
解析接口返回 HTTP 429 时，页面执行 Retry-After 冷却（合法整数秒 0–99999，至少 1 秒；缺失或非法回退 30 秒），禁用新批次、继续、单项重新解析及探测；更短的等待值不缩短既有截止时间。清空表单不解除冷却，到期后仅恢复按钮，不自动发送请求。状态只存在本页内存，刷新、其他标签页或直接 API 请求不受此客户端保护；服务端仍须实施独立限流。确定性时钟测试已通过，Chromium 交互验收脚本已更新、实际运行待 CI。

### 服务端独立请求预算
启用媒体解析/探测须配置独立 `RHMATH_MEDIA_BUDGET_DB`，在该库由管理员审核后执行 `scripts/deploy/cobalt/media-budget.sql`。固定 UTC 窗口每分钟10次、每日300次（全站共用，边界可能出现连续两窗突发）；授权及合法输入校验之后、上游调用之前原子扣减，失败请求也占预算。不保存口令、链接或用户标识。缺失绑定/表或扣减异常拒绝访问；预算耗尽返回429及Retry-After，前端探测与解析均进入冷却。未修改生产绑定或执行迁移；需真实D1并发及部署验收。

统一候选复验：Node 22.16.0 实际执行 `node --experimental-sqlite scripts/test-rhmath-media-budget.mjs` 通过，核心、SQL、测试三份本机副本的 Git blob SHA 分别与统一分支 8ff1547、642317d、2f2bb63 完全一致。#63 新增真实网关配合 SQLite 测试纳入统一构建和两项CI；该新增网关测试本轮未重跑。统一构建仅针对两份 SQLite 测试传入显式实验开关，避免重复执行，不改动生产绑定。固定窗口非总费用保证，未进行真实 D1 跨地域测试。

### 上游限流协议一致性
统一 Cobalt 解析和实例探测的 HTTP 429 处理：返回标准 Retry-After 响应头和一致的 JSON retryAfter 秒数，关闭上游响应流。接受非负整数秒数及标准 IMF-fixdate HTTP 日期（RFC 9110 §10.2.3）；缺失、畸形或不支持的旧式日期回退 30 秒，已到期或零秒至少等待 1 秒，为兼容当前页面冷却上限，超过 99999 秒的等待截断至 99999 秒（不保证遵循更长的上游等待要求）。不改变非限流错误、D1 扣减逻辑或生产门禁。新增 node scripts/test-rhmath-media-upstream-limit.mjs 并纳入构建和 CI。Node 22.16.0 本地实际通过 15 项格式及边界、12 次真实网关模拟上游调用、流关闭及普通错误回归，重新运行两项 SQLite 预算回归亦通过；实现与测试 Blob SHA 已核对。真实 Cobalt、D1、浏览器和生产部署仍待验收。

### 本地视频双向分辨率约束
MP4、WebM、静音、裁剪和 PNG 截图限制宽与高各不超过 1280 像素；均衡压缩 960，小体积压缩 640。采用共同缩放比例，视频宽高向偶数取整（极小尺寸最少 2 像素），PNG 不强制偶数。文件名必须具有受支持的扩展名。输出尺寸限制不等同于输入解码内存上限。真实原生 FFmpeg 7.1.5 / ffprobe 使用 4 种合成素材、7 种操作/质量组合，28 项检查全部通过，验证宽高、编码及比例误差；新增 `node scripts/test-rhmath-media-dimensions.mjs` 到已安装原生 FFmpeg 的 CI 任务。源码与回归文件 Blob SHA 已核对。WASM、真实移动设备和生产部署仍待验收。

统一候选本轮使用 Node 22.16.0、原生 FFmpeg/ffprobe 7.1.5-0+deb13u1 独立复跑同一测试；核心与测试 Git blob 分别为 8a63a52、dfdba06，均核对完整SHA一致，28项真实输出全部通过。临时文件已删除。快速构建新增无需FFmpeg的指令约束断言；页面明确显示宽高限制及解码内存边界。新增7项指令约束断言已单独执行通过，尚未作为完整Node脚本复跑；不等同于WASM或移动浏览器验收。

### 字幕导入与时间轴安全修复
支持 WebVTT 头部空格/制表符分隔行；逆序与重叠分别警告，按排序后的副本检查重叠但不改变输出顺序。含合法格式逐字时间戳的 WebVTT 暂仅支持零偏移 VTT 导出；其他格式或非零偏移明确拒绝，避免时间轴静默错位，不宣称完整逐字字幕编辑。选择新文件立即清除旧原文和导出链接，读取中禁止转换；手动编辑或清空使迟到的读取结果失效。无效 UTF-8 导入失败不会继续使用旧字幕。Node 22.16.0 实际执行 `node scripts/test-rhmath-subtitle-import.mjs` 通过，覆盖解析及真实控制器（模拟 DOM），三个源码/测试 Blob SHA 与仓库一致；真实浏览器仍待验收。

新增本地媒体时间轴预览、重叠字幕纯文本展示、点击跳转和Blob释放；仅本地文件（256 MiB），不上传，浏览器编码支持及实际播放待验收。统一分支补齐页面独立CSP media-src blob:，保留connect-src none；两个控制器加入静态发布合同、快速CI与独立媒体CI。
