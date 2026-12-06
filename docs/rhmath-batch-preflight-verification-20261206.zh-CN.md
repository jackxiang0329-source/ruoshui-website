# 科研批处理断点恢复一次预检验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 d50efc1c44c1dca516ba83e36eb57395a6065a4a。不增加 Office 功能。HTTP 批处理原先在发送响应前预检，再由 run_batch 重复准备输入和验证断点。此次分离内部执行函数，HTTP 复用同一请求中已校验的 prepared/total/reused；CLI 公开入口仍独立执行完整预检。保持项目顺序、失败隔离、资源限制、取消及断点语义，不接受客户端传入预检结果。

## 实际测试

Linux，Python 3.13.5，NumPy 2.3.5。基线源码及依赖通过 Git blob 校验与远端一致。实际执行 OPENBLAS_NUM_THREADS=1 python test-rhmath-batch-preflight.py -v，4 组通过、0 失败、0 跳过，0.008 秒。使用 NumPy 最小二乘真实计算四组样本并对照已知系数；验证一次预检、仅执行未完成项目、非法断点在发送响应前拒绝、取消保留已完成前缀、CLI 并行失败隔离。测试使用独立回调驱动，不是真实 HTTP 网络、整站或已登记专业引擎全量实算。对相同四项目、两条历史记录，实际执行旧 HTTP 入口和修复入口，验证函数调用分别为 4 和 2 次；并非实测耗时减半。测试已加入 PY_SUITES。

本机测试后的 Git blob 与提交版本：
- rhmath-batch.py: 96eb12ed7b1cbc2f5cf118606ddf5fea9852e0ea
- rhmath-batch-http.py: fa8ee73f78f628d1e2dbaf3a37a56f7d2cad902a
- test-rhmath-batch-preflight.py: 54e52e5c45ad4f1789b8c04280408d9465a00ab0

## 未完成

本机 git ls-remote 失败（无法解析 github.com），未执行全仓测试。基线四套 CI 失败；没有完整浏览器、真实 GPU/HPC 或生产部署验收证据。不宣称整站性能达标，不强行合并。
