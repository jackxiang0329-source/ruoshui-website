# RHMath 媒体下载（Cobalt）
独立可选工具：`/toolbox/media.html`。沿用 [Cobalt](https://github.com/imputnet/cobalt) 官方 [API 协议](https://github.com/imputnet/cobalt/blob/main/docs/api.md)，不复制 AGPL-3.0 上游代码至 MIT 网站，不使用官方公共实例绕过验证。若修改或分发上游，按其许可提供对应源码及声明。

管理员按 [官方自部署说明](https://github.com/imputnet/cobalt/blob/main/docs/run-an-instance.md) 在独立 Linux/Docker 主机部署固定版本，配置有效 HTTPS 域名、API key、请求与下载限额、并发、流量预算、出站网络保护、升级和日志隐私策略。实例需允许浏览器访问其签名下载链接；媒体文件不经 RHMath Worker。仅公开且有下载许可的内容，禁止绕过 DRM、登录和付费限制。

在既有 rhmath Pages 生产环境配置：
- COBALT_API_URL：独立授权实例 HTTPS 根地址，不带查询或路径。
- COBALT_API_KEY：实例 API key，作为 Secret。
- RHMATH_MEDIA_ACCESS_TOKEN：另行生成至少 24 字符高熵访问口令，作为 Secret；仅分发给授权用户。不是上游 API key。
未配置则返回 503。可用性探测仅代表配置齐全，非真实后端健康检查。服务端不主动记录下载链接或保存历史；上游及基础设施日志另行管理。公开开放前需要独立的身份/限流方案，不能把共享口令公开发布。

本轮实现视频、音频、无声视频、画质、音频格式、单链接及多媒体选择、取消和错误提示。支持平台以实例版本为准，RHMath 额外实施域名允许清单，不承诺小红书。local-processing 暂不支持。测试：node scripts/test-rhmath-media.mjs（模拟上游，非真实下载）。真实验收需授权实例和可合法下载样本，检查桌面/手机、网络/超时、限流、签名链接、服务成本和无关功能回归。生产发布继续保留原门禁。

## 独立媒体主机模板（候选）
模板位于 `scripts/deploy/cobalt/`。需要已有 Linux/Docker 主机和 HTTPS 反向代理；不是 Cloudflare Pages 内置运行时。

1. 从 Cobalt 官方包选择已审核的版本与镜像摘要，在模板目录创建本地 `.env`，设置 `COBALT_IMAGE=ghcr.io/imputnet/cobalt@sha256:<已核对摘要>`、`COBALT_API_URL=https://<你的媒体域名>/`。不采用自动更新或不固定的 latest。
2. 执行 `node init-keys.mjs`（Node 22），产生本地 keys.json 与 rhmath-media-secrets.local。两个文件不能提交；确认容器运行用户对挂载的 keys.json 有最小读取权限（不要直接公开文件），按需配置 UID/GID 或 ACL。失败时检查是否部分生成，不能直接覆盖已有密钥。
3. 先运行 `node scripts/deploy/cobalt/check-config.mjs`（从仓库根目录执行），只验证本地 `.env` 的固定镜像及独立 HTTPS 域名格式，不访问网络、不输出密钥。通过后在模板目录使用 `docker compose config --quiet` 检查配置，再运行 `docker compose up -d`。格式预检不是镜像内容、DNS、网络或真实实例验收。模板仅绑定 127.0.0.1:9000；另行配置 TLS 反向代理、拒绝访问内部地址的出站策略及流量预算。反向代理应关闭 URL 查询及令牌日志。初始限额：单实例、1 CPU、1 GiB、30 分钟视频、每分钟 10 次解析、每分钟 20 次 tunnel 请求。按实际压力测试调整；应用层限制不等于全主机流量上限。
4. 把对应配置安全写入现有 rhmath Pages 的环境变量和 Secrets，不在代码或 Actions 日志中打印。上游 API key 必须符合 Cobalt UUIDv4 格式；RHMath 拒绝官方 api.cobalt.tools、IP 字面量、无效或过长密钥配置。
5. 在媒体页面输入访问口令，点击“检查实例状态”。此操作使用上游 GET / 核对版本和登记平台，不证明解析鉴权或下载成功；之后以自有或获授权的公开视频测试视频、音频、无声模式以及真实文件保存。核对签名 URL 有效期及文件内容。只有完整链路验收后才能标记生产可用。

高级选项新增 4320p/240p/144p、音频码率、文件命名和可选元数据移除。限流显示上游提供的合法 Retry-After 秒数；不进行自动重试。服务端仅允许固定实例 URL，浏览器从上游直接下载；主机名检查并非 DNS 级安全证明，仍须部署出站网络防护。
独立 CI 为 `.github/workflows/rhmath-media.yml`，Node 22 下执行语法检查和模拟网关回归。该门禁不替代主站构建、真实 Docker 实例或生产验收。

## 有界批量解析
同一表单每行一个完整 HTTPS 链接，单批最多 5 个不同链接，去掉 URL 片段后去重。解析请求严格串行，逐项显示等待、解析中、已解析、失败、已取消。鉴权、配置或限流错误暂停批次，其余普通错误不阻塞后续项；不自动重试。手动继续仅处理未完成项，使用原批次参数、当前访问口令，并再次要求权限确认。已解析链接可能过期，可单项重新解析。队列与签名 URL 仅保留在页面内存，不导出、不自动打开窗口；刷新即清除。停止队列仅取消浏览器请求，不保证已经开始的上游处理立即中止。新增测试 `node scripts/test-rhmath-media-queue.mjs`，覆盖输入边界、串行、部分失败、暂停、取消、恢复、结果过滤及 DOM 标识契约，不替代真实移动端或上游下载验收。

## 本地媒体处理（独立候选引擎）
入口 `/toolbox/media-local.html`；FFmpeg.wasm wrapper 0.12.15、单线程 core 0.12.10。浏览器内转换 MP4/WebM、提取 MP3/WAV、移除音轨、压缩和裁剪；输入最大 32 MiB，默认只处理前 120 秒，裁剪最多 120 秒，输出最大 64 MiB，最长 180 秒，取消终止 Worker。固定参数，不接受任意命令，不联网处理原件。处理结果仍需保存。引擎缺失时明确停用，不影响 Cobalt 或主站。

`node scripts/stage-rhmath-media-engine.mjs <独立 npm 依赖目录> <新资源目录>` 仅为真实 CI/本地开发准备资源；生产默认不打包 WASM、不自动上线。正式发布前须审核 FFmpeg/core 及全部编解码依赖的许可、对应完整源码和构建材料，核对 WASM 大小与 Pages 单文件上限；需合规的同源资源路由、MIME、CSP、缓存及流量预算。不可将临时测试资源直接复制到生产发布。真实 Chromium 测试使用自行生成的 PCM 样本，检查 WAV 文件头、采样率、声道及无上传。当前代码未宣称所有编解码模式真实验收。

### 截图、内嵌字幕与九项真实验收（候选）
本地处理新增指定时间 PNG 截图、首条已有文本字幕轨提取为 SRT；不将指定时间帧称为自动关键帧检测，不承诺图像字幕识别或语音转写。视频转码宽度取偶数以适配 H.264 等编码器；取消期间文件读取完成后不再写入已终止的 Worker。Chromium 验收生成原创 PCM 及带视频、音频、文本字幕的 MKV 测试夹具，通过浏览器实际执行全部九项操作，由独立 ffprobe 检查视频/音频编码、偶数分辨率、静音音轨、裁剪时长；检查 PNG 签名和尺寸、SRT 时间及正文、WAV 格式参数，并确认无原件上传。原生 FFmpeg 仅用于测试夹具生成与结果独立核验，不是生产页面依赖。测试结果须以对应提交 CI 为准；引擎生产资源及真实 Cobalt 下载仍分别需要部署和验收。

## 字幕工作台
入口 `/toolbox/media-subtitles.html`；不需要 FFmpeg、Cobalt 或模型。UTF-8 本机文件或粘贴编辑，SRT/WebVTT 转换及 TXT 正文导出，±3600 秒、毫秒精度偏移。输入 1 MiB、5000 条上限；全负时间条目删除，跨零截断，顺序和重叠给出警告；样式、区域、定位、自定义标识不保证保留，TXT 可能含原有标记。字幕作为纯文本处理，不执行标签、不上传、不保存历史。运行 `node scripts/test-rhmath-media-subtitles.mjs`。不包含语音识别。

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

## 转写衔接
参见 [离线语音转写候选](rhmath-transcription.md)，当前是本机 CLI，尚非网页一键识别。

### 整合版资源链路验收
新增文件流模拟 R2：根据固定资源清单生成仅供测试的文件读取适配器，经过正式媒体资源路由，逐项检查九项真实字节 SHA-256、HEAD、关闭零读取和长度失配；26 MiB 合成对象分块流式传输已在 Node 22.16.0 本地通过。`node scripts/test-rhmath-media-asset-stream.mjs` 纳入构建和 CI。真实浏览器 WASM 验收改用该适配器读取实际 staging 资源并经同一正式路由响应，不再直接读取静态引擎文件；要求 manifest、worker、core JS 和 WASM 均经路由。浏览器改动待 CI 执行，本地文件流测试不等于实际 R2、真实 WASM 或生产发布通过。

### 限流冷却与手动恢复
解析接口返回 HTTP 429 时，页面执行 Retry-After 冷却（合法整数秒 0–99999，至少 1 秒；缺失或非法回退 30 秒），禁用新批次、继续、单项重新解析及探测；更短的等待值不缩短既有截止时间。清空表单不解除冷却，到期后仅恢复按钮，不自动发送请求。状态只存在本页内存，刷新、其他标签页或直接 API 请求不受此客户端保护；服务端仍须实施独立限流。确定性时钟测试已通过，Chromium 交互验收脚本已更新、实际运行待 CI。

## 服务端共享请求预算（候选）
新增必要的独立 D1 绑定 `RHMATH_MEDIA_BUDGET_DB`。先在专用媒体数据库执行 `scripts/deploy/cobalt/media-budget.sql`；重复初始化不清空额度。预览、生产分别使用独立绑定，不复用科研数据库，不把 SQL 迁移自动应用到线上。通过单条带条件的 UPDATE RETURNING 原子扣减，解析和探测共用每个 UTC 自然分钟 10 次、UTC 自然日 300 次全站额度；无按 IP 或用户的计数，也不存储链接、密钥或个人标识。鉴权与解析输入校验在扣减前执行；一旦取得额度，上游错误、超时或取消不返还，防止失败请求绕开预算。缺绑定则不启用；数据库异常、缺行或时钟回退拒绝访问上游；超限返回 429 和 Retry-After，客户端探测和解析均触发冷却。配置接口仅表示变量与绑定存在，不证明数据库已初始化。

这是固定窗口上游请求次数保护，不是滚动窗口、并发上限或总费用保证；相邻分钟边界可短时间出现两批请求。无效或超限请求本身仍可能消耗 Workers/D1 配额，独立 Cobalt 流量、下载 tunnel、WAF 与上游限额仍需配置。D1 可能产生费用，管理员应先在预览环境检查实际配额和跨地域请求。参考：https://developers.cloudflare.com/pages/functions/bindings/ 、https://developers.cloudflare.com/d1/sql-api/sql-statements/ 。

Node 22.16.0 本地实际执行 `node --experimental-sqlite scripts/test-rhmath-media-budget.mjs` 和 `node --experimental-sqlite scripts/test-rhmath-media-budget-gateway.mjs` 均通过：实际 SQLite SQL、25 次并发调用仅准入 10 次、UTC 日累计 300 次上限、错误拒绝及真实网关配合模拟上游。SQLite 本机同步执行不等同于 Cloudflare D1 跨地域并发实测。核心模块、迁移、网关及两项测试已核对 Git Blob SHA；真实 D1 创建绑定、上游、全站 CI 及生产部署尚未完成。

### 上游限流协议一致性
统一 Cobalt 解析和实例探测的 HTTP 429 处理：返回标准 Retry-After 响应头和一致的 JSON retryAfter 秒数，关闭上游响应流。接受非负整数秒数及标准 IMF-fixdate HTTP 日期（RFC 9110 §10.2.3）；缺失、畸形或不支持的旧式日期回退 30 秒，已到期或零秒至少等待 1 秒，为兼容当前页面冷却上限，超过 99999 秒的等待截断至 99999 秒（不保证遵循更长的上游等待要求）。不改变非限流错误、D1 扣减逻辑或生产门禁。新增 node scripts/test-rhmath-media-upstream-limit.mjs 并纳入构建和 CI。Node 22.16.0 本地实际通过 15 项格式及边界、12 次真实网关模拟上游调用、流关闭及普通错误回归，重新运行两项 SQLite 预算回归亦通过；实现与测试 Blob SHA 已核对。真实 Cobalt、D1、浏览器和生产部署仍待验收。

### 本地视频双向分辨率约束
MP4、WebM、静音、裁剪和 PNG 截图限制宽与高各不超过 1280 像素；均衡压缩 960，小体积压缩 640。采用共同缩放比例，视频宽高向偶数取整（极小尺寸最少 2 像素），PNG 不强制偶数。文件名必须具有受支持的扩展名。输出尺寸限制不等同于输入解码内存上限。真实原生 FFmpeg 7.1.5 / ffprobe 使用 4 种合成素材、7 种操作/质量组合，28 项检查全部通过，验证宽高、编码及比例误差；新增 `node scripts/test-rhmath-media-dimensions.mjs` 到已安装原生 FFmpeg 的 CI 任务。源码与回归文件 Blob SHA 已核对。WASM、真实移动设备和生产部署仍待验收。

### 字幕导入与时间轴安全修复
支持 WebVTT 头部空格/制表符分隔行；逆序与重叠分别警告，按排序后的副本检查重叠但不改变输出顺序。含合法格式逐字时间戳的 WebVTT 暂仅支持零偏移 VTT 导出；其他格式或非零偏移明确拒绝，避免时间轴静默错位，不宣称完整逐字字幕编辑。选择新文件立即清除旧原文和导出链接，读取中禁止转换；手动编辑或清空使迟到的读取结果失效。无效 UTF-8 导入失败不会继续使用旧字幕。Node 22.16.0 实际执行 `node scripts/test-rhmath-subtitle-import.mjs` 通过，覆盖解析及真实控制器（模拟 DOM），三个源码/测试 Blob SHA 与仓库一致；真实浏览器仍待验收。

### 本地媒体与字幕时间轴联动
字幕工作台新增本地视频/音频播放器、偏移后时间轴应用、当前字幕纯文本展示、重叠字幕同时显示及条目点击跳转。选择受支持扩展名、大小 1 字节至 256 MiB 的文件，仅以 Blob URL 加载；切换、关闭、清空与离页释放 URL，不上传、不存储历史。原字幕或偏移变更时清除预览列表，须重新应用。时间匹配采用左闭右开毫秒区间；实际刷新受浏览器 timeupdate 频率限制，不宣称逐帧精准字幕。逐字时间戳非零偏移暂拒绝，标记原样作为纯文本显示；不包含字幕烧录、编码兼容保证或逐字编辑。复用已有 toolbox CSP 的 media-src blob:，不放宽网络权限。新增 node scripts/test-rhmath-media-timeline.mjs，Node 22.16.0 本地实际通过，核心、控制器、页面、测试及依赖字幕解析器 Blob SHA 均与仓库一致。模拟 DOM/播放器不替代真实浏览器播放与移动设备验收。

### 逐条字幕编辑
按原始序号载入，修改起止时间和正文、按正文光标与内部时间拆分、合并顺序后继条目、删除单条（至少保留一条）。合并覆盖两条之间的间隔；拆分去除分段边缘空白，不切断 UTF-16 代理对。更新前校验原文快照，拒绝未保存的本条修改与结构操作冲突。输出重新解析核对时间及正文、维持 1 MiB 与 5000 条上限；SRT/VTT 统一格式重排，不保证保留原编号和空白。拒绝带解析器已识别的特殊 WebVTT 元数据及逐字时间戳，不承诺完整 WebVTT 保真。编辑后直接更新字幕原文并触发 input，使既有预览及导出失效，整体偏移仍仅在预览/导出阶段应用。新增 node scripts/test-rhmath-media-cue-editor.mjs，Node 22.16.0 实际执行通过，核心、控制器、页面、测试 Blob SHA 核对一致。模拟 DOM 不等于真实浏览器验收；暂无独立撤销历史。

### 结构化字幕编辑撤销与重做
已增加本页内存快照历史，最多 10 步，前后原文快照合计按 UTF-8 字节计量不超过 4 MiB（并非 JavaScript 堆内存精确上限），达到限额淘汰最早记录。撤销/重做恢复编辑前后原文字符串和条目序号，重新触发 input 使播放器预览与导出失效。新编辑清除重做分支，未提交的本条时间或正文修改阻止恢复历史，原文不匹配时清空历史。手动编辑原文、导入、清空和离页均清除历史；不持久化，不覆盖浏览器自身文本编辑撤销，不提供原始文件字节级备份（浏览器可能归一化换行）。Node 22.16.0 实际通过原有逐条编辑及新增 node scripts/test-rhmath-media-cue-history.mjs 回归；四个实现/页面/测试 Blob SHA 核对一致。模拟 DOM 不替代真实浏览器和移动设备验收。

### 字幕全文搜索、替换与稳定排序
正文采用区分大小写的字面匹配，不搜索时间戳，不使用正则；搜索词和替换文本均限制为最多 1024 个 UTF-16 代码单元的单行文本。搜索展示匹配条数、次数与最多前 30 个序号。替换和按开始时间稳定排序先预览影响数量，再由用户应用；排序不修改起止时间，相同开始时间保留原顺序。替换先检查展开容量，再校验空正文、分隔符和重新解析一致性，超限或特殊 WebVTT 结构拒绝编辑。批量应用使用既有原文快照历史，撤销重做、外部原文变化、未提交编辑及过期预览均有保护。应用后须重新应用播放器时间轴或转换导出。Node 22.16.0 实际通过原有逐条编辑、历史管理及新增 node scripts/test-rhmath-media-cue-batch.mjs 三项回归；四个实现/页面/测试文件 Git Blob SHA 与实测一致。模拟 DOM 不等于真实浏览器验收，暂无正则、跨行搜索及逐处替换预览。

### 双锚点字幕时间校准
在批量编辑区指定原始 A、B 及正确媒体时间 A、B，使用 t'=targetA+(t-sourceA)*(targetB-targetA)/(sourceB-sourceA) 对全部起止时间作线性校准；原始锚点间隔至少 1 秒，倍率限制 0.5–2，使用 BigInt 整数有理数运算并四舍五入至毫秒。任何时间越界、舍入后时长归零或特殊 WebVTT 结构均拒绝整批修改。先预览变化条数、倍率、最大偏差和首条变化，再确认应用；原文、历史、预览失效及导出沿用既有机制，整体偏移仍独立，不自动清零，避免重复校准需用户核对。该功能仅适用于线性漂移，不自动识别语音或非线性错位。Node 22.16.0 实际执行逐条编辑、历史管理、批量编辑及新增 node scripts/test-rhmath-media-calibration.mjs 四项均通过，四个实现/页面/测试文件 Git Blob SHA 与本地实测版本一致。模拟 DOM 不替代真实浏览器验收。

### 本地双语字幕合成
在批量编辑区粘贴已有 SRT/WebVTT 译文，按完全一致的起止毫秒时间区间唯一配对，允许译文条目乱序；两侧条数不一致、重复区间、时间错位或已识别特殊 WebVTT 元数据均拒绝合成。用户可选择原文或译文在上，先预览首条及匹配数量，再明确应用；保留原字幕时间轴和格式，重新解析校验，原文、译文各最多 1 MiB，合成结果最多 1 MiB。预览用纯文本，沿用原有撤销、重做、预览失效和导出机制，整体偏移不变。导入新文件、清空和离页清除译文输入。此功能不进行 AI 翻译、模糊配对或语义校验，不保证译文质量。Node 22.16.0 实际执行新增 node scripts/test-rhmath-media-bilingual.mjs 及原有校准、批量编辑、逐条编辑、历史管理共五项回归均通过，四个实现/页面/测试文件 Git Blob SHA 与实测版本一致。模拟 DOM 不替代真实浏览器和移动设备验收。

### 转写专用音频
本地媒体处理新增第十种固定操作 `speech`：16 kHz 单声道 PCM WAV，最多前 120 秒，输出前严格校验 RIFF、fmt、data 与采样长度。现有普通 WAV 44.1 kHz 双声道不变。详见 [离线语音转写候选及网页音频准备](rhmath-transcription.md)。本轮原生 FFmpeg 与 Node 音频契约回归已实际通过；新增真实 WASM 十项操作验收脚本尚待 CI，不包含浏览器模型推理。

### 浏览器语音识别候选
新增固定 Whisper ONNX / Transformers.js 独立 Worker 与同源资源接口，默认关闭；支持已标准化 WAV 的本地转写候选及 SRT 导出，不自动调用云端。实际 Node 契约及模拟页面控制器通过，真实模型、R2、浏览器及发布未验收。见 [语音转写候选](rhmath-transcription.md)。

## 联合候选更新说明（2026-12-15）
以上为原分支历史记录，不代表最新联合版本已验收。当前 WebM 使用 VP8/Opus，保留双向尺寸上限、严格清单校验、表单锁定和旧结果撤销。原 rhmath-media.yml 的测试由 rhmath-media-gateway-acceptance.yml、ruoshui-media-matrix.yml、rhmath-transcription.yml 和主站构建分别覆盖；新增 speech/speech-long 真实 WASM 矩阵仍待执行。Cobalt 模板为人工部署参考，不启动容器、不设置生产密钥、不修改线上绑定。浏览器 ASR 仍默认停用。
