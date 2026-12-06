# RHMath 正式组卷接入 v1

与私有仓库 ruoshui-math-exam PR #5（12a1d8a）配套。体验版 /exam/ 不变；正式入口 /exam-live/ 可由统一目录搜索。正式界面提供八类考试（以后端实际返回为准）、题型/学科/分值/题量、难度区间、考点与数学分析知识编号、答案与评分显示、试题/答案 TeX、排版预检、按开关控制的PDF。

部署：先在原组卷仓库通过 CI，按原 workflow 明确 BACKUP_AND_DEPLOY，配置原 D1、Worker 与 Browser Run。不可使用全零占位 UUID。再在 RHMath Cloudflare Pages 项目（生产与预览分别核对）设置 Service Binding：变量 EXAM_SERVICE，服务选原 ruoshui-math-exam Worker；不可将原 D1 挂到 RHMath，不能将密钥写入仓库。配置后部署，打开 /api/exam/config，必须返回 certified-practice-v1 且 ok=true（只能说明接口及认证表响应，不等于库存充足）。未配置返回503，不回退演示题。

固定路径代理，剥离 Cookie/Authorization，不允许管理员接口、任意目标 URL、跨站 POST、客户端试卷正文或超20KB请求。生产开启 PDF 前须在原 Worker 与 RHMath 路由配置限流/额度，设置 EXAM_PDF_ENABLED=1；默认禁用。使用实际审核过的公开题验收两种卷的真实 PDF、公式、分页和评分；TeX 在隔离无 shell escape 环境编译。MathJax CDN 失败时提示用户，不自动打印。全套真实浏览器及生产 D1 验收未完成。

运行 node scripts/test-rhmath-exam-service.mjs 验证模拟服务绑定和拒绝规则；完整主站构建包含此检查。没有生产数据库导入、迁移、管理员凭据复制或正式线上发布。

## 教学考试候选
正式卷可导出教学发布配置 JSON（仅卷式、认证摘要）；由原组卷 Worker 同源教师页面 /teaching-admin.html 使用既有管理员登录导入，考生在 /teaching.html 使用独立凭证。RHMath 网关不代理教师/考生授权接口。后台默认关闭（EXAM_SESSIONS_ENABLED=1 才启用），需迁移0017及真实验收。公开题库有答案，不能用于要求题目保密的高风险正式考试。

## 阅卷与统计候选补充
后台新增单场限时阅卷授权、独立同源阅卷端 /teaching-reviewer.html、已发布成绩统计和Excel兼容CSV、考生本人失分反馈、人工导入模型建议。网站仍不转发管理员/考生/阅卷授权；迁移0018必须经过原生产备份和部署流程。详见产品路线第13节。尚未完成真实D1及完整CI，不开放生产教学服务。

## 班级及双评候选
后台新增版本化班级库、考试名单快照、原生XLSX及独立双评/管理员仲裁。旧考试仍单评；开启双评需两份完整独立提案与一次性人工裁决。迁移0019/0020尚未生产执行，详见路线第14节。不得将未通过CI的候选功能描述为已上线。

## 成绩纠错、专项训练与同源公式候选
后台迁移0021及成绩复核流程保留旧成绩，专项练习只使用新认证题且不计正式成绩；同源MathML资源需固定依赖安装并在部署前验证。详见路线第15节。仍待完整CI、SQLite、D1和浏览器验收，不宣称生产可用。
