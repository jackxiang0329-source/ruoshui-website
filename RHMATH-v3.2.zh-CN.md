# 三千弱水 · 数学难题观测站 v3.2.0
2026-11-25。数学爱好者交流群 1098718508。47项研究资料，新增杨–米尔斯存在性与质量间隙两项状态、Navier–Stokes A/B/C/D 四命题证据卡；工作组认可的构造与完整难题分开，Claude辅助无外力反例主张仍缺公开数值证书，OpenAI公布的有外力C/D与无外力分开。
## 运行
解压，安装 Node.js 22 LTS。START-LOCAL.cmd 本地运行；DEPLOY-RHMATH.cmd 发布到既有 rhmath Pages 项目 main 生产分支。需要已登录Cloudflare，首次联网安装Wrangler。
## 自主数据
工程分析顶部新增直接GitHub公开PR、主分支提交、按作者与状态过滤、贡献计数、PR文件Diff（首30文件）及自主报告查看。默认固定快照30 PR、30提交、3源文件；在线直连GitHub失败保留快照，匿名API有速率限制，访问时2分钟刷新（页面打开且位于工程分析）。非竞赛私有遥测，不推断模型与Harness。
COLLECT-INDEPENDENT.cmd 在已有 Lean Git 仓库上独立计算当前版本；或 node scripts/collect-independent.mjs --repo=本地仓库路径 --ref=HEAD --baseline=基准SHA --history=20 --out=public/independent-report.json 。第一次全量扫描很大，默认1版本；建议自行决定磁盘与内存预算。Git blob SHA复用缓存仅在本次运行内。独立词法计数、声明长度、近似重复陈述、内部导入、最长链、理想并行采样、矩阵及高入度节点可在网页展示；尚未对完整上游仓库运行。词法近似非官方TOKEN_RE，不证明数学正确性。若报告超过Cloudflare单文件25MiB限制，减少历史数，不使用--files=true。
保留VerifyTask原站公开快照、导入工作台、RH Shrink历史与Mathlib。精确竞赛每次运行、官方评分、模型自报遥测、全量支配关系仍需真实源数据；不能从公开Git提交反推。未完成线上浏览器/Cloudflare实测。源提交 621d7acb1545f68b069257021a12b5a63a157563。
