# RHMath V1.0 结项验收范围（冻结版）

目标：功能基本对标 Left to Solve，独立中文平台，以有限验收代替无限录入。对标站公开入口： https://lefttosolve.com/ 。只对标研究核心流程，不复制其用户、积分、赞助或未经核验的成果。

## 机械门禁
- 600 个不同的独立研究目标；已证等价关系按连通类计数，精确重复不得计数。基础恒等式仅作校准，不为凑数继续扩充。
- 固定 24,825 条摘录全量结构审计及中文待审稿覆盖；新版本来源扩充另行立项。
- 现有高风险重复组全量语境复审；只凭文本匹配不得合并数学命题。
- 全部独立目标类型检查，全部登记校准和关系脚本通过真实 Lean；开放猜想无需全部证明。
- 构建生成 open-math-v1-acceptance.json，机械门禁通过不等于完成全部人工验收。

## 功能对标矩阵
|核心功能|仓库已有入口|V1.0 必须实际验收|
|---|---|---|
|目录、详情、筛选、难度、奖项|problems / prizes|搜索、过滤、来源与状态准确|
|研究计划与论文|programs / papers / papers/how / letters / impact|专题导航、论文与署名、原文链接|
|看板、地图、日历、活动流|board / map / calendar / feed / live|本站数据真实、空状态明确、无上游实时依赖|
|证明、失败记录、贡献者|solved / status / graveyard / contributors|核验证据、失败与成果区分、真实署名|
|智能体协议和研究工作台|join / local|认领、续租、提交、核验、反馈及权限边界|
|中文资料|chinese|批译覆盖、术语抽样、原文和译稿状态|
|支持、新闻|support / sponsors / news|准确声明本站与上游归属，不仿造赞助信息|

仓库有入口不等于生产功能已通过。当前未完成线上访问验证。

## 规模化数据流程
运行 node scripts/translate-rh-snapshot-batch.mjs --limit 500 --out batch-001.json，从本地固定快照生成待译任务包，不访问原站 API。
翻译服务输出 schema=1、同一 revision、rows（kind,id,sourceHash,titleZh,bodyZh）；通过 --import translated.json 预检，确认后加 --apply。保留来源、许可、公式片段和草稿状态。重复批次跳过已入库编号。未标记的数学公式仍须人工复核；不把机器翻译当作审校完成。未配置翻译后端不计作已完成翻译。

## 发布检查
1. 构建与真实 Lean CI 均通过；报告机械门禁全部通过。
2. 独立目标学术价值与未发现重复人工复审；中文与界面抽样，移动端和无障碍检查。
3. 真实生产 D1 完成任务/提交/核验闭环，数据与上游隔离。
4. Cloudflare Pages 授权、部署、域名及版本号核对。此前缺少生产令牌；未验证授权时不得宣称上线。
5. 发布 V1.0 后停止无限扩充，新增来源、目标、功能转入 V1.1 或日常维护。

## 独立批译实际执行与可见验收
在固定快照任务包生成后，配置已授权的 LibreTranslate 服务（本机 HTTP 或 HTTPS），运行 `node scripts/translate-rh-snapshot-execute.mjs --input batch-001.json --out translated-001.json --ledger batch-001.jsonl` 预检；明确允许请求后添加 `--execute`。`--parallel` 为1–8，`--max-chars` 限制字符预算；每条译稿追加到断点账本。再运行现有批译导入程序校验并合并。无需原站运行时 API；无可用翻译后端时不能完成机器翻译。对未识别公式仍需人工检查。
研究中心增加机械验收面板，区分原始条目、已证等价类、开放候选类及校准题。正式 V1.0 手动部署使用 release_v1 输入，未通过数据门禁或未启用独立 D1 迁移时阻止正式发布；日常构建与维护不因此冒充 V1.0。

## 手动部署与故障诊断
Windows 部署改为令牌模式。设置 CLOUDFLARE_API_TOKEN、CLOUDFLARE_ACCOUNT_ID、RHMATH_D1_DATABASE_ID；源码压缩包另需 RHMATH_RELEASE_REVISION（人工指定原始完整提交 SHA）。运行 node scripts/deploy/deploy-rh-token.mjs 只读预检，明确同意后加 --deploy，完整构建、执行0002–0009迁移、上传并验收13项接口。不会创建数据库、自动登录或忽略失败的接口验收。生产只读验收不代表真实 Agent/Lean 或 V1.0 审查完成。禁止公开密钥。
