# RHMath 正式组卷接入 v1

与私有仓库 ruoshui-math-exam PR #5（12a1d8a）配套。体验版 /exam/ 不变；正式入口 /exam-live/ 可由统一目录搜索。正式界面提供八类考试（以后端实际返回为准）、题型/学科/分值/题量、难度区间、考点与数学分析知识编号、答案与评分显示、试题/答案 TeX、排版预检、按开关控制的PDF。

部署：先在原组卷仓库通过 CI，按原 workflow 明确 BACKUP_AND_DEPLOY，配置原 D1、Worker 与 Browser Run。不可使用全零占位 UUID。再在 RHMath Cloudflare Pages 项目（生产与预览分别核对）设置 Service Binding：变量 EXAM_SERVICE，服务选原 ruoshui-math-exam Worker；不可将原 D1 挂到 RHMath，不能将密钥写入仓库。配置后部署，打开 /api/exam/config，必须返回 certified-practice-v1 且 ok=true（只能说明接口及认证表响应，不等于库存充足）。未配置返回503，不回退演示题。

固定路径代理，剥离 Cookie/Authorization，不允许管理员接口、任意目标 URL、跨站 POST、客户端试卷正文或超20KB请求。生产开启 PDF 前须在原 Worker 与 RHMath 路由配置限流/额度，设置 EXAM_PDF_ENABLED=1；默认禁用。使用实际审核过的公开题验收两种卷的真实 PDF、公式、分页和评分；TeX 在隔离无 shell escape 环境编译。MathJax CDN 失败时提示用户，不自动打印。全套真实浏览器及生产 D1 验收未完成。

运行 node scripts/test-rhmath-exam-service.mjs 验证模拟服务绑定和拒绝规则；完整主站构建包含此检查。没有生产数据库导入、迁移、管理员凭据复制或正式线上发布。
