# 弱水百宝箱多存储架构与容量规划

## 当前状态与边界

现有研究接口使用 DB，独立账号核心预留 ACCOUNT_DB；私有文件组件预留专用 R2。未核验真实生产容量、绑定或流量。SQLite 本地回归并不证明生产 D1 性能。以下为目标架构，不代表已经采购、开通或迁移。保持网站与独立 APK/模型项目的部署边界。

## 数据归属与扩展路径

| 业务 | 首选存储 | 扩展路径 |
| --- | --- | --- |
| 账号、身份绑定、会话、授权 | 独立 D1 ACCOUNT_DB | 按真实负载评估 PostgreSQL；迁移期间单一授权事实源 |
| 开放数学研究、审计 | 现有 DB；高增长审计可独立分库 | 复杂关联、报表及历史归档按需迁往 PostgreSQL |
| 大型题库、组卷及游戏项目 | 独立业务库，当前服务保持不变 | PostgreSQL 经 Hyperdrive，先测试索引、事务与并发 |
| 用户文档、图片、PDF、媒体、游戏资源、加密备份 | 专用私有 R2 | 数据库只存所有者、对象引用、摘要和状态 |
| 多标签页登录竞争、实时协作 | 独立协调组件 | 评估 Durable Objects，不能以最终一致缓存替代身份事务 |
| 非敏感缓存 | KV，必要时评估 Redis | 不以缓存作为撤销、权限、授权事实源 |
| 文献及知识语义检索 | 可选 Vectorize | 向量索引仅为派生数据，检索后重新核验所有者 |
| 异步批处理 | 可选 Queues | 幂等处理、失败队列、权限复核、资源预算 |
| 本机离线草稿 | IndexedDB | 同步默认关闭、明确用户授权 |

Cloudflare D1 官方当前单库上限为免费500 MB、付费10 GB，单库查询逐个执行。按十进制字节进行保守规划，不根据账号数猜测吞吐。参考：https://developers.cloudflare.com/d1/platform/limits/ 、https://developers.cloudflare.com/workers/platform/storage-options/ 、https://developers.cloudflare.com/hyperdrive/reference/supported-databases-and-features/ 。

## 容量评估

scripts/ruoshui-storage-capacity.mjs 接收经维护者核验的各逻辑库聚合指标：sizeBytes、p95Ms（数据库请求端到端延迟）、overloadRate（过载错误比例，0—1）。建议使用相同时间窗口、足量样本及代表性峰值；输入缺失不会被当成零，未知不得视为正常。不同库单独评级，不合并为一个容量池。最多32个观测标签，不能传入用户标识或真实密钥。阈值是初始工程建议，不是服务商保证：

| 级别 | 容量占用 | p95 | 过载率 |
| --- | ---: | ---: | ---: |
| 观察 | 60% | 50ms | 0.1% |
| 规划扩容 | 80% | 100ms | 1% |
| 紧急评估 | 95% | 250ms | 5% |

任一信号触发取最高等级；缺失指标另行标识。长期趋势与峰值压测才能决定分库或 PostgreSQL 接入。不因单次告警自动迁移、删除或创建服务。当前未采集实际生产指标。

## PostgreSQL 实施门禁

1. 先修复 CI 与发布验收，确认生产绑定、套餐、容量、实际读写量、p95、慢查询及备份恢复点。
2. 新业务优先隔离，选择受控 PostgreSQL 提供方及区域，TLS、最小权限、专用连接与秘密管理；Hyperdrive 不提供 PostgreSQL 数据库本身。成本、地域和提供方需确认。
3. 先做兼容层及合成数据测试；核验 SQLite 与 PostgreSQL 的类型、约束、事务、并发及 SQL 差异，不直接复制迁移脚本。
4. 生产迁移需经授权，建立加密备份、恢复演练、行数/摘要核对、冻结或可靠增量同步、切换与回滚。禁止未经设计的双写身份权限。
5. 每个数据域维持单一权威来源；R2 对象与 SQL 不共享事务，保持 pending/ready/deleting 故障隔离及只读核对。

本轮真实 Node22.16 容量评估32项断言通过，使用合成指标；两份源码 Git Blob 与本地一致。没有新增真实数据库、改变现有 D1、开通付费服务或读取生产数据。

## 第一项实施：独立公开业务目录的双后端访问契约

新增 catalog-store.mjs、D1 与 PostgreSQL 各自独立的可选目录建表脚本。仅面向新建、独立、已公开的数学/物理/化学目录元数据，不含题目正文、账号、权限、私有文件或原有题库迁移。适配器须由可信服务端显式选择 d1 或 postgres，不自动回退或双写；固定 SQL、参数绑定、发布标志过滤、50条分页上限、ASCII ID 的一致排序、结果形状检查及通用错误。PostgreSQL 接口由未来可信驱动提供 query(sql,params)，当前没有安装驱动、Hyperdrive 绑定或公网路由；驱动应配置 TLS、只读最小权限、超时和连接生命周期。现有 D1/研究库与组卷服务完全不变。SQL 时间字段目前为固定长度文本，适配器只检查格式，真实导入必须进一步验证日历时间与规范化 Unicode 长度等跨库约束。

Node22.16 实际执行28项断言通过：真实 SQLite 执行 D1 建表脚本及查询；PostgreSQL 仅验证参数契约并用 SQLite 代理模拟查询，不是 PostgreSQL 引擎验收。四份新增文件 Git Blob 与本地测试一致。PostgreSQL SQL 尚未在真实引擎执行，需独立 PostgreSQL 测试实例、并发/超时及查询计划验证后才可接入生产。全站巡检135项、独立安全任务22套。此前 CI 所有任务仍失败，未确定根因；不更改部署门禁，不创建付费资源、不读取或迁移生产数据。

## 第二项实施：PostgreSQL 连接健康探针与独立引擎验收

catalog-postgres-health.mjs 仅供可信维护端调用，注入受控 connect 工厂，核验预期数据库及角色、选定角色特权、目录表读取权限、表级/部分列级写权限、公用 schema 创建权限及固定字段查询。默认4秒总等待时限（允许1—10000毫秒），覆盖连接、两次查询及关闭；迟到连接尝试关闭，失败时只返回通用错误，不返回 DSN、角色或数据库名。此探针不是全面权限审计，不核验所有角色继承/SET ROLE 能力、其他 schema、列级读取、TLS 或实际服务端取消；超时不保证底层连接已取消，可信驱动仍需独立连接、语句超时与释放机制。尚未接入真实驱动、Hyperdrive 或公网接口。

新增独立 PostgreSQL 16 验收 workflow：使用一次性 service container 与合成数据，psql 实际执行已有迁移两次、角色最小权限检查、已发布过滤、分页及拒绝写入/删除，最后回滚。该 SQL fixture 不是 Node 驱动集成验收，不可用于生产库。当前本地环境没有 PostgreSQL 服务或 psql，未实际运行该 SQL；工作流状态需核验。Node22.16 实际运行30项健康探针断言通过（模拟连接），两份文件 Git Blob 与本地一致。全站巡检136项、独立安全任务23套。上一轮独立安全 job 失败日志仍返回 BlobNotFound，未确认根因。未修改生产 D1、R2、账号配置或创建付费数据库。

## 第三项实施：生产与预览存储拓扑隔离

新增 scripts/ruoshui-storage-topology.mjs，供可信维护端对拟部署资源标识进行离线核验。production 与 preview 必须分别提供 researchDb（现有研究 DB）、accountDb（独立 ACCOUNT_DB）、privateBucket（专用私有 R2），catalogBackend 显式选择 disabled/d1/postgres；D1 目录需 catalogDb，PostgreSQL 目录需 catalogHyperdrive，拒绝无关后端残留配置。各 D1 UUID、R2 bucket 名称及 Hyperdrive ID 在同一类型内跨业务及环境不得重复；返回仅包含后端与资源数量，不回显标识或额外字段。使用合成配置的 Node22.16 29项断言实际通过，两份新增文件 Git Blob 与本地一致。统一巡检137项，独立安全 job 24套。

该工具是离线计划预检，不是实际 Cloudflare 配置检查，不证明不同 Hyperdrive ID 指向不同 PostgreSQL 上游，也不验证资源所属账号、真实权限、备份或绑定；正式接入需另行只读核验上游数据库身份与角色、实际配置和连接。未设置生产或预览绑定、创建资源、修改数据库、部署或产生付费支出。上一轮 PostgreSQL fixture 与 security-core 日志均返回 BlobNotFound，任务步骤未返回，CI 根因仍不明；本轮保留全部发布门禁。

## 第四项实施：连接释放与合成测试库安全门禁

维护探针共享一次连接关闭尝试；同步异常、异步拒绝及超时不会触发重复 close。仍不保证底层驱动完成取消或释放，实际驱动应提供自己的超时和清理机制。Node 22.16.0 严格未处理拒绝模式实际执行39项模拟连接断言通过，两份源文件的 Git Blob SHA 与本地测试版本一致。

独立 SQL 验收增加显式 disposable-ci-only 标志、rs_catalog 数据库及 postgres 会话/当前角色核验，并要求目标表与测试角色不存在。未确认执行必须在任何测试 DDL/DML 前拒绝。工作流只接受 psql 返回3且包含预期拒绝标记，不能将连接失败或其他 SQL 错误当作安全测试通过。Bash 语法及5项模拟退出码场景通过；真实 PostgreSQL 16 未运行，门禁仅为纵深保护，不能证明数据库实例确实可丢弃。禁止使用生产连接参数。未读取或修改任何生产数据，未改变发布门禁。此前重试仍失败，日志返回 BlobNotFound。

### 第四项补充审校

重新读取 PR 实际 Git Blob，发现新增拒绝分支的美元定界符被误写为单美元，已改为成对的 `$fixture_guard$`，并重新读取 GitHub 文件确认。CI 顺序调整为缺少授权拒绝、错误授权拒绝、正确授权执行、正确授权再次执行；第二次成功是目标表与角色已清理的间接证据，不等同于完整数据库回滚审计。本地 Node 22.16.0 重新执行原39项模拟连接断言通过且两份文件 Git Blob 一致；新增 Bash 语法检查与7项模拟 psql 退出场景通过（正常、意外放行、连接失败、非预期错误、错误授权放行、正向失败、第二次执行失败）。本地无 PostgreSQL/psql，npm DNS 解析失败，未实际执行 SQL，不能宣称真实引擎验收完成。继续保留发布门禁。

## 第五项实施：双后端公开目录数据一致性

目录适配器拒绝无效日历日期、非规范 UTC 秒级时间、0000 年、24 时、闰秒及尾随字符；标题以 Unicode 码点计数（最多512），拒绝 NUL、孤立代理项与空白标题，不做 Unicode 规范化。PostgreSQL 查询显式限定 public.rs_public_catalog，以减少 search_path 歧义；D1 查询保持原样。现有 SQL 迁移不变，约束仅在读取适配器生效，尚非数据库写入约束。Node22.16.0 实际执行64项双后端模拟响应断言、28项原目录断言（真实内存 SQLite，PostgreSQL SQL 由 SQLite 代理）通过；适配器、新旧测试与 D1 SQL 四个本地 Git Blob SHA 与仓库一致。新增测试纳入统一巡检和独立安全任务，扩大 PostgreSQL CI 触发范围。真实 PostgreSQL 及部署尚未通过；不改变生产资源、不绕过发布门禁。

## 第六项实施：目录异常响应与输入边界

拒绝非法后端配置及非对象列表参数，防止类型转换选择错误后端或泄漏原生异常；D1 显式非成功状态拒绝，空洞数组、超量响应、错序、重复、跨学科及游标越界记录统一拒绝。保留既有参数化 SQL、分页及通用 400/503 错误。Node22.16.0 本地实际新增67项模拟断言通过，原目录28项（真实内存 SQLite、模拟 PostgreSQL）与数据一致性64项复跑通过，总计159项。两个新增/修改源码 Git Blob 与本地测试版本一致，新增测试接入统一巡检和独立安全任务。尚未取得真实 PostgreSQL 与全站 CI 通过结果，未变更生产数据库、部署配置或发布门禁。

## 第七项实施：目录查询等待时限与并发预算

新增 catalog-query-budget.mjs，目录适配器按实例共享查询预算，默认等待4秒、并发8，配置范围分别为1—10000毫秒及1—64。额度耗尽立即拒绝；超时只结束调用方等待，仍占用额度直至底层 Promise 实际完成或拒绝，避免反复超时造成无界积压。两种后端统一返回通用503，不回显内部错误。长期不结束的底层操作会持续占用额度；本模块不能保证服务端取消、连接回收或跨 Worker 实例的全局并发限制，实际驱动仍需服务端语句超时、连接池生命周期、受控重建与全局资源治理。

Node22.16.0 本地以严格未处理拒绝模式实际执行21项预算测试及26项双后端模拟集成断言，共47项通过；四份源码及测试 Git Blob SHA 与实际测试版本一致。两套新增测试纳入统一巡检、独立安全任务及构建门禁，并将前两阶段目录验证与异常响应测试纳入构建。完整构建、生产真实 PostgreSQL 和 GitHub Actions 尚未验收，不修改数据库或部署资源。

## 第八项实施：PostgreSQL 只读连接池契约

新增 catalog-postgres-pool.mjs，接受可信且专用的 node-postgres 兼容 pool，不导入真实驱动、不接收 DSN。与目录访问层共享固定 SELECT SQL 白名单；连接获取后开启 BEGIN READ ONLY，在同一事务内设置 statement_timeout（默认2500ms）和 lock_timeout（默认1000ms），执行参数化查询并检查命令结果；只有确认 COMMIT 成功才 release(false)，其他情况请求 release(true) 销毁连接。所有错误统一处理，释放只尝试一次。参考 node-postgres 官方连接池接口 https://node-postgres.com/apis/pool 及 PostgreSQL 官方事务、会话参数文档 https://www.postgresql.org/docs/16/sql-set.html 。

真实 Node22.16.0 以严格未处理拒绝模式执行53项模拟连接池断言、14项目录集成断言，共67项通过，四份修改及新增源文件 Git Blob SHA 与本地测试一致。两套测试加入统一巡检、独立安全任务及构建门禁。适配器尚未实例化真实池或接入公网路由。事务内参数不限制池等待、BEGIN、网络故障或所有事务总时长；真实池需有限连接等待、TLS、最小权限、专用且处于空闲事务状态的连接、正确的销毁实现、错误监听和部署生命周期管理。应用等待超时仍保留并发预算至底层操作完成。未安装 PostgreSQL/psql、未真实执行 SQL、未完成全站构建或 CI、未部署、未变更生产资源。

## 第九项实施：PostgreSQL 16 真实驱动独立验收

新增真实驱动验收脚本及独立 driver-fixture CI job，使用一次性 PostgreSQL 16 服务容器、仅测试用途的固定凭据与临时目录安装的 pg@8.16.3（直接版本固定，传递依赖未锁定）。原 psql 任务保留，两个任务独立。真实验收脚本在加载驱动前核对 GitHub Actions、显式授权标志、回环地址、数据库名、角色、测试密码、端口与模块绝对路径；连接后核对服务端版本、数据库和角色身份、目标表与测试角色不存在。此为纵深防护，不替代实际独立服务容器。脚本创建独立只读角色及合成数据，验证目录读写边界中的已发布查询、分页、只读事务、事务内语句与锁时限、真实锁冲突 SQLSTATE 55P03、异常连接销毁及恢复。清理自身创建的测试对象和角色，CI 连续运行两次验证清理；不会使用生产连接参数。未新增正式运行时驱动或 Hyperdrive 配置。

本地 Node22.16.0 实际执行原53项模拟连接池、14项集成断言以及8种真实执行的门禁拒绝场景，全部通过；新增验收脚本通过 node --check，两个新增脚本 Git Blob SHA 与本地一致。门禁拒绝测试已纳入统一巡检、安全任务和构建门禁。当前环境无 PostgreSQL、psql、pg，npm DNS 解析未成功；真实驱动脚本尚未对数据库执行，完整 CI 和发布仍待验收。此前三项工作流均失败，不将新增验收代码视为测试通过，不修改生产资源或绕过发布门禁。

## 第十项实施：独立 Node 维护端 PostgreSQL 直连 TLS 配置

新增 catalog-postgres-direct.mjs，接受可信 node-postgres Pool 构造器及显式主机、端口、账号、密码和可选 CA，限制 DNS 名称及资源配置，不传递任意连接字符串或调用方 SSL 覆盖参数。配置证书校验、SNI、最低 TLS 1.2，默认连接池4条连接、连接等待2秒、空闲连接10秒、连接寿命300秒、语句及空闲事务时限；空闲连接错误仅向维护端传递通用信息，关闭调用共享同一 Promise 并禁止关闭后获取新连接。可选 CA 仅检查 PEM 外形，实际证书解析及握手由 TLS/驱动执行。本模块仅面向可信 Node 维护进程，不是 Hyperdrive 配置，不接入 Worker 路由；调用者仍须提供可信驱动、独立最小权限账号及受控进程生命周期。参考 https://node-postgres.com/features/ssl 和 https://node-postgres.com/apis/pool 。

Node22.16.0 本地严格未处理拒绝模式实际运行42项模拟断言通过，两份 Git Blob SHA 与测试文件完全一致；新增测试已纳入巡检、安全任务与构建脚本。尚未执行真实 TLS 握手、实际 pg 驱动连接或完整构建；此前 SQL 与真实驱动 CI 均失败且日志 BlobNotFound，不能确定根因。未修改生产数据、部署配置或付费资源，继续保留发布门禁。

## 第十一项实施：Hyperdrive 请求级目录适配

新增 catalog-hyperdrive.mjs，由可信 Worker 调用方在每次 invocation 内传入独立 Hyperdrive binding 及 pg Client 构造器。每个目录操作建立新的客户端，复用原有只读事务、参数化 SQL、语句及锁时限、查询预算；客户端结束尝试共享同一 Promise，连接失败、查询异常及错误事件均脱敏，不使用跨请求全局 Pool，不接受用户提供的 DSN。每实例默认单并发、可配置1—4，默认连接等待2秒、应用等待4秒。应用等待超时不会主动取消底层查询，底层任务未结束仍占用额度；不保证 Worker invocation 结束后异步清理继续执行。Hyperdrive 自身负责上游连接池及请求结束时边缘连接清理。真实集成需在独立预览环境提供 nodejs_compat、兼容日期至少2024-09-23、pg 8.16.3 或受支持版本、独立 Hyperdrive binding、核验上游 TLS 与最小权限、缓存策略及连接容量；不得将 Worker 全局变量保存为已连接客户端。参考 https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/ 、https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/ 、https://developers.cloudflare.com/hyperdrive/concepts/connection-pooling/ 。

本地 Node22.16.0 严格未处理拒绝模式实际执行44项新增模拟 Client 断言、53项既有模拟池测试及14项集成测试，共111项通过；新增两份文件的 Git Blob SHA 与本地测试版本一致。新测试纳入统一巡检、安全任务及构建门禁。未安装真实驱动、配置或创建 Hyperdrive、执行真实 Worker 请求、连接生产数据库或完成全站构建。之前三个 CI 工作流仍失败；保留发布门禁。

## 第十二项实施：默认关闭的公开目录 HTTP 接口

新增 catalog-api.mjs，主站 Worker 在原有 apiSecurityGate 之后分派精确路径 /api/public-catalog。仅接受 GET，支持 id 单条查询或 subject（math/physics/chemistry）及 after、limit 游标分页；拒绝重复、未知、混合或非法参数，限制 URL 长度，返回 no-store、nosniff JSON，统一隐藏内部错误。默认无配置或 disabled 返回404；启用时必须明确 RUOSHUI_API_GATE=1 且 RUOSHUI_CATALOG_BACKEND=d1 或 hyperdrive，禁止隐式后端回退与双绑定。D1 使用独立 CATALOG_DB，拒绝与 DB、ACCOUNT_DB 对象完全相同的配置；对象身份判断不能代替实际 Cloudflare 资源 ID 隔离核验。Hyperdrive 使用独立 CATALOG_HYPERDRIVE 及可信调用方注入 Client；当前主站未安装/注入真实 pg Client，故选择 hyperdrive 时仍安全返回503，不应启用该生产配置。单请求创建目录实例，不能视为跨请求全局限流。主站未设置任何启用变量或新资源绑定。

本地 Node22.16.0 严格模式实际执行46项新增 HTTP 模拟绑定断言、44项原 Hyperdrive 断言复跑通过，共90项；两份新增文件 Git Blob SHA 与本地测试版本一致，主站 Worker 改动经 GitHub 回读核对，未执行完整 Worker 构建或真实浏览器测试。新增接口测试已纳入统一巡检、安全任务及构建门禁。上一轮三项 CI 均失败，仍未完成真实 PostgreSQL、Hyperdrive 和生产部署，不修改生产数据库或资源，不绕过发布门禁。

## 第十三项实施：公开学科目录前端

新增 public-catalog.html、public-catalog.css、public-catalog.mjs，复用主站品牌样式、明暗主题及响应式布局，提供数学、物理、化学切换、10/20/50条分页、上一页/下一页、编号精确查询、空结果和错误状态；默认不自动发起查询。采用 AbortController 与请求序号隔离过期响应，8秒客户端等待时限，响应形状与游标检查，纯文本 DOM 渲染，固定同源 API 路径且不携带凭据。首页教育学习分类增加入口，页面及无扩展名路径配置严格 CSP（同源脚本、样式、图片及连接），接口仍默认关闭；仅展示目录元数据，不宣称题库正文已接入。

本地 Node22.16.0 实际执行47项模拟 DOM/fetch 与静态结构断言通过；四份新增页面、样式、模块及测试 Git Blob SHA 与本地一致。新增测试接入统一巡检、安全任务及构建门禁。已尝试启动真实 Chromium，但访问本地 HTTP 测试地址返回 ERR_BLOCKED_BY_ADMINISTRATOR，未完成真实浏览器布局、移动端交互、CSP 运行或端到端验收；完整构建及上一轮三个 CI 仍未通过。未启用生产接口、修改数据库、创建资源或部署。

## 第十四项实施：学科目录来源核验与离线导入预检

本轮核对以下实际固定版本，不复制题目正文、解答或待审标题：

| 来源 | 固定提交 | 实际核验 | 本次正式准入 |
| --- | --- | --- | ---: |
| [物理题库索引](https://github.com/jackxiang0329-source/ruoshui-physics-bank/blob/11f79779da4db7d817bec3c6ca1b1dae422b24e4/data/index.csv) | 11f79779da4db7d817bec3c6ca1b1dae422b24e4 | 452 条记录，末列均为待独立复核；本轮未发现根 LICENSE 文件 | 0 |
| [化学发布清单](https://github.com/jackxiang0329-source/ruoshui-chemistry-bank/blob/69d92ecef5b501cf29e57261d8ed870887808a6e/release/chemistry-approved-manifest.json) | 69d92ecef5b501cf29e57261d8ed870887808a6e | 1060 条编辑记录，批准数为0，正式发布 items 为空 | 0 |
| [数学竞赛仓库说明](https://github.com/jackxiang0329-source/ruoshui-national-olympiads-bank/blob/5fb5102383f7ff3abfe6368bb6fe38a0083a8de0/README.md) | 5fb5102383f7ff3abfe6368bb6fe38a0083a8de0 | 声明296个集合路径及保留全部权利，数据再分发需要书面许可 | 0 |

新增 scripts/catalog-import-plan.mjs、scripts/preview-ruoshui-catalog-import.mjs、data/catalog/approved-manifest.json 和独立回归测试。维护者须先逐项核实人工批准及元数据再分发权利，才可登记来源仓库名、固定40位提交 SHA、原始题号 sourceId、标题、真实发布时间 publishedAt、review=human-approved、rights=metadata-redistribution-approved 及可追踪 approvalRef。schema=1；items 为记录数组。来源白名单仅限上述三仓库，不自动读取私有仓库、候选题、题目正文或解析。校验字段、日期、Unicode 字符、大小写归一后的题号冲突及条数上限，生成按 ID 排序的带来源和批准引用的预览 JSON。清单声明本身不构成独立审核或版权授权证明，仍需维护者核对真实源文件、批准记录和权利文件；并非自动从 GitHub 同步或验真。初始清单为空，禁止以合成测试数据替代真实批准记录。

运行：`node scripts/preview-ruoshui-catalog-import.mjs data/catalog/approved-manifest.json`。仅输出离线预览，不连接数据库、不执行 SQL、不写生产数据。真实 Node22.16.0 本地执行36项合成审批清单断言通过，CLI 空清单返回0条、缺失文件返回非零退出码；四份新增文件 Git Blob SHA 与实际测试版本一致。回归与预检已纳入构建，完整 CI 尚未通过。来源记录及批准信息暂仅留在离线预览；现有目录数据表与生产路由配置不变。未部署，未新增付费资源。

## 第十五项实施：学科目录发布差异与撤回风险预览

新增 catalog-release-diff.mjs，复用原批准清单校验，比较两个固定清单版本，按规范化 ID 输出新增、变更（字段及前后记录）、待撤回候选和未变更 ID；同一 ID 的原批准引用被重复使用时显式标记，非空旧清单被空清单替换时标记 emptyReplacement，任何差异均标记 requiresReview。规范化排序后的记录生成 SHA-256 摘要，输入顺序不影响结果。摘要仅供一致性检查，不是数字签名、版权证明或批准真实性证明。比较基线是以前的批准清单，不是生产数据库快照；撤回候选不是删除指令，任何新增、更新、撤回仍须人工复核，工具无写库或自动发布模式。

原 CLI 保留单清单预览，新增 `node scripts/preview-ruoshui-catalog-import.mjs --compare <旧清单.json> <新清单.json>`，两个文件均需符合原上限及 UTF-8 校验；无效参数、缺失文件、非法清单与 --apply 均拒绝。Node22.16.0 本地实际执行53项新增差异与 CLI 断言、36项既有导入预检，共89项通过，新增/修改三份脚本 Git Blob SHA 与测试版本一致；实际正式空清单自身比较为0条、无差异。差异测试接入构建和全站巡检，清单目录变化触发全站巡检，独立安全任务增加实际批准清单预检且不输出内容。当前批准清单保持为空，上一轮四个 CI 工作流失败；新完整 CI、浏览器与真实数据库仍未验收。不修改生产数据库、不新增资源、不绕过发布门禁。

## 第十六项实施：独立内存 SQLite 目录事务演练

新增 scripts/catalog-sqlite-rehearsal.mjs，仅由 Node.js 内置 SQLite 创建 `:memory:` 数据库，不能传入文件路径、外部数据库连接或生产凭据。使用现有 D1 目录迁移 SQL（连续执行两次）和前一版本批准清单构造合成基线，再以参数绑定方式演练新增、更新和软撤回（published=0，保留记录）。逐条核对影响行数，事务提交前核对全部可见记录与下一版清单一致；故障注入后实际执行 ROLLBACK，并比较完整行快照。演练采取保守规则：非空清单替换为空、变更条目复用原批准引用时阻断整个事务。即使演练通过，也不能作为真实人工审核或版权授权证明。

本轮在 Node22.16.0 实际运行39项新增断言（真实内存 SQLite、合成元数据），复跑36项导入规划和53项差异测试，总计128项通过；新增两份文件 Git Blob 与本地测试版本一致，所用原迁移与两套规划器也核对 Git Blob 一致。测试接入统一巡检、安全任务及构建门禁。演练不使用实际生产数据，不测试跨多次发布保存的历史撤回状态，不写来源审计表，不等同于 Cloudflare D1 分布式事务或真实 PostgreSQL 验收。正式批准清单仍为空，上一轮四个 CI 均失败，新完整 CI 与部署仍待验收，未新增付费资源。

## 第十七项实施：多版本目录发布历史与审计演练

新增 scripts/catalog-release-history.mjs，固定使用独立 `:memory:` SQLite，沿用现有 D1 目录表结构，在演练内创建版本表与事件表（不属于生产迁移）。初始清单作为版本0，后续最多50次演练步骤；每一步须提供预期前一版本 SHA-256 摘要，拒绝陈旧基线、非空清单被清空和同一规范化条目历史批准引用复用。区分新增、更新、软撤回、恢复发布；恢复时保留同一条目 ID，必须登记此前未被该条目使用的批准引用。事件保存版本、动作、前后元数据及批准引用，目录、版本和事件写入同一事务，故障注入在审计写入之后发生，回滚核对三张表的完整快照。无变化不递增版本；拒绝或回滚不消耗批准引用。摘要不是签名，批准引用的新颖性不是人工批准或版权证明；此演练不构成防篡改日志、真实并发控制、跨进程持久化或生产审计系统。

Node22.16.0 实际执行新增38项多版本断言、原39项 SQLite 演练、53项发布差异及36项导入规划，总计166项通过。新增两份源码 Git Blob 与本地测试版本一致，所用原导入规划器、差异规划器与 D1 迁移已核对 Git Blob。新增测试纳入统一巡检、安全任务及构建门禁。未更改正式清单（仍为空）、生产迁移、生产数据库或部署配置；上轮四个 CI 均失败，当前真实 PostgreSQL、D1、Hyperdrive、完整构建及浏览器验收仍待完成。此脚本为合成数据离线演练，不增加生产资源。

## 第十八项实施：目录审计持久化候选迁移

新增独立目录库 D1 候选迁移 `0002_catalog_audit.sql`，建立版本链和审计事件表，限制摘要格式、上一版本号及摘要关联、条目和版本外键、事件类型与前后 JSON 形状、同条目批准引用唯一性。普通 UPDATE、DELETE 和冲突 INSERT OR REPLACE 被触发器拒绝。软撤回保留目录条目，避免破坏历史事件引用。需启用外键；此结构不自动校验完整清单摘要、前后事件语义、旧版本追加事件或未经审计的目录写入，不是防篡改日志或完整发布权限系统。尚未接入发布写入服务、生产迁移执行流程或 PostgreSQL 对应迁移。

Node22.16.0 实际使用临时 SQLite 文件执行42项断言通过：迁移重复执行、无效版本链、外键、批准引用、事件形状、普通修改删除及覆盖拒绝、三表事务回滚、关闭后重新连接及完整性检查、恢复提交。实际执行命令 `node --experimental-sqlite --unhandled-rejections=strict scripts/test-ruoshui-catalog-audit-schema.mjs`；两份新增文件及既有 D1 迁移 Git Blob 与本地一致。临时测试库自动删除。新增测试纳入统一巡检、安全任务和构建门禁；未执行真实 D1、PostgreSQL、生产迁移或完整构建。前一轮四项 CI 仍失败，保留发布门禁，正式批准清单不变。

## 第十九项实施：PostgreSQL 审计迁移与双库历史追加边界

新增 PostgreSQL 16 候选迁移 `catalog-migrations/postgres/0002_catalog_audit.sql`，采用显式 public schema、bigint 版本号、C 排序规则、JSONB 对象和身份字段类型核验、版本链与目录外键及同条目批准引用唯一约束。普通 UPDATE、DELETE、TRUNCATE 触发器拒绝历史变更，事件仅能插入当前最新版本；撤销 PUBLIC 对审计表及辅助函数的权限。原一次性 psql 验收脚本增加独立数据库及已有对象门禁、迁移重复执行、版本链和事件错误约束、历史修改/删除/清空拒绝、公开读角色不能访问审计表的检查。原 CI 连续执行两次并回滚清理的安排不变。此迁移及验收 SQL 已回读核对，当前环境无 PostgreSQL/psql，未实际执行，尚不视为通过 PostgreSQL 验收。

D1 候选迁移修正 SQLite NUL 字符截断可能绕过摘要及批准引用校验的问题，要求批准引用首字符为字母数字，禁止对非最新版本追加事件。实际 Node22.16.0 真实临时 SQLite 文件运行46项断言通过（原42项及新增4项），原0001迁移及修改后0002迁移、测试脚本 Git Blob 与本地版本一致。此次改动针对尚未部署的候选迁移；若已在其他环境执行旧0002，不能依赖 IF NOT EXISTS 自动更新既有 CHECK 约束，须单独规划后续迁移。最新版本追加限制不等于封存最新版本，也不等于 PostgreSQL 并发事务串行化或抵御数据库所有者篡改。仍需独立发布写入服务、事务锁及最小权限设计、真实 D1/PG 验收。上轮四个 CI 工作流失败；不执行生产迁移，不变更正式批准清单或生产资源。
