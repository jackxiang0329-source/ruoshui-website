# RHMath 科研执行验证记录（2026-12-05）

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

验证对象：`701ae3c02756a06108bcbd3ea949a2c9d60c5976`（开发分支，不是生产发布版本）。

## 实际执行

网页计算采用该提交的真实 JavaScript 计算模块、实际页面默认数据和分发函数，运行新增目录审计逻辑。隔离装载器移除 ESM 导入/导出并提供 UTF-8 字节计数适配器；没有启动真实浏览器或 Node Worker。90/90 本地计算通过；132/132 专业任务清单与实际目录一致（不计为专业数值计算）。直接调度及预览格式化的毫秒级时钟记录：本地 P95 约3 ms、最大18 ms，清单 P95 约1 ms、最大1 ms。该计时不含浏览器、消息传递和冷启动，不作为生产性能保证。Worker 租约模块以模拟线程和可控定时器验证成功复用、空闲回收、错误与关闭。

本机 Python 3.13 环境确认21个专业引擎发行包的安装版本均与现有要求一致（PyTorch CPU 版）。实际执行下列六组已提交的专业内核参考与拒绝测试。表内耗时来自 unittest 报告，仅为单次测试观测，不是每个操作的延迟。

| 模块 | 独立专业方法 | 测试通过 | 跳过 | 测试耗时 |
|---|---:|---:|---:|---:|
| accelerated | 4 | 2 | 1 | 0.029 s |
| trajectory | 5 | 2 | 0 | 14.224 s |
| visual-models | 3 | 2 | 0 | 4.483 s |
| specialist | 7 | 2 | 0 | 3.501 s |
| multiphysics | 8 | 2 | 0 | 0.006 s |
| comprehensive | 12 | 3 | 0 | 0.647 s |
| 合计 | 39 | 13 | 1 | — |

全部六个内核源码和六个测试文件的 Git blob SHA-1 与验证对象的树一致。comprehensive 默认算例仅采用该模块12个条目的目录子集。没有 CUDA 设备，未执行 GPU 与 CPU 对照。

| 文件 | Git blob SHA-1 |
|---|---|
| scripts/rhmath-accelerated.py | 9b6ed6dab08928a6a8ae8a78ba13236027439e1e |
| scripts/test-rhmath-accelerated.py | 48e1e0a9bd242ae7732bed3f7cdec7c986abca08 |
| scripts/rhmath-trajectory.py | 596ea78bd5748b0e40ada99a20ae981795e1ace5 |
| scripts/test-rhmath-trajectory.py | 5cdf5bc50aa266c9acd69e18e2fc7507e93c5512 |
| scripts/rhmath-visual-models.py | 64afee346a84830cf69b8bbe74a39d9ca273f79c |
| scripts/test-rhmath-visual-models.py | 196a83e5827d76264f3f9ccc74815dd0dd4a4562 |
| scripts/rhmath-specialist.py | 93280026d2ad0bd8893d6bf6ec351984e8255ef3 |
| scripts/test-rhmath-specialist.py | 1e10f7cf8c1f5cc1fc506152e45e22ad896cda79 |
| scripts/rhmath-multiphysics.py | 56e28f0c27328b2198d46c9b5311b58ded9d0d32 |
| scripts/test-rhmath-multiphysics.py | 52459c129cab8c279c83ee1ecaaa6aeca01b121a |
| scripts/rhmath-comprehensive.py | f6ce80fd97215a172239a95f8891705c153af77d |
| scripts/test-rhmath-comprehensive.py | c356988618bbaaf7b5d67ffb9940f9b0bea13dba |

## 未验证范围与发布状态

- 本轮未完整执行剩余93个专业方法、132项统一子进程调度审计、17套完整工作流真实运行、真实 Node Worker 审计、浏览器 UI、真实模型 API、CUDA 和生产部署。
- 私有仓库可由授权 GitHub 接口读取文本，但本机不能解析 GitHub 域名，整仓不能直接克隆；不要为测试将私有源码上传第三方或公开仓库。
- 14秒级轨迹/音频测试及4秒级自动微分/网格测试提示冷启动成本仍需在目标设备实测；不将专项内核运行时间声称为完整系统延迟。
- 后续验收命令：`node scripts/rhmath-browser-audit.mjs`、`python scripts/rhmath-lab.py --audit-catalog --workers 2 --max-job-seconds 30`、`python scripts/rhmath-lab.py --audit-recipes`。这些命令已纳入CI，但只有实际运行并保留结果才视为通过。
- 此记录是有范围的实测说明，不是签名或完整生产验收证书，不表示全科研功能已完工。

当前 GitHub Actions 47498093401：completed / failure。任务状态：registry-static：failure，运行器 未分配，步骤 0；scientific-engines：failure，运行器 未分配，步骤 0。
