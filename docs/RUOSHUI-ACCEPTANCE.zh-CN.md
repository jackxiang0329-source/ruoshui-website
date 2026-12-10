# 弱水百宝箱全站整合与验收

基线：708f106f40f68d5450ae402d9471cb4f536b0ff6。仅整合网站；模型、sqrs、数据库与生产密钥不改动。

## 统一执行

安装现有锁定依赖：pnpm install --frozen-lockfile。Node.js 22、Python 3.11。
- node scripts/run-ruoshui-checks.mjs --list：列出固定清单。
- node scripts/test-ruoshui-checks-manifest.mjs：确认清单覆盖既有构建回归。
- node scripts/run-ruoshui-checks.mjs all：137 个命令逐项运行；独立进程、超时限制、失败后继续、非零总退出码。
- 可按 syntax、site、research、publication-core、publication-engine、desktop 六组执行。
- test-results/ruoshui-*.json 记录提交、分组、实际退出码、耗时和状态；CI 同步上传报告。测试子进程只继承基础环境变量，不传生产密钥。原构建及发布失败阻断门禁不变。

## 范围

| 分组 | 命令数 | 范围 |
| --- | ---: | --- |
| syntax | 25 | Worker、开放数学和导入脚本语法 |
| site | 42 | 品牌、安全、网络、排版、媒体、字幕、组卷 |
| research | 13 | 研究数据、SQLite、核验及翻译自检 |
| publication-core | 25 | 项目、科研、工具箱、Office、出版、工程与文献 |
| publication-engine | 25 | LaTeX 工程、引擎、资源、缓存、诊断与 PDF 导航 |
| desktop | 7 | PDF 采集自检、Cobalt 密钥、来源导入、部署身份及巡检器 |

该清单是独立回归入口，不是137个已通过测试，也不是全部工具的逐项真实浏览器验收。完整构建、中文实际编译、原生 Office 渲染、浏览器端到端、真实 Lean、Windows EXE、真实云端 R2/D1、外部服务及生产验收仍通过原专项工作流完成。缺依赖或超时应记录失败，不以模拟响应替代真实生产结果。

## 本轮已执行证据

在 Node.js 22.16.0 运行10套当前主线测试（相关源码与远端 Git Blob 核对一致）：mdnice formula core、MathJax stage、media local、media budget、network core、network gateway、media assets、R2 plan、asset stream、Cobalt keys，全部退出0。公式测试为模拟 DOM/MathJax/Canvas；网络为模拟响应；SQLite 和文件系统实际执行；R2 为合成资源及模拟绑定。独立巡检器自测实际执行子进程，并模拟失败、超时、缺失和继续运行。

## 分支收敛边界

当前97个分支、20个开放 PR（本轮核对时）。已有网络、PDF、媒体、排版、发布与品牌稳定模块进入 main。剩余 #67/#60/#54/#63 是重叠综合候选，#56/#64 排版候选、#55 媒体网关、#79 网络、#52 PDF 存量候选需与 main 逐文件核对；#36—#42 为历史统一候选链，#24/#27 为编译验证候选，#1 为开放数学研究分支。#53 模型托管不纳入此次网站整合。禁止把过时全量分支直接覆盖新主线；保留未合并历史及原安全门禁。安全分支清理工作流尚排队，未确认删除。新域名 rsbox.pages.dev 仍待可用性及授权确认，旧域名保留。

安全核心新增独立无 npm 安装的 CI job，覆盖已有二十四条命令（不重复计算为全站新增命令）。旧巡检失败日志四次读取均返回 BlobNotFound，报告为空；尚无根因证据，不能把独立 job 当作修复全站 CI。

用户中心：Node 界面回归纳入统一巡检；另提供独立 Chromium 脚本 scripts/test-ruoshui-account-center-browser.py，需要 Python Playwright 与 Chromium（可设 CHROMIUM_PATH）。本地浏览器启动后导航被环境策略 ERR_BLOCKED_BY_ADMINISTRATOR 拦截，未通过真实浏览器验收，不能将模拟 DOM 测试当作浏览器结果。

PostgreSQL 专项：新增独立 PostgreSQL 16 service container 验收工作流 ruoshui-postgres-check.yml（合成数据、独立 fixture 库，事务回滚）。它不计入137条 Node 巡检命令。真实引擎结果以实际工作流为准；不可将模拟连接健康探针当成真实引擎验收。

本轮复查上一轮 PostgreSQL fixture 任务及 security-core，任务状态均为 failure、步骤为空，日志 API 返回 BlobNotFound；未能确认 CI 根因，不删除或降低原有发布门禁。新增离线存储拓扑测试已实际运行29项断言。
