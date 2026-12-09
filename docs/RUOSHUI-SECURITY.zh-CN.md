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
