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
