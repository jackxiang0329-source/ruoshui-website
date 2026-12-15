# 弱水百宝箱数据库与安全规范（第一阶段）

## 现有数据边界
仅针对弱水百宝箱（RHMath 网站）既有 Cloudflare Pages 项目 rhmath，生产主线 main，D1 绑定 DB。sqrs、其他站点、模型与独立 AI 客户端不参与。rsbox.pages.dev 尚未切换。浏览器 IndexedDB/localStorage 工程、媒体、文章库仍属于原 origin，不自动上传或迁移。

## 数据库
现有开放数学迁移 0002—0006 保留原样。本轮新增管理员只读接口 GET /api/open-math/local/admin/schema，沿用既有 ADMIN_TOKEN Bearer 校验。核对 11 个表、11 个索引、9 个触发器及固定字段是否存在，异常返回 503；未授权返回 401。仅返回固定结构缺失项，不返回数据库内容、令牌、连接信息或原始错误。该检查不等于约束定义正确、数据完整性、备份或实际权限验收；公共 health 兼容原契约。实际 D1 上线前需核对生产项目、绑定 UUID、现有数据库备份/恢复点及迁移历史；未验证不可新建替代库或自动迁移。现有部署门禁保持不变。

## 请求边界
研究写入及管理员接口禁止显式跨站 Origin 或 Sec-Fetch-Site: cross-site；无 Origin 的合法 Bearer CLI 保持兼容。JSON 正文上限 160000 字节、总读取时限 8 秒；限制类型、长度、UTF-8 及对象格式，超限取消流，错误不泄露异常详情。既有令牌签发、撤销、任务租约、管理员授权及 no-store 响应不变。此措施不是认证替代方案，也不等同全站 WAF。

## 验收
执行 node --experimental-sqlite scripts/test-ruoshui-site-security.mjs，24 项真实 Node/SQLite/Request 断言已通过，独立结构夹具含缺字段、索引、触发器及慢流失败用例。真实 0002—0006 迁移与 Worker 集成断言加入 test-open-math-local.mjs；完整集成 CI 尚待运行。统一巡检增至 114 条命令。未直接访问生产 Cloudflare、未修改生产 D1、未部署或启用新绑定。

## 后续安全设置
逐项核对既有 D1/R2 绑定、备份及恢复演练；管理员最小权限与密钥轮换、研究写接口和登录限流、WAF、敏感操作审计、用户数据隔离、跨域迁移与账号/会话方案。任何新云同步功能必须有明确的用户授权、删除和导出能力；不将现有本机数据无条件写入云端。不得提交或输出生产密钥。统一账号及普通用户权限范围尚待明确，不以现有研究智能体令牌冒充普通用户账号。

## 第二阶段：敏感变更审计与管理员限流

新增独立可选迁移 `cloudflare-rh/security-migrations/0001_research_audit.sql`，须在原 0002—0006 完整且备份恢复点核验后，由授权管理员在测试库试跑。不会随旧迁移自动执行。十个触发器记录成功提交的敏感数据库变更类型、序号和时间；失败事务原子回滚，不记录令牌、IP、正文、对象 ID 或个人身份。它不是不可篡改日志，不记录被拒绝请求，亦不证明实际操作人，尚未设置保留期/清理策略；正式启用前须确认容量和留存期限。

`GET /api/open-math/local/admin/audit` 使用既有管理员 Bearer 认证，分页 `limit=1..100`、`before` 游标；迁移不完整时返回 503，不公开数据。可配置 Cloudflare `RESEARCH_ADMIN_LIMITER` 专用绑定，覆盖全部研究管理员路径，在授权校验前限流；已配置但无法正常响应时拒绝服务，超限返回 429 和 60 秒建议重试。旧环境无绑定时兼容，只有明确设置 `RESEARCH_ADMIN_REQUIRE_LIMITER=1` 后才强制缺绑定拒绝。需确认可信 Cloudflare 边缘来源及限流策略后启用，非全局精确计数，不代替 WAF。生产尚未配置。

34 项真实 Node/SQLite 独立断言通过，三份文件 Git Blob 一致；最小表夹具及模拟边缘限流，不代表真实 D1/Cloudflare 验收。新增真实原迁移的 Worker 集成断言尚待完整 CI；统一巡检 115 项。未修改生产数据库、绑定或账户配置，未实现普通用户统一登录。

## 第三阶段：生产配置只读预检

固定生产项目 rhmath、main、rhmath.pages.dev 与已有 DB 绑定 UUID，调用 Cloudflare Pages 项目读取和 D1 元数据读取接口（仅 GET，拒绝重定向、15 秒请求时限）。报告仅包含固定状态和绑定数量，不输出账户、数据库 UUID、存储桶名称、令牌或原始响应。发现预览环境共享生产数据库、管理员 Secret 未配置或管理员强制限流未声明时，工作流标记失败；限流声明不代表真实绑定已生效。仅元数据检查，不执行 SQL、备份、迁移、部署或 WAF 修改。

GitHub Actions 工作流 ruoshui-cloud-preflight.yml 仅 main 上指定文件推送或手动触发。配置专用 Secret RHMATH_PREFLIGHT_READ_TOKEN（Cloudflare Pages Read、D1 Read，限定目标账户）、已有 CLOUDFLARE_ACCOUNT_ID 和变量 RHMATH_D1_DATABASE_ID。缺配置明确失败，不回退部署写权限令牌。不得在聊天、源码或日志中提供令牌。生产实际结果尚待 runner 和凭据。26 项实际远端源码 V8 模拟 API 断言通过；未执行真实 Cloudflare API，不代表备份、权限或限流验证成功。统一巡检增至 116 项。

## 第四阶段：统一账号、会话与最小权限核心

独立迁移 cloudflare-rh/account-migrations/0001_accounts.sql 仅用于未来专用账号数据库（计划绑定 ACCOUNT_DB），不自动执行、不与既有研究 DB 或 sqrs 共库。含 rs_accounts、rs_sessions 两表、两个索引、角色/状态改变自动失效触发器；外键约束保留账号引用。默认创建 member，operator 仅由未来受控管理流程赋予，不继承研究管理员权限。

服务端核心 account-core.mjs 只供可信认证流程调用；当前没有公开注册、登录、会话签发或角色修改 API，没有启用 Worker 路由。随机 256 位会话令牌使用 rs1_ 前缀，与现有研究令牌分离，数据库仅保存 SHA-256 摘要；默认12小时，最长7日。校验生效时刻、过期、单会话撤销、全会话世代撤销以及账号状态；角色变化、停用和重新启用使旧会话失效。workspace 读写及会话权限要求所有者 ID 一致，operator 只额外拥有平台审计能力声明，不得越权访问其他用户工作区。权限判定仅接受服务端已验证身份，不能把请求传入的身份对象直接用于授权；将来实际数据写入须在 SQL 中再次绑定所有者和有效会话，防止并发撤销竞态。

本轮真实 Node 22.16.0 + SQLite 执行62项断言（实际迁移重复执行、令牌摘要、有效期、撤销、权限和外键约束），三份文件 Git Blob 与远端一致。统一巡检117项。尚无真实 D1、浏览器登录、OIDC/Passkey 身份验证、账号恢复、会话安全 Cookie、清理保留期或用户云同步验收；必须先明确身份提供方、最小权限、登录限流及恢复方案，再启用。生产数据库、账号、绑定、域名和模型均未改动。

最新已结束的生产配置预检、全站巡检、主站 LaTeX 浏览器验收及生产发布工作流均为 failure，浏览器与部署部分跳过；当前 API 未提供详细失败步骤，不能据此确定根因。应先修复 CI 并复验，不把源码合并当作生产通过。

## 第五阶段：个人工作区数据隔离核心

独立 ACCOUNT_DB 迁移 0002_workspace.sql 必须在 0001_accounts.sql 后执行；不自动执行，不复用研究 DB。每账号最多16条 JSON 对象，每条 UTF-8 最大64 KiB（合计最多1 MiB正文，不含索引及元数据）。owner 由会话查询导出，不接受调用者指定的归属字段；正文中即使存在 owner 字段也不参与鉴权。查询、创建、更新和删除均在实际 SQL 内检查会话摘要、时间、撤销、账号状态和世代，防止撤销竞态；operator 也不得读取其他账号工作区。随机版本 UUID 实现乐观并发控制，旧版本更新/删除返回冲突。删除仅指当前数据库逻辑删除，不保证备份立即消除。列表仅返回 ID、版本与时间。

真实 Node22.16.0/SQLite 测试34项新断言通过；账号核心62项重新通过。六份文件与远端 Git Blob 一致。统一巡检118项。仍未启用任何公开路由、登录、云端上传、自动同步、备份恢复或生产绑定；前端接入须先完成身份提供方和用户授权流程、数据导出、明确删除和留存政策、安全 Cookie 或等效方案、限流与真实 D1 验收。现有本机工程、资料、文章或图片不上传。上一轮全站巡检、主站验收和部署仍失败，根因未定位，不宣称已生产上线。

## 第六阶段：个人数据导出与同步授权核心

独立 ACCOUNT_DB 追加 0003_sync_consent.sql（在 0001/0002 后，默认不执行）。默认未授权，必须由有效会话提交布尔型显式选择，可撤销，按服务端更新时间拒绝较旧变更。导出及同步快照在同一 SQL 内检查有效会话、所有者、授权状态与记录，最多16条，不输出账户标识或认证凭据；正文可能含用户主动保存的敏感内容，导出文件须由用户妥善保管。手动导出不依赖同步授权。同步快照在关闭授权后被拒绝；这不是实际上传、云同步或跨数据库传输，未来外部传输须在执行前重新核对授权，并处理撤销竞态、同时间戳冲突、删除和留存。没有公开 API、生产绑定、文件 R2 存储或自动上传。

真实 Node22.16 SQLite 三个迁移重复执行，新33项导出/授权断言通过，前两阶段62+34项复测通过；新增三份文件与远端 Git Blob 一致。统一巡检119项。增加不安装 npm 依赖的独立安全 CI job，原发布门禁不变。上一轮四份失败日志取回均报 BlobNotFound、未生成报告；根因未确定，不能宣称全站 CI 修复或生产通过。

## 第七阶段：私有文件存储核心

独立 ACCOUNT_DB 可选迁移 0004_private_files.sql；使用未来专用私有 R2 binding，不允许公开桶、公共下载链接或自动同步。手动上传须显式确认且使用有效账号会话，每个文件1至1048576字节，每账号最多8个文件（包括未完成记录），不与原工作区 JSON 配额混用。对象 ID 和固定 key 由服务端生成，不接受路径或 MIME 输入；对象仅以 application/octet-stream 存储，未来接口必须强制附件下载、no-store、nosniff，不能直接渲染用户文件。数据库记录 SHA-256，下载实际读取有界字节流，核对长度和摘要，返回前再次核对有效会话与所有者。运营角色不获得其他用户文件权限。

D1/R2 不共享事务。上传先原子预留 pending，再写对象，再校验会话发布 ready；失败或撤销可能留下 pending 对象，保留配额且不允许读取。删除先置 deleting 再删除对象与元数据，失败不允许读取，保留配额。尚无自动重试、恢复、扫描、备份删除政策或回收任务；须设计人工核对/超时恢复并验证实际 D1/R2 后才开放接口。撤销不能收回此前已经读取的数据，也无法阻止已经开始的物理 R2 写入，但可阻止此代码发布结果。没有真实生产数据写入或绑定变更。

真实 Node22.16 SQLite 加模拟 R2 新61项断言通过，账号/工作区/授权129项复测通过，共190项；新三份文件 Git Blob 与本地测试一致。统一巡检120项，独立安全 job 7套。上一轮独立 security-core 同样失败，其日志返回 BlobNotFound 且无报告，尚不能确定CI根因，不宣称生产存储可用。

## 第八阶段（第一部分）：文件一致性与隔离恢复演练

private-files-audit.mjs 仅供可信维护端调用，无公开路由。按文件 UUID 对 D1 分页，每页最多32条，R2 HEAD 检查缺失、大小不一致、不可用及 pending/ready/deleting 状态；反向使用固定 rs-private/v1/ 前缀和 R2 cursor 分页，检查没有数据库记录的对象与非法 key 数量。只读元数据，不读取正文、不返回账号 ID、不调用 put/delete、不改变配额。报告中的文件 UUID 和游标属于内部维护信息，不得公开。观察值不是删除依据：D1 与 R2 不共享快照，在线并发可能产生短暂不一致；size-match 不证明 SHA-256 一致，也不证明文件可安全发布。清理前须停写、等待在途操作结束、保留恢复点、复核两侧状态与完整内容摘要，明确人工授权；目前未实施自动回收或恢复 pending/deleting。

隔离 SQLite 文件演练：使用合成账号与四个实际账号迁移，通过 Node SQLite backup 写入临时快照；修改源库后恢复到独立文件，检查 integrity_check、foreign_key_check、文件记录数量，递增全部恢复账号 auth_epoch，使快照里的旧会话失效并验证源库未受影响。测试结束删除临时文件。27项真实 Node22.16 SQLite + 模拟 R2 断言通过。未创建生产备份，未验证 Cloudflare D1 Time Travel 或真实 R2 内容、备份加密、保留期和恢复时点一致性。统一巡检121项、独立安全 job 8套。最新 CI 仍失败，原因未确认。

## 第八阶段（第二部分）：离线认证加密备份

scripts/ruoshui-backup-crypto.mjs 仅为离线维护组件，无公开路由、网络访问、密钥读取或文件写入。AES-256-GCM 使用32字节随机密钥、12字节随机 nonce、16字节认证标签；固定账号库用途、版本、16字符密钥标识、nonce、长度均参与认证。每份备份最多16 MiB，密钥标识必须明确匹配，拒绝损坏、截断、附加数据、错误密钥或密钥版本；不在认证完成前返回明文。密钥由独立受控密钥管理系统供应，不能使用普通密码或硬编码密钥；密钥标识不等于密钥，密钥与备份须分开保管，轮换时旧备份仍需受控保留旧密钥或验证后重新加密。随机 nonce 仍需合理控制单密钥使用次数，不是无限量备份方案。

真实 Node22.16 / SQLite 32项断言通过，包括实际 SQLite 快照加密、解密、隔离恢复、完整性与外键检查，以及恢复后使快照旧会话失效；两个新增文件 Git Blob 与本地测试一致。合成数据测试不等于生产备份恢复验收。尚无生产密钥管理、备份调度、保留期限、跨环境防重放及生产恢复操作；实际环境必须先验证目标库身份、快照时间与授权，确保旧会话不复活，并使用受控临时明文环境。本轮未创建生产备份、未旋转生产密钥，未修改云配置。统一巡检122项，独立安全 job 九套。上轮 GitHub CI 仍失败，不能宣称生产通过。

## 第九阶段（第一部分）：过期会话保留与有界清理

session-retention.mjs 仅供可信维护端调用，无公开路由、无定时任务、无生产自动执行。暂定保留策略为会话到期满30天才允许删除；即使已撤销或旧权限世代失效，未满足该到期时间条件仍保留。默认只读预览，每批1—100条，仅返回时间边界和数量；实际执行必须显式 apply 并确认完全一致的 cutoff。原子 SQL 在删除时重新检查到期时间及批次上限；不会修改账号、工作区、文件、权限或备份，不输出令牌摘要。预览不是固定删除清单，并发时数量可能变化；执行前仍需人工核验目标 ACCOUNT_DB、可信时钟、恢复点和留存政策，不得把调用参数当作身份授权。30天为待确认的实施默认值，并非法律合规结论。此操作不包含文件回收、物理擦除、备份过期、审计留存或账号删除。

Node22.16 / 实际 SQLite 执行23项新断言通过，实际0001迁移及两份新增文件与远端Git Blob一致。全站巡检123项，独立安全job十套；上轮所有CI任务仍失败，未修改生产数据库、密钥或配置，尚未执行任何生产清理。

## 第九阶段（第二部分）：统一 API 安全网关

Worker 分发前接入 api-security-gate.mjs。默认未配置或 RUOSHUI_API_GATE=0 时保持现有行为；仅明确设置为1才启用，其他值对 API 拒绝服务。分类 read、write、sensitive，对应 RUOSHUI_READ_LIMITER、RUOSHUI_WRITE_LIMITER、RUOSHUI_SENSITIVE_LIMITER 三个独立边缘限流绑定；管理员、预留账号/认证路径及网络高成本探测归入敏感类。启用后仅允许 GET/HEAD/POST，限制 URL、路径及声明的 Content-Length（4 MiB），拒绝编码分隔符、NUL 及跨站/同站不同源写入或敏感请求；允许无 Origin 的合法 CLI，但仍须通过各路由原有认证。普通读取不统一限制 Origin。仅可信 Cloudflare 边缘的 CF-Connecting-IP 用于分类限流，不信任转发头，不记录 IP；限流失败、无绑定、来源不合法及2秒超时返回503，超过限额返回429，Retry-After 60秒为建议值。限流绑定策略、可信边缘、真实跨站兼容须测试后启用；网络与研究管理员已有专属限流及授权仍保留。全局 Content-Length 只是声明长度检查，不代替各路由真实流式大小和超时检查；静态资源不受本组件保护，本组件也不是实际 Cloudflare WAF 或全局精确流量控制。

真实 Node22.16 Request/Response 与模拟限流绑定88项新断言通过，两份新增文件与本地测试 Git Blob 一致。新增 Worker 组卷不转发及 health 集成断言，未运行完整 Worker CI。全站巡检124项，独立安全job十一套。未配置任何生产绑定、WAF、开关、数据库或模型，当前网关不启用；上线前须通过完整CI与真实 Cloudflare 验收并确认各类限额、监控、回滚及现有API兼容。

## 第九阶段（第三部分）：正式组卷正文限时读取

Worker 的正式组卷 POST generate/search/export 使用独立 exam-request.mjs，复用 readResearchJson（实际 UTF-8 字节最多20000、总读取时限8秒、错误时取消读取）。保留严格 Origin 检查，拒绝压缩正文、无效长度、错误 JSON 类型、非对象配置及异常导出参数；仅转发允许的顶层业务字段，嵌套 config 仍由下游组卷服务按原契约验证。与可选统一网关独立生效，不改服务绑定或其他认证。新增29项真实 Node22.16 Request/ReadableStream 断言通过，两份新增文件与本地测试 Git Blob 一致；未通过完整 Worker CI，真实服务兼容性和生产验收待完成。统一巡检125项，独立安全job十二套。未修改生产环境、数据库或模型。

## 第九阶段（第四部分）：私有文件存储操作总时限

private-files.mjs 的 R2 put/delete 调用以及下载 get、正文读取、摘要校验、返回前再次鉴权新增默认8秒的等待时限（维护核心内部可测试参数1—30000毫秒，不暴露给用户）。下载拒绝空块、超出声明大小的块及摘要不符，超时后尝试取消流，取消不返回时不继续等待；迟到的 get 对象也尝试取消。R2 写入与删除本身可能在调用方超时后仍完成，不能保证底层取消；上传保留 pending、删除保留 deleting，不发布文件或错误释放配额。超时返回503，保留原所有者检查与文件完整性验证。该时限不覆盖最初的 D1 认证/预留操作或最终元数据提交，不能称为整个 HTTP 请求的全局超时。仍须在实际 Cloudflare 环境验证限流、超时和存储一致性，故障记录不自动清理。

真实 Node22.16 SQLite 与模拟 R2 私有文件测试78项通过（在原61项基础上增加17项），另复测组卷29项及统一网关88项通过；相应核心及测试 Git Blob 已核对。全站巡检仍为125条命令，独立安全job十二套，扩展已有测试不重复计数。PR #102/#103 已合并；#103 完整CI及发布工作流仍失败。本轮无生产R2、D1、WAF、绑定、密钥或模型变更，不宣称生产修复。

## 第十阶段（第一部分）：安全 Cookie 与会话管理接口

新增 /api/account/session (GET)、/api/account/logout (POST)、/api/account/logout-all (POST)，统一 API 网关先执行，再分发。默认关闭（RUOSHUI_ACCOUNT_SESSION_API 未配置或0），启用必须同时设置 RUOSHUI_API_GATE=1、配置敏感限流和独立 ACCOUNT_DB，缺失配置返回503。仅 HTTPS，拒绝跨源、同站不同源、重复 Cookie、请求正文、查询参数及额外 Authorization；POST 必须精确同源 Origin。Cookie 使用 __Host- 前缀、Secure、HttpOnly、SameSite=Strict、Path=/、无 Domain、受限 Max-Age；只返回当前账号最小身份信息，不返回令牌。无缓存、无跨源响应授权；单设备退出撤销当前令牌、全设备退出更新账号权限世代；数据库错误返回通用503，不误报退出成功。会话签发仍只允许可信服务器核心调用，未建设真实身份提供方、公开注册/登录、前端用户中心、云同步接口。Cookie 序列化函数不是身份验证，不可用于接收用户提供的令牌。旧域名与新域名不共享 Cookie；尚未迁移域名或数据。

实际 Node22.16/SQLite/Request 51项新断言及原账号62项复测通过，新增模块、测试及实际账号核心、0001迁移与本地运行 Git Blob 一致。全站巡检126项，独立安全job十三套。Worker 接入顺序另作静态检查，完整 Worker CI、真实浏览器 Cookie 行为和云端验证未完成。前一轮 CI 所有组均失败；无生产开关、绑定、D1、R2、WAF、密钥或模型修改。

## 第十阶段（第二部分）：用户中心会话管理界面

新增 account-center.html/css/mjs，首页导航入口。默认不自动调用会话接口；用户手动检查后仅显示角色与到期时间，不显示账号 UUID、令牌或授权凭据。仅同源固定路径、credentials same-origin、no-store、拒绝重定向、8秒 AbortController；不发送正文、Authorization 或第三方请求，不读写本地存储。全部设备退出需明确确认；重复请求阻止、错误时清除显示的身份并提示结果未确认；页面离开和 BFCache 恢复重置会话显示。不清除用户本机资料。页面及无扩展名路径声明 no-store/noindex、独立严格 CSP 及 no-referrer；真实 Cloudflare 静态头与 Cookie 仍需验收。

新增41项真实 Node22.16 断言（模拟 DOM/HTTP）通过；原账号62项与会话API51项实际 Node/SQLite 复测通过，本轮共154项。新增五个文件与本地 Git Blob 一致。独立 Python Playwright Chromium 脚本语法检查通过，但本地 Chromium 导航被环境策略 ERR_BLOCKED_BY_ADMINISTRATOR 拒绝，未完成浏览器验收。统一巡检127项、独立安全job十四套。未新增公开登录或注册，不自动签发令牌，不启用账号服务、云同步、生产绑定、WAF、密钥或数据库修改。真实身份提供方与账号绑定仍待建设，前一轮 CI 和生产部署均失败。

## 第十阶段（第三部分）：Google OIDC 身份验证与一次性事务核心

独立 ACCOUNT_DB 可选迁移 0005_google_identity.sql，新增预绑定 Google subject 与一次性事务表。仅可信维护端预绑定，不根据邮箱自动归并，不自动创建账号、不授予角色、不签发会话。state、浏览器随机秘密、nonce、PKCE verifier 均生成或要求256位随机值，数据库只存 SHA-256 摘要，事务5分钟过期；PKCE challenge 为 S256，成功验证后原子删除事务，重复并发解析最多一次成功。失败和过期事务尚需有界清理；不要在日志中输出事务原值。解析身份后未来签发会话必须再次校验绑定和当前权限，避免绑定变更竞态。

使用 WebCrypto RS256 验证 ID Token，严格匹配 kid、签名算法、issuer、单一 client ID audience、可选 azp、nonce、时间及 subject，拒绝 token 指定密钥、未知或重复 key。角色仅从数据库获取。参考 Google 官方 https://developers.google.com/identity/openid-connect/openid-connect 。JWKS 必须由可信服务端从固定 Google HTTPS 公钥端点获取，不能从请求参数、JWT header 或任意用户来源获取；当前未实现网络获取/缓存、OAuth 授权码交换、回调 Cookie、限流及 HTTP 路由。该组件不是完整登录，不允许直接把浏览器提交的凭据视为已完成授权码交换；后续需完整认证流程、独立配置、密钥管理及真实 Google 验收，生产默认仍关闭。

真实 Node22.16 / SQLite / 2048位RSA签名 39项新断言通过，原账号62项与会话API51项复测通过，共152项；三份新增文件与本地 Git Blob 一致。统一巡检128项，独立安全job十五套。测试签名使用本地生成的测试密钥，不代表实际 Google 登录成功；上一轮全站CI与生产部署失败，未更改生产数据库、账号绑定、Cloudflare配置或模型。

## 第十阶段（第四部分）：Google 官方端点与授权码交换

新增 google-transport.mjs，固定 Google 官方授权、令牌交换与 JWKS HTTPS 端点；参考 https://developers.google.com/identity/openid-connect/reference 和 https://developers.google.com/identity/openid-connect/openid-connect 。仅使用 openid scope、authorization code、state、nonce 与 S256 PKCE；回调 URI 固定为 https://rhmath.pages.dev/api/auth/google/callback（预留，尚无路由），不允许调用方替换，不启用新域名。密钥和授权码仅供可信服务端 POST 表单，不输出至日志、页面或 URL；仅返回 ID token，丢弃访问及刷新令牌，ID token 必须继续通过已合并的签名和 claims 验证。每次外部请求默认8秒时限，64 KiB实际 UTF-8 JSON 字节上限，拒绝重定向、错误 HTTP、非JSON、非法字符和异常响应；超时尝试取消正文和迟到响应，错误信息不含原始凭据。不缓存 JWKS，目前尚未实现受限缓存、刷新策略及整体登录流程总时限。

真实 Node22.16 执行41项断言通过（模拟 Google HTTP，真实 Request/Response/ReadableStream）；两份新增文件与本地测试 Git Blob 一致。统一巡检129项。PR #108 已合并，原身份核心39项为前轮测试记录，不重复声称复测。本轮未调用真实 Google token 端点，未加入 HTTP 路由、自动注册、签发会话、生产 OAuth 凭据、绑定、数据库或模型修改；回调流程、浏览器事务、身份绑定管理、生产限流与真实 Google 验收待完成。#108 的 CI/部署全部失败，保留发布门禁。

## 第十阶段（第五部分）：Google 登录事务与绑定会话签发核心

新增 google-login-transaction.mjs 仅供可信服务器调用，仍未接入 HTTP 路由。启动事务使用独立 __Host-ruoshui-google Cookie，Secure、HttpOnly、SameSite=Lax、Path=/、无 Domain、5分钟有效期，保存浏览器随机数、nonce、PKCE verifier；授权 URL 仅包含 state、nonce 和 S256 challenge，不含 verifier 或客户端密钥。数据库仅存四个随机值摘要。回调在对 Google 发出任何网络请求前以原子 DELETE 消耗匹配且未过期的事务；失败必须重新发起，避免并发重放。随后调用已固定的官方 token/JWKS 端点、校验真实 RSA 签名及 claims，在 INSERT SELECT 内根据已验证 subject 与活跃账号的绑定关系及当前权限世代签发12小时会话，仅存摘要；未知或停用账号不签发、不自动注册或按邮箱合并。每次外部调用仍采用8秒等待时限，签发前另检查回调开始以来30秒的时间边界；这不是覆盖全部 D1 调用的硬超时。Cookie 清除、回调参数白名单、精确跨站导航例外、限流、已有会话处理、废弃登录事务清理、真实浏览器与 Google 配置验收须在下一步路由接入完成。生产不得接受调用者传入的 fetcher、时钟、JWKS 或身份数据。

实际 Node22.16 SQLite 与真实 RSA 签名验证47项新断言通过（模拟 Google HTTP）。两个新增文件及使用的 google-identity、google-transport、0001/0005 迁移 Git Blob 与本地实际测试一致。全站巡检130项、独立安全 job 十七套。PR #109 已合并，其41项为上一轮测试，不重复声称本轮复测。#109 完整 CI 与生产发布仍失败；本轮无公网登录、生产凭据、D1/R2 配置或模型修改。

## 第十阶段（第六部分）：Google HTTP 登录入口与回调

Worker 在统一网关之后分发 /api/auth/google/start（同源 POST、空正文）和 /api/auth/google/callback（GET）。仅 RUOSHUI_GOOGLE_LOGIN=1 且账号 API、统一网关、敏感限流、独立 ACCOUNT_DB 与 Google 客户端配置全部满足时可使用；默认关闭。回调跨站例外仅限现有 https://rhmath.pages.dev 固定路径、无 Origin、Fetch Metadata 顶层 document 导航，仍须经过原限流、地址长度和方法限制，不放宽其他接口。启动拒绝已有会话 Cookie、查询参数和非空正文；空表单读取最多两次、1秒等待。回调拒绝重复参数、未知参数、错误 issuer、缺失或非法 state/code，不接受自定义跳转；有效回调路径的处理结果固定跳转用户中心 login=ok/failed，清除临时 Cookie，成功时另签发 Strict 会话 Cookie。响应 no-store/no-referrer/严格 CSP，错误不回显授权码或提供方细节。回调可见的已有会话 Cookie 时拒绝替换，但 Strict Cookie 在真实跨站回调可能不发送，尚不能保证并发标签页账号切换隔离；正式上线前需解决该边界、验收多 Cookie 头和浏览器 Fetch Metadata 兼容性，并配置事务清理、绑定管理、限流/WAF 及安全日志策略（尤其回调 URL 查询参数的脱敏）。未实现用户中心登录按钮及真实 Google 凭据配置。

实际 Node22.16 SQLite/RSA/Request 新58项断言通过（模拟 Google HTTP/限流），原47项事务断言复测通过；新路由、网关、测试及使用的既有源码和迁移 Git Blob 与本地一致。Worker 分发顺序静态核验，未运行完整 Worker/真实浏览器。统一巡检131项，独立安全 job 十八套。前一轮完整CI及生产部署失败，保留原发布门禁。无生产账号服务启用、配置、数据库、密钥或模型修改。

## 第十阶段（第七部分）：受控账号绑定与登录事务保留

新增 google-login-maintenance.mjs，仅供可信维护端调用，不设公网接口、不自动执行。bindVerifiedGoogleMember 只绑定独立验证过的 Google subject 与已存在、活跃的普通账号，需要明确重复确认账号 UUID 和 subject；SQL 内检查角色与状态，主键与唯一约束防止 subject 或账号被重新绑定，冲突返回 bound=false。此组件本身不验证 Google token，不证明人工确认者有权限，必须由有权维护者先在可信环境验证 Google OIDC 身份和绑定授权；不接受邮箱或未经验证的外部 subject，不创建账号、签发会话、替换或解除旧绑定，不支持直接绑定运营账号。现有绑定账号的角色变化仍由既有会话世代机制保护。

maintainExpiredGoogleAttempts 默认只读预览，暂定事务到期后再保留5分钟，每批1—100条；显式 apply 且 confirmCutoff 完全匹配方可在单条 SQL 中再次核对期限后删除。只返回数量和截止时间，不输出摘要或身份数据，不触及会话或账号。正式维护须核验目标库、可信时钟、授权及保留策略，未启用定时任务。

本轮真实 Node22.16 SQLite 新30项断言、HTTP 回调58项及事务47项复测通过，共135项；新增文件、两套回归及0001/0005迁移 Git Blob 与实际本地测试一致。全站巡检132项、独立安全job十九套。多标签页与 Strict Cookie 跨站回调冲突仍未解决，登录按钮和结果展示暂缓，生产开关保持关闭。前一轮CI和部署失败，未修改生产数据库、绑定、密钥或模型。

## 第十阶段（第八部分）：Google 同源二次确认核心

新增可选 ACCOUNT_DB 0006_google_confirmation.sql 和 google-confirmation.mjs，仅供可信服务端调用。设计目标为跨站回调不直接创建会话，而是对已独立验证的 Google subject 生成60秒待确认凭据，数据库仅保存随机凭据摘要及绑定账号、权限世代、有效期；Cookie 使用 __Host-、Secure、HttpOnly、SameSite=Strict。确认核心只接受固定生产源和 /api/auth/google/confirm 的同源 POST、无正文、无查询参数、无 Authorization；拒绝任何已有正式会话 Cookie 和重复确认 Cookie。DELETE RETURNING 原子消费一次性凭据，签发时重新检查 subject 绑定、账号状态及权限世代，避免停用或重新绑定后复用；消费后失败必须重新登录。SQLite RETURNING 与 D1 first() 参考官方文档，真实 D1 行为仍需验收：https://www.sqlite.org/lang_returning.html ，https://developers.cloudflare.com/d1/worker-api/prepared-statements/ 。

真实 Node22.16 SQLite 新39项断言通过；0001/0005迁移及本轮三个文件的 Git Blob 与实际本地运行一致。统一巡检133项、独立安全job二十套。当前仅完成核心，旧 HTTP 回调未切换，未开放 confirm 路由或用户中心登录按钮；两种不同待确认凭据并行、浏览器 Cookie 可见性、过期确认记录清理、D1 端到端与生产 CI 均待验证。正式启用前必须切换回调、测试并发、限制凭据积累及完成真实浏览器测试。未执行0006生产迁移、未开启登录、未修改生产账号、密钥或模型。

## 多存储扩展与容量边界

见 [多存储架构与容量规划](RUOSHUI-STORAGE-ARCHITECTURE.zh-CN.md)。本轮新增离线容量评估32项真实 Node 断言通过（合成指标），统一巡检134项、独立安全任务21套。D1 仍保留身份及轻量结构化业务，PostgreSQL/Hyperdrive、专用 R2、Durable Objects 等为按需扩展目标，不代表已配置。PR #116 同源确认核心已合并，未切换旧回调；生产 CI 仍失败，不开放登录或迁移生产数据。
