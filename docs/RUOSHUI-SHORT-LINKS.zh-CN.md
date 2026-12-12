# 弱水短链接 · 首版部署与验收
原生 MIT 实现，独立数据库 SHORT_LINK_DB，默认关闭。禁止复用 ACCOUNT_DB、研究 DB 或预览/生产数据库。
- 入口 /toolbox/short-links.html；跳转 /s/<slug>；API /api/short-links/create、list、revoke、resolve、stats。
- 生产及预览分别创建 D1、按顺序执行 cloudflare-rh/short-links-migrations/0001_short_links.sql 与 0002_password.sql（每个迁移仅应用一次）、绑定 SHORT_LINK_DB。
- 设置独立 Secret SHORT_LINK_ADMIN_TOKEN（至少 32 个高熵字符，不得使用站点通用管理员密钥）；启用 RUOSHUI_API_GATE=1 且配置原有读/写/敏感限流；确认环境隔离后才设置 RUOSHUI_SHORT_LINKS=1。
- 无密码链接公开 GET 跳转原子计数；密码链接仅成功验证后的 POST 跳转计数；HEAD 不计数；禁用后缀永不复用；无服务器端目标探测。网址校验仅限制协议与明显非公开主机形式，不是恶意内容或 DNS 安全审查。
- 访问量指 GET 跳转次数，不代表真实独立访客。列表上限 200。日志与隐私依 Cloudflare 配置另行审计。
- 当前管理员创建模式，不开放匿名注册。开放创建前须接入账号归属、Turnstile、配额、举报与审核、目标信誉检查；独立域名需确认 DNS、TLS、路由与安全边界。
- 回归：node --experimental-sqlite scripts/test-ruoshui-short-links.mjs；完整构建 node scripts/build-rh.mjs。真实预览绑定、浏览器验证及生产发布单独验收；不能将源码存在视为上线。

## V0.2 批量与还原
- 管理员 POST resolve 仅查询本站数据库，不跳转、不请求目标、不消耗访问次数；可检查停用、到期及访问上限状态。
- 浏览器批量每次 1–20 条、文本上限 16000 字符，逐条调用既有受限 API，非原子事务；部分成功时导出逐条结果，重试前先核对已生成条目。
- CSV 仅导出当前批次或最近 200 条已加载记录，UTF-8 BOM、双引号转义及公式注入防护；包含原始网址，需谨慎分享。
- 已同步全站巡检清单；上一轮全站 CI 因清单不一致以及科研生成页和工具计数断言失败而未通过。新的回归须以实际 CI 结果为准。

## V0.3 密码保护和全库统计
- 密码保护使用随机 128 位盐与 PBKDF2-SHA256 100000 次迭代；数据库仅保存盐和摘要。密码至少 8 字符，建议使用随机长密码。管理 API 不返回密码字段或摘要。
- 必须为生产、预览分别绑定独立 SHORT_LINK_PASSWORD_LIMITER；建议每 IP 每分钟 5 次验证。缺少绑定时拒绝创建受保护链接，已有受保护链接验证失败关闭。真实 Cloudflare CPU/限流额度须实测；限制并非分布式攻击的完整防护。
- GET/HEAD 不泄露受保护目标；密码只通过 HTTPS POST 提交，禁止跨站验证；验证通过后 303 跳转，原子检查到期、停用和访问上限。
- 统计 API 给出全库链接数、有效数、受保护数、累计成功跳转数与前十名。历史搜索与筛选仅限最近 200 条，CSV 仍导出全部已加载记录。批量生成默认不设置密码。
- 本轮修复 SQLite 无参数查询适配问题，新增密码、失败限流、跨站防护、访问计数断言；未确认新 CI、数据库绑定或实际浏览器验收。访问趋势图、二维码、CSV 导入与账号归属仍未实现。

## V0.4 CSV 导入与日统计
- 新增 0003_daily_visits.sql：仅在独立短链数据库中按序应用一次，UTC 日聚合触发器与成功跳转计数在同一更新语句中提交。既有累计访问保留，不回填历史日期；最近 30 日没有统计行时返回 null，界面显示暂无记录。
- CSV 本地读取，UTF-8、64 KiB 上限、最多 20 条、32 列，支持引号与逗号；多列须含 URL/target/原始网址/原始链接/长链接之一。导入只填充文本列表，不自动请求服务器。批次内使用 URL 规范化去重，不声称跨批次或全库去重。
- 已失效短链的 POST 返回 404；仍有效无密码短链的 POST 返回 405，回归覆盖两种行为。
- 新增原子日聚合、跨日访问、CSV 格式和去重测试。部署前需确认数据库迁移及真实 Cloudflare D1 触发器、浏览器验证与限流。二维码生成、账号隔离、举报及信誉检测仍待开发。

## V0.5 本地二维码
- 本地复用 Kazuhiko Arase 的 MIT qrcode-generator（上游 JS package 2.0.4；源码 Git blob `444522524987df3a4e37c2a5150dc5c8a052bd44`，许可证 blob `150770c0fc2994865ccdbef6662735cc083e780d`），原样保留许可。上游 https://github.com/kazuhikoarase/qrcode-generator 。不依赖第三方 CDN 或二维码服务。
- 仅编码当前 HTTPS 站点短链或其后缀，不请求目标、不检查是否存在，不编码访问密码。支持 M/Q/H、黑色/深绿/深蓝、4/8/12/16 像素倍率，固定四模块白色静区，不支持可能破坏识别的任意颜色、遮盖或 Logo。
- PNG 使用 Canvas 整像素绘制，SVG 使用固定矩阵路径，均可本地下载。专项回归覆盖定位图案、静区、地址校验与模拟 Canvas；真实浏览器、独立二维码解码与手机扫码须另验。
- V0.4 GitHub Actions 短链专项、site、security-core、syntax、desktop、research 已通过；全站 publication-core 仍失败。V0.5 必须等待对应提交的 CI 结果，未发布生产。

## 后续账户隔离门禁
现有账户服务使用 __Host-ruoshui-session 的 HttpOnly/Secure/SameSite=Strict 会话及 ACCOUNT_DB 的 authenticateAccount 验证。下一阶段应建立明确的短链 owner 字段、默认关闭成员创建、同源授权和独立成员限额；禁止从客户端提交 owner 或角色，旧管理员短链保持隔离，列表、还原、停用、统计、导出均须按所有者授权。跨账户访问、退出、过期会话、并发配额、旧数据迁移及真实 D1 均须回归验证后方可开放。此处仅为后续实施边界，尚未接通成员账户。

## V0.6 统一账户及多租户隔离
- 依赖既有 Google 登录建立的站点会话，不新增登录服务。成员模式仅在 RUOSHUI_SHORT_LINK_MEMBERS=1、RUOSHUI_ACCOUNT_SESSION_API=1、RUOSHUI_API_GATE=1、ACCOUNT_DB 及既有安全网关绑定可用时启用；上线前保持成员开关关闭。
- 0004_owners.sql 按顺序应用到独立 SHORT_LINK_DB 一次，不在 ACCOUNT_DB 执行。旧记录 owner_id=NULL；专用管理员令牌只管理该空间，不自动获得成员数据。成员所有者由已验证 HttpOnly 会话唯一确定，客户端不能指定 owner、owner_id、ownerId 或 role。全局短链后缀仍唯一；公开跳转不需要登录，密码保护不变。
- 列表、还原、停用、统计、热门排行及日趋势均按所有者隔离。新成员日统计写入独立按 owner/day 聚合表，旧管理员趋势不混入成员访问。CSV 仅导出当前已加载空间数据；切换模式清除页面历史和结果。
- 每成员 UTC 日最多创建 20 条，累计最多 1000 条，停用不释放额度；INSERT SELECT 单语句实施两个限制。多实例实际 D1 并发仍需预览验证。全局后缀冲突返回 409，超过额度返回 429。成员模式关闭后已存在的成员短链仍按其公开生命周期跳转；总服务开关可关闭全部跳转。
- 新增真实 SQLite 双账户、伪造归属、跨账户访问、会话撤销/过期、日统计与并发配额回归。V0.5 短链专项及 site 巡检通过，publication-core 仍失败；V0.6 尚待新 CI、浏览器、实际 D1 预览及生产验收。开放成员前必须完成举报、审核、信誉防护与管理策略；尚不提供跨账户管理员审核功能。

## V0.7 举报与安全审核
- 在 SHORT_LINK_DB 顺序应用 0005_moderation.sql。封禁规则独立于用户停用状态，解封不恢复失效短链；域名规则匹配完整域名及子域名，不能使用通配符。创建与访问均校验规则，并在写入语句再次检查，HEAD 只做读取校验。
- RUOSHUI_SHORT_LINK_MODERATION=1 启用举报及审核 API；独立 SHORT_LINK_MODERATOR_TOKEN 至少 32 字符，不得与 SHORT_LINK_ADMIN_TOKEN 相同；SHORT_LINK_REPORT_LIMITER 独立配置，现有 API 安全网关继续启用。审核员可读取待审举报的目标网址，不返回账户身份，不可访问普通用户工作台。域名与短链封禁、解除和举报标记均记录数据库审计事件。
- 举报采用 slug/UTC日/类别聚合，每组最多1000次，不保存举报者 IP 或自由文本；限流使用 Cloudflare 来源 IP，不代表实名或去重人数。未知后缀与已存在后缀均返回受理，不自动封禁。审核面板目标 URL 仅显示文本，不自动请求目标。
- 当前为人工域名规则与举报审核，不是第三方实时信誉查询；尚未接入 Turnstile、按账户封禁、自定义配额及独立操作员身份审计。成员开放开关维持关闭，直到实际绑定、专项回归、生产治理和浏览器验收完成。V0.6 短链专项与 site 巡检通过，既有 publication-core 失败仍阻止整站发布。V0.7 待 CI。

## V0.8 账户级安全策略与动态额度
- 先修复 V0.7 CI 日志确认的测试脚本 `report` 变量重复声明；V0.7 新增治理专项尚未取得完整通过结果。
- `0006_owner_policy.sql` 按顺序应用到 SHORT_LINK_DB（不是 ACCOUNT_DB）。默认每日 20 条、累计 1000 条；独立审核员可根据已有成员短链调整每日 1–200 条、累计 1–10000 条，且每日不能超过累计额度。旧管理员空间不受该策略影响。
- 审核员仅通过已存在成员短链定位策略；不接受客户端指定所有者 ID，不向普通用户公开其他人的策略。策略修改有审计记录；审计主体为站内不可变账户标识，不包含会话凭据。
- 封禁账户同时拒绝新建短链与其已有短链跳转；该用户仍可登录、读取个人历史、还原及停用自己的短链。解封不会解除独立链接封禁、域名封禁、停用、过期及次数耗尽。额度和封禁检查在 INSERT 单语句内再次执行；跳转计数语句同样复查账户封禁。
- 账户统计接口返回个人当前实际额度及用量，前端展示对应值；审核页先读取策略后方可保存。新增并发动态额度、封禁、恢复、个人数据隔离及策略审计测试。
- Turnstile、外部信誉查询及真实 D1/浏览器验证未完成，不将人工域名规则称为实时信誉检测。当前成员模式仍默认关闭；生产上线受全站 CI 门禁及环境绑定阻塞。

## V0.9 Turnstile 人机验证
- `RUOSHUI_SHORT_LINK_TURNSTILE=1` 时，成员创建与公开举报必须提交对应用途的一次性验证令牌；默认关闭。需分别配置生产和预览的 `SHORT_LINK_TURNSTILE_SITE_KEY`（公开站点密钥）及 `SHORT_LINK_TURNSTILE_SECRET`（Worker Secret）。配置异常返回 503，不自动跳过验证。旧管理员创建、账户读取、审核与公开跳转仍沿用原安全边界。
- 服务端仅向 Cloudflare 固定 Siteverify HTTPS 地址发送密钥及验证令牌，检查 success、准确 hostname、short_create/short_report action，禁止 HTTP 重定向并设置 5 秒超时。不发送目标 URL、账户标识或密码。供应商令牌重复/过期拒绝由 Siteverify 执行，尚无额外全局重放数据库。
- 独立 /short-link-challenge.html 页面使用局部 CSP 允许 challenges.cloudflare.com 脚本与框架；不放宽整个工具箱。验证窗口使用 noopener/noreferrer 和随机 128 位同源 BroadcastChannel，避免 opener DOM 访问；令牌仅驻留内存、客户端最多保留 4 分钟、提交一次后清除。无浏览器通信能力、弹窗被阻止或验证失败时不得创建受保护请求。
- 启用验证时普通用户批量生成暂需逐条验证；管理员批量不变。浏览器真实弹窗、移动端兼容性及生产验证密钥尚待验收。专项测试通过模拟 Siteverify 覆盖配置、用途、域名、失败与创建/举报接入，不声称真实 Cloudflare 请求已通过。
- V0.8 站点专项、短链账户策略和举报审核回归已通过。PR 已恢复 mergeable=true，但 publication-core 三项失败仍阻塞全站发布。V0.9 CI、真实 D1、浏览器、第三方实时恶意网址信誉检测均待完成；成员功能和人机验证开关未在生产开启。
- Cloudflare 官方参考：https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ 与 https://developers.cloudflare.com/turnstile/reference/content-security-policy/ 。

## V1.0 RC1 发布质检与验证防重放
- V0.9 的 GitHub Actions 短链专项已通过（模拟 Siteverify），站点巡检通过；publication-core 仍报告三项错误。核对 main 与功能分支对应文件 Git blob 一致，错误涉及已有科研生成器及静态资源测试，不是新增短链源码直接造成。
- 同步科研计算生成器与现有品牌标题/导航；将科研中心开放数学首页链接修正为 /open-math.html，遵从 routePath。静态资源合成测试的精确文件数由 90 改为 93（已有 DB-IP IPv4、IPv6 和许可证三个必需资源），补充每个资源缺失及内容篡改失败测试，保留其他完整性及目录检查。尚待新 CI 验证三项修复。
- 0007_challenge_replay.sql 顺序应用于 SHORT_LINK_DB。成功 Siteverify 后在 D1 以令牌 SHA-256 摘要为主键原子占用，重复令牌返回 403，数据库异常返回 503；摘要保留十分钟，成功验证时最多清理 100 条过期记录。不记录原始令牌。该保护补充而不替代供应商验证；新增真实 SQLite 并发防重放回归，真实 D1 多实例仍待测试。
- 尚未选定或接入第三方实时信誉供应商。任何外部网址查询应先核实服务条款、成本、网址隐私（完整 URL 可能含个人信息或授权参数）及拒绝服务时的失败策略；不得自动把私有链接提交给未经配置的第三方。人工封禁与举报继续有效。
- RC1 只是候选版本，不是上线证明。保持普通用户与 Turnstile 生产开关关闭，待完整 CI、真实浏览器/扫码、独立 D1 迁移和 Cloudflare 预览配置验收。

## V1.0 RC2 信誉查询与入口检索
- RC1 巡检 run 48802444451 的 publication-core、publication-engine、desktop、security-core、syntax、research 已通过；此前三项科研出版阻塞已修复。site 中防重放测试使用不一致模拟时间（未来创建后倒退举报时间，导致过期摘要清理），已统一到同一模拟时钟，保留 403 重放断言；尚待 RC2 CI。
- 0008_reputation_budget.sql 依序应用至 SHORT_LINK_DB。可选 Google Cloud Web Risk Lookup API：RUOSHUI_SHORT_LINK_REPUTATION=1、SHORT_LINK_WEB_RISK_KEY（Worker Secret）、SHORT_LINK_REPUTATION_DAILY_LIMIT（1–1000，默认500）。默认关闭，启用后成员与管理员每次创建均需显式 reputationConsent=true；全局 UTC 日原子预算计入失败查询，不自动重试，不在跳转时调用。
- 查询固定 HTTPS webrisk.googleapis.com/v1/uris:search，检查 MALWARE、SOCIAL_ENGINEERING、UNWANTED_SOFTWARE；完整路径与查询参数会发送给 Google，片段不发送。界面明示隐私边界；每次单条或每批次同意清除。勿提交私人授权网址、密钥或隐私信息。密钥只留服务端，不记录请求 URL；供应商错误、未预期响应、配置失效返回 503，威胁匹配 403，无同意 400，预算耗尽 429。未命中不等于安全，也不保证未来状态；人工封禁继续生效。
- 参考 https://docs.cloud.google.com/web-risk/docs/lookup-api 与 https://cloud.google.com/web-risk/pricing 。官方计费目前 Lookup 每月每账户前100000次免费，之后计费；跨项目共享额度及费率变化需站长独立核实。本站默认每天500次，最大1000次，不代替供应商账户配额控制。隐私保留能力更强的 Update API 尚未实现。
- 首页和科研中心统一搜索索引增加短链与举报入口，科研中心生成器及静态页面同步。新增模拟供应商响应、同意拒绝、片段隔离、全局预算并发回归。真实浏览器、D1、第三方密钥及 Cloudflare 部署均未验收，维持生产功能开关关闭。

## V1.0 RC3 浏览器发布门禁与配置预检
- RC2 提交 545dee6aa098661410684eab48e2da98f13bdb05：全站独立巡检 run 48803282733 七组全部成功；短链防重放、Web Risk 模拟、全部 SQLite 专项通过。main-site acceptance run 48803283036 的 preflight 和 full-site 成功，但既有 browser 被取消，不能计为浏览器通过。
- 新增 scripts/browser-ruoshui-short-links.mjs：真实 Chromium、回环 HTTPS、内存 SQLite（按序应用八个迁移）及实际 API 网关/短链处理器，使用虚构管理员、审核员和两位成员账号，不接触生产或第三方目标。覆盖登录边界、生成/还原、点击计数、二维码 PNG/SVG 下载文件头、CSV 批次、密码保护、账号隔离、举报与封禁、320/390px 布局及统一搜索。尚未获得新工作流成功日志；二维码独立解码、手机真机、Turnstile 与 Web Risk 真实供应商仍另验。
- GitHub Actions 独立短链 Chromium 工作流同时被 rhmath-main-latex-acceptance.yml 复用，现有 main 生产门禁仍必须等待全套验收；新增部署契约断言禁止跳过短链浏览器任务。测试 runner 使用固定 Playwright 版本与临时测试证书，不读取生产凭据。
- 短链页和审核页统一绿色品牌色、暗色模式、44px 按钮及窄屏布局；统一搜索索引增加工具卡片说明关键词。

### 生产/预览配置门禁（未执行远程操作）
1. 保持所有生产短链开关关闭。核对现有 rhmath Pages 项目及 main、rhmath.pages.dev 身份，不创建或替换项目。预览与生产分别建立独立 SHORT_LINK_DB，严禁复用 ACCOUNT_DB/DB 或跨环境共享。使用单独的站点令牌权限核对环境。
2. 只读预检函数 verifyShortLinkCloudConfig（scripts/ruoshui-cloud-preflight.mjs）接受 account、token、productionDatabase、previewDatabase，通过固定 Cloudflare GET API 核验项目、两个数据库 UUID、绑定隔离、环境开关、Secret 类型。输出仅布尔值与检查范围，不显示密钥/UUID；拒绝成员开启但缺少审核、人机验证、信誉查询或账号条件的配置。此检查不能证明 Secret 有效、数据库表或运行权限、限流实际绑定。
3. 预览环境先备份、核验目标 UUID 与迁移历史，在独立短链 D1 中严格按 0001 至 0008 文件顺序应用，每文件仅一次。核验 8 项 schema、触发器、访问计数、配额、审核、防重放；勿将这些 SQL 应用到现有开放数学数据库。预览先完成管理员模式，后验证成员功能。生产迁移需另行核对、备份及操作授权；不自动重跑 ALTER TABLE。
4. 绑定独立密码与举报限流及现有 read/write/sensitive 网关；配置不同高熵 ADMIN/MODERATOR Secret、Turnstile 域名与 Siteverify Secret、Web Risk API Key/额度。验证隐私同意、实际拒绝及异常失败关闭；确认 Worker CPU 与 D1 额度。预览通过后才启用生产对应开关。遇到异常，关闭成员或总功能开关并保留数据，禁止直接删除数据库。
5. 目前远程 Cloudflare 凭据及独立数据库实际绑定没有经过可访问的授权工具核验。本轮只提交源码、模拟预检和工作流，不声称部署、迁移、真机或正式发布已经完成。

## V1.0 RC4 独立二维码解码与存量迁移质检
- RC3 提交 8acf7cccd8b5bc68b6cf15fc771322de7df15e87 的独立真实 Chromium 工作流 run 48805786434 已成功（实际日志确认账户隔离、生成还原、访问计数、PNG/SVG、CSV、密码、举报封禁、320/390px 布局、统一检索）；全站巡检 run 48805786436 七组全部成功。整站验收 run 48805786408 的短链浏览器复用任务成功，其他整站 browser、full-site 最终取消，不能计作通过。
- RC4 浏览器工作流新增 ZBar 独立二维码解码及 librsvg 栅格化：对真实 UI 下载的 3 种纠错等级 × 3 种颜色 × 4 种倍率共 36 组合逐项解码 PNG 及 SVG 栅格图，要求 72 份图像解码内容逐字节匹配预期本站短链。默认导出另行验证。新增测试尚待对应 RC4 CI；不等于真机扫码验收。
- 八项迁移除了空库安装，新增带历史数据的逐级升级 SQLite 回归，确认历史目标、访问次数、密码摘要、停用状态、旧管理员与成员所有者及 UTC 日统计保留，升级后触发器仍按空间统计，检查数据库完整性与外键。不在生产环境执行测试数据写入；真实 D1 仍待独立预览验收。
- 新增只读命令 `node scripts/preflight-ruoshui-short-links-cloud.mjs`，通过环境变量 CLOUDFLARE_ACCOUNT_ID、CLOUDFLARE_API_TOKEN、SHORT_LINK_PRODUCTION_DATABASE_ID、SHORT_LINK_PREVIEW_DATABASE_ID 接收授权配置；无命令行凭据参数、仅输出检查布尔值，不创建资源、不修改绑定、不执行 SQL。令牌使用具备既有项目与 D1 元数据读取权限的最小权限凭据。两个 UUID 必须对应已经创建并绑定的独立数据库；缺少真实环境授权不得伪造结果。
- 当前未取得 Cloudflare 远程预检、八项实际 D1 迁移、真实供应商验证或预览发布证据。未合并主分支；生产开关继续关闭。正式发布需最新提交全部验收通过并确认实际环境。

## V1.0 RC5 二维码下载缺陷修复
- RC4 3015ef71c310036cbf02321e636e51cfbdb439cb 全站巡检 run 48806998056 七组通过；新增八项存量迁移回归成功。独立二维码浏览器 run 48806998089 及整站复用任务发生 download 事件超时（脚本已进入参数组合循环，默认 PNG/SVG 解码未报错），未完成 72 份验收，不得记为通过。日志未能证明具体根因。
- PNG 在生成阶段预编码 Blob，完成后启用下载按钮；点击时同步触发下载，避免异步编码影响用户激活。参数更改或账户切换后清除旧 Blob，过时编码回调不得重新启用按钮。36 组用例各用独立真实 Chromium 上下文（320/390px 布局仍另测），按组合记录日志并保持 PNG、SVG 两份实际下载、ZBar 精确解码和错误断言；没有删除任何组合或降低验收标准。
- 生产现有部署工作流使用 GitHub Secrets 中的 Cloudflare 凭据名称，且只允许 main 完整验收通过后部署；仅凭工作流不能确认 Secret 已配置、有效或具有目标数据库权限。当前连接器无工作流手动触发/Secret 读取能力，也未取得 Cloudflare 远程 API 授权结果。只读预检命令已备妥，未执行远程迁移或发布。
- RC5 最新工作流尚待结果；冻结非必要功能变动，后续优先核对同一提交完整验收，避免连续推送中断整站任务。
