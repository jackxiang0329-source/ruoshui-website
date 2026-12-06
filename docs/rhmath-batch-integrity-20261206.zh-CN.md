# 跨学科科研批处理完整性与资源验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 9499f6c2baad0cfedd73a568e2ae9cf5195217b8。不扩充 Office 功能。

- 原版实测复现：单步项目返回 completedSteps=true 且缺少 failedStep，批处理仍返回 True，汇总 completedProjects=1。修复要求明确 failedStep 和真正的整数完成计数，并在断点复用前检查结果模式、计数及验证报告；汇总计数不接受布尔或浮点。
- 参数扫描按 UTF-8 序列化条目及逗号累计体积，超过原有 4 MB 总预算立即停止，不再先构造全部项目。16组合超限测试只调用9次项目验证，未降低预算或精度。

## 实际执行

Linux，Python 3.13.5，NumPy 2.3.5，SciPy 1.17.0。以 GitHub 接口获取的源码重建独立测试目录，通过 git hash-object 核对基线批处理、调度、输入校验模块及既有测试。运行：

- OPENBLAS_NUM_THREADS=1 python test-rhmath-batch-integrity.py -v：5项通过，0失败，0跳过，0.070秒。
- OPENBLAS_NUM_THREADS=1 python test-rhmath-batch.py -v：5项通过，0失败，0跳过，0.009秒。

使用 SciPy solve_ivp 真实求解三组指数衰减 ODE，和解析解比较 rtol=1e-9；双线程批处理与断点恢复，已完成两条复用、仅一条重新计算。测试通过独立回调调用科学库，并非全部已登记专业引擎或完整浏览器。时间仅为独立测试运行时间，不是整站性能。新测试已加入 PY_SUITES。

本机实测文件 Git blob：
- rhmath-batch.py 420b01208d16b7981ebf7e2e5b6bbdc970df5eb3
- test-rhmath-batch-integrity.py cb85ad5ee9f5fd8ef144071f2629b2adba666566
- 既有 test-rhmath-batch.py c458786a86cb73d96a6eb9add1151fabe6e9b100

## 剩余阻塞

git ls-remote 实际失败：Could not resolve host: github.com。基线四套 CI 失败，未完成全仓测试、全学科实算、GPU/HPC、移动端或部署验收；不强行合并，不宣称全面完成。
