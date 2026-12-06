# 科研引擎进程取消与分子动力学性能验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线：9ac124c0b32b08e43690153dc88016852c342d3d。仅修改科研引擎及其回归，不扩充 Office。

## 真实执行证据

- Linux / Python 3.13.5。旧版本原始 Git blob c7dfa1fde4214730ef0357f2ad972738fc1590a4 在独立本机复现：子进程启动衍生进程并退出，2 秒期限实际等待 5.233 秒才抛出超时。修复为 POSIX 任务独立进程组，在异常、超时或取消时清理同组进程，避免继承输出管道导致等待线程无法退出。
- 实际运行 python test-rhmath-project-control.py -v，4 组通过、0 失败、0 跳过，7.996 秒。覆盖真实进程、衍生进程超时和取消、UTF-8/输出预算、会话管理。Windows 及主动脱离进程组的衍生进程未验证。
- NumPy 2.3.5，OPENBLAS_NUM_THREADS=1。Lennard-Jones 双精度且不少于128对时采用按坐标 bincount 归约，小规模沿用原路径，不修改积分器或资源限制。实际 python test-rhmath-fast-kernels.py -v 4 组通过、0 失败、0 跳过，1.012 秒。含参考力、1000步小规模轨迹、二维/三维32粒子200步轨迹、动量守恒及Kaplan–Meier生存分析参考值；容差按测试源码。
- 内核微基准：固定随机种子17，三维粒子、50次预热、每轮3000调用、7轮交替顺序取中位，每次调用微秒（旧→新）：8粒子25.167→25.142；16粒子35.247→35.367；24粒子53.877→39.760（1.355倍）；32粒子82.303→50.577（1.627倍）。仅本机内核，不含解释器启动、HTTP、序列化、完整项目或浏览器，不推断整站速度。

## 远端一致性

按现有文件 blob SHA 更新，不强制覆盖。远端回读的4个文件 Git blob 与实际测试文件一致：
- scripts/rhmath-project-control.py: bda70f0d862a6dfbced37241d83a57047997f1dd
- scripts/test-rhmath-project-control.py: ca33c3244ee439a61df07e7a5d98060642ca9f86
- scripts/rhmath_fast_kernels.py: a3833efae9d2fbbd5c72c2cb8d24163b6a7cc29e
- scripts/test-rhmath-fast-kernels.py: 53c837a2ed826d62519253b0dd9c3ccf34b58116

## 验收边界

本机 git ls-remote 无法解析 github.com，未能克隆整仓库。上述为真实独立回归，不是全量科研验收。基线四套CI仍失败；尚无完整全学科专业引擎、真实GPU/Slurm、全站移动端或生产部署通过证据。不得据此宣称全面完成，不强行合并。
