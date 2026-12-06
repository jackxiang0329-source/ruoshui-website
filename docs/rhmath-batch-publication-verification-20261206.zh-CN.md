# 科研批处理发布故障回归验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 4dbf0ce540f0797ccf176f386180979ae3e1b886。本轮不增加 Office 功能。

## 实际问题及修复

原发布器仅在三类网络异常时设置会话取消事件。序列化异常、其他写入异常或连接中止异常可在调度器等待并行线程结束之前没有发出取消信号。修改后，发布过程的异常先设置共享会话事件再重新抛出；OSError 类传输故障直接结束，不再尝试向断开的连接发布错误。计算子任务仍须协作响应取消；本修改不是强制终止任意 Python 线程。保留原结果字节预算、输出顺序和正常计算路径。

## 真实执行证据

容器 Python 3.13.5、NumPy 2.3.5、SciPy 1.17.0。直接 git ls-remote 返回 Could not resolve host: github.com。通过 GitHub 文件接口重建四个完整源码文件，git hash-object 核对如下：
- rhmath-batch-http.py 原版 fa8ee73f78f628d1e2dbaf3a37a56f7d2cad902a
- rhmath-batch.py 420b01208d16b7981ebf7e2e5b6bbdc970df5eb3
- rhmath-ordered-pool.py 1b86bc0a864c34cab61bfa12e3eaed760d0e75b2
- rhmath-input.py d9cd06e1638c631154d1af07f776c5d36ff3f5b5

执行 OPENBLAS_NUM_THREADS=1 python test-rhmath-batch-publication.py -v：
- 原版4项，1通过、3失败，3.337秒；三种故障均未在1秒等待窗口内向并行任务发出取消信号。
- 修复版4项，4通过、0失败、0跳过，0.334秒。覆盖模拟连接中止、序列化失败、写入失败、正常双线程批处理。正常路径通过 SciPy solve_ivp 实际求解四组指数衰减方程并与解析解对照（rtol=1e-9）。
- 故障测试使用真实批处理执行器和受控回调模拟故障，并非真实网络或完整浏览器端测试。上述耗时是整个回归套件时间，不能外推整站性能。

最终实测 Git blob：rhmath-batch-http.py 2e68dd521f0eabf497b813207cf0f3b598b0fb0c；test-rhmath-batch-publication.py 1beb182815415acb7ab42abd4ee47765dfd958be。提交前通过 GitHub create_blob 核对一致。新测试已加入 PY_SUITES，未执行完整验收。

## 未完成
基线四套 CI 全部失败；专业引擎任务没有步骤记录，scientific-engines 日志返回404 BlobNotFound。无法定位全量 CI 失败根因。未验证全162方法、90浏览器计算、40科研流程、GPU/HPC、移动端及生产部署。不合并、不宣称全面完成。
