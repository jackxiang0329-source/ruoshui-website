# RHMath 历史验收档案合卷

原有 13 份独立档案合并为一卷；每份正文按合并前 Git blob 原样保留，不改变原验证对象、环境、数据与结论。当前状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。原文件永久链接保留，可逐份回查。

## 档案目录

- [档案 1：batch-integrity-20261206](#archive-1) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-batch-integrity-20261206.zh-CN.md)
- [档案 2：batch-preflight-verification-20261206](#archive-2) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-batch-preflight-verification-20261206.zh-CN.md)
- [档案 3：batch-publication-verification-20261206](#archive-3) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-batch-publication-verification-20261206.zh-CN.md)
- [档案 4：browser-checkpoint-integrity-20261206](#archive-4) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-browser-checkpoint-integrity-20261206.zh-CN.md)
- [档案 5：integrated-science-stability-20261206](#archive-5) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-integrated-science-stability-20261206.zh-CN.md)
- [档案 6：literature-identity-verification-20261206](#archive-6) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-literature-identity-verification-20261206.zh-CN.md)
- [档案 7：multiphysics-performance-20261206](#archive-7) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-multiphysics-performance-20261206.zh-CN.md)
- [档案 8：npz-verification-20261206](#archive-8) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-npz-verification-20261206.zh-CN.md)
- [档案 9：process-and-kernel-verification-20261206](#archive-9) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-process-and-kernel-verification-20261206.zh-CN.md)
- [档案 10：scientific-file-integration-20261206](#archive-10) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-scientific-file-integration-20261206.zh-CN.md)
- [档案 11：shared-input-performance-20261206](#archive-11) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-shared-input-performance-20261206.zh-CN.md)
- [档案 12：stream-verification-20261206](#archive-12) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-stream-verification-20261206.zh-CN.md)
- [档案 13：verification-20261205](#archive-13) · [原文件](https://github.com/jackxiang0329-source/ruoshui-website/blob/ea2433a49a95cb002e193409e2afb07f855b9e75/docs/rhmath-verification-20261205.zh-CN.md)

---

<a id="archive-1" name="archive-1"></a>

## 档案 1：batch-integrity-20261206

原文件：`docs/rhmath-batch-integrity-20261206.zh-CN.md`；Git blob：`dad53f541e7a62aaa3c93183d67fb540528d0ca4`。

<!-- RHMath archive begin docs/rhmath-batch-integrity-20261206.zh-CN.md dad53f541e7a62aaa3c93183d67fb540528d0ca4 -->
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

<!-- RHMath archive end docs/rhmath-batch-integrity-20261206.zh-CN.md -->

---

<a id="archive-2" name="archive-2"></a>

## 档案 2：batch-preflight-verification-20261206

原文件：`docs/rhmath-batch-preflight-verification-20261206.zh-CN.md`；Git blob：`6c2c8b287082a40fbcaee9d0d9a09686609ac3dd`。

<!-- RHMath archive begin docs/rhmath-batch-preflight-verification-20261206.zh-CN.md 6c2c8b287082a40fbcaee9d0d9a09686609ac3dd -->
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

<!-- RHMath archive end docs/rhmath-batch-preflight-verification-20261206.zh-CN.md -->

---

<a id="archive-3" name="archive-3"></a>

## 档案 3：batch-publication-verification-20261206

原文件：`docs/rhmath-batch-publication-verification-20261206.zh-CN.md`；Git blob：`40cc67874f4a5c5e1442d25bdee655931b4f4876`。

<!-- RHMath archive begin docs/rhmath-batch-publication-verification-20261206.zh-CN.md 40cc67874f4a5c5e1442d25bdee655931b4f4876 -->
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

<!-- RHMath archive end docs/rhmath-batch-publication-verification-20261206.zh-CN.md -->

---

<a id="archive-4" name="archive-4"></a>

## 档案 4：browser-checkpoint-integrity-20261206

原文件：`docs/rhmath-browser-checkpoint-integrity-20261206.zh-CN.md`；Git blob：`b3b4e302538d8b1cd31e40bbf45aa38bbb238c67`。

<!-- RHMath archive begin docs/rhmath-browser-checkpoint-integrity-20261206.zh-CN.md b3b4e302538d8b1cd31e40bbf45aa38bbb238c67 -->
# 科研断点导入与指标对比完整性验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 c381cd4ef1bad97aeb1e16bba1ffb62f9cbc044d。不扩充 Office。

## 修复内容

浏览器断点导入拒绝项目乱序、重复标识、非法摘要格式、异常完成计数、无效完成状态及提前或矛盾的汇总。单行 UTF-8 预算包含换行，与流式接收一致；保留未完成批次的有效前缀，完整汇总后不接受尾随内容。科研指标对比检查项目状态和终止汇总，防止错误汇总进入 CSV 对比。这里仅校验记录结构及内部一致性，不替代服务端项目摘要重算、环境及专业结果校验。

## 实际测试证据

Node.js v22.16.0。基线完整源码与原测试由 GitHub 文件接口重建，本机 git hash-object 分别为 2c897237cffa7598604a18a7a5e6acf306e4583d、196d6c50351dfec17d5a5b463288571cab222c81，匹配远端。

执行 node --test test-rhmath-batch-stream.mjs：
- 原有8项全部通过。
- 加入3项新测试后，原版8通过、3失败，388.009 ms。
- 修复版11通过、0失败、0跳过，338.061 ms。
- 覆盖真实 Node ReadableStream、UTF-8 多字节分块、5,100,000 字节精确边界、断线保留、CSV 导出及断点和汇总异常拒绝。测试在 Node VM 内运行浏览器模块，不是实际浏览器或专业引擎数值计算。
- 实测源码 Git blob f520802a7d6694bc838bfe299ea2606e61e5085d；实测测试 Git blob 2c63da8e225932f3f6bedd3ca9ad3b5e986abb9a。创建远端 blob 时核对完全一致，并以原文件 SHA 更新。
- 回归耗时不是可靠的性能基准，不外推整站流畅度。

## 未完成

git ls-remote 退出失败：Could not resolve host: github.com。基线四套 CI 均失败；未运行整站浏览器、全专业引擎、GPU/HPC、移动端或生产部署验收。本轮没有增加专业算法或验证新算法的实算，不强行合并，不宣称全面完成。

<!-- RHMath archive end docs/rhmath-browser-checkpoint-integrity-20261206.zh-CN.md -->

---

<a id="archive-5" name="archive-5"></a>

## 档案 5：integrated-science-stability-20261206

原文件：`docs/rhmath-integrated-science-stability-20261206.zh-CN.md`；Git blob：`441c7c9a886590b5d59287f10d9c115be54e160e`。

<!-- RHMath archive begin docs/rhmath-integrated-science-stability-20261206.zh-CN.md 441c7c9a886590b5d59287f10d9c115be54e160e -->
# 跨学科专业计算数值稳定性验收（2026-12-06）

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 7b1bb7b986b334138987612d4137f456970086ca。本轮不扩充 Office，不增加算法登记数量。

## 实际修复
- 空间反距离加权（IDW）：旧版实测坐标 0 与 1e-200 的中点，样本值 0 与 2，错误返回 2 且最近距离 0；精确采样点与极小邻距还触发溢出和无效除法警告。修复后精确点直接查值，极小邻距采用 hypot 稳定距离和确定性排序重新选择邻居，普通尺度继续 KD-tree。极端尺度回归得到正确中点值1。
- 信号互相关：旧版非恒定 1e-200 信号被误判常量；改为先去偏移再归一化，避免范数下溢并保留大基线小变化。1e-250 信号与普通尺度的相关数组一致。
- 数值输入：先判断幅度，再检查有限性，避免超大 Python 整数转换时的 OverflowError。

## 本机真实执行
Linux，Python 3.13.5，NumPy 2.3.5，SciPy 1.17.0。使用 GitHub 文件接口重建完整两文件，基线源码及测试 git hash-object 分别 ccad2282f9dd263320fc0679d7e3598552a40919 / dee7d3a29602de0f07f0fa38b16d6cdf15c16c3d，与远端一致。
OPENBLAS_NUM_THREADS=1 python test-rhmath-integrated-science.py -v：8组通过，0失败，0跳过，0.684秒。覆盖模块20/20实际默认算法及参考值、非法参数和新增极端尺度回归；直接调用模块 run，而非完整专业引擎 subprocess、HTTP 或浏览器。最终实测 blob 为 b05daf1f38cf5adff0f09ccf55accb48cf528ccb / 94082219cffa38e1942b648d7828a801e5c284a6，与提交前 GitHub create_blob 返回完全一致。新测试放入既有验收套件。

## 性能证据与取舍
同一容器，NumPy/SciPy，OPENBLAS_NUM_THREADS=1、OMP_NUM_THREADS=1，随机种子17，每版本3次预热，7轮交替顺序，每轮3次调用取单次平均，再取中位。包含 Python 参数转换及结果构造，不含启动、HTTP或UI。
- 4096三维样本、4096查询、16邻居 IDW：旧24.106 ms，新25.628 ms（约+6.3%）。
- 8192点信号互相关、最大滞后512：旧2.913 ms，新2.977 ms（约+2.2%）。
- 两典型输入输出均与旧版 allclose（rtol=1e-10, atol=1e-12）。本轮是正确性修复，典型输入有小幅额外耗时，不声称加速。极端密集近零查询回退可能更慢，受现有4096点/查询上限约束；未测最坏性能。

## 未完成
git ls-remote 实际返回 Could not resolve host: github.com，不能克隆整仓。基线四套CI失败，尚未执行全量162方法、90浏览器计算、40流程、真实GPU/HPC、移动端或Cloudflare生产验收。没有合并和部署，不宣称整站流畅或全面完成。

<!-- RHMath archive end docs/rhmath-integrated-science-stability-20261206.zh-CN.md -->

---

<a id="archive-6" name="archive-6"></a>

## 档案 6：literature-identity-verification-20261206

原文件：`docs/rhmath-literature-identity-verification-20261206.zh-CN.md`；Git blob：`d561a7a99b06e411dc17e82e1a0ec8304b349b36`。

<!-- RHMath archive begin docs/rhmath-literature-identity-verification-20261206.zh-CN.md d561a7a99b06e411dc17e82e1a0ec8304b349b36 -->
# 科研文献标识与元数据完整性验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 a111c2d953d754033a19ed2e8d9b5be754bdb98a。不增加 Office 功能。

## 修改
DOI 超长或含非法控制字符、代理项、路径点段时拒绝而非截断成另一个标识。年份仅接受整数或四位十进制字符串，异常浮点值不再导致查询崩溃。Europe PMC 无 DOI 时优先使用完整来源与记录 ID 去重，不将同标题同年份的不同记录误合并，不截断非法 ID 生成链接。无有效标识仍沿用标题与年份的回退去重。未改变提供方、网络权限或搜索范围。

## 实测
Python 3.13.5。通过 GitHub 文件接口获取并重建完整两个文件，原始 Git blob 分别为 cf5beaa8498b40a0519ea3fa94da50564cbbb1e8 和 cc9a9778742c53ea9648680f535dab8e6786496a，和远端一致。
实际执行 python test-rhmath-literature.py -v：原有3项通过；增加3项测试后原版出现7个子测试断言失败和1个异常；修复版6项通过，0失败、0跳过，0.001秒。
实测新文件 Git blob 分别为 25702db25861f81f7704a9668a12627dbeae3087 和 3b740ba932c6f531249f92458714e61429d6201d，与 GitHub create_blob 返回一致。测试沿用原 literature 验收入口。
测试使用受控 Crossref 和 Europe PMC 响应，不是实时文献查询、全文检索、撤稿审查或科学结论验证；时间不是整站性能基准。

## 未完成
git ls-remote 实际返回 Could not resolve host: github.com。基线四套 CI 均失败。检查了专业引擎和科研回归工作流配置，但未定位全量失败原因或执行完整验收。本轮未验证 Slurm/GPU、浏览器、移动端、全学科专业引擎及生产部署。未合并，不宣称全面完成。

<!-- RHMath archive end docs/rhmath-literature-identity-verification-20261206.zh-CN.md -->

---

<a id="archive-7" name="archive-7"></a>

## 档案 7：multiphysics-performance-20261206

原文件：`docs/rhmath-multiphysics-performance-20261206.zh-CN.md`；Git blob：`5ecd7d5be6979b30369bc99134341cc7277b5ed4`。

<!-- RHMath archive begin docs/rhmath-multiphysics-performance-20261206.zh-CN.md 5ecd7d5be6979b30369bc99134341cc7277b5ed4 -->
# 跨学科多物理场实算与性能验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 8b7d958263521b0693cefa773e59dbe979336882。不扩充 Office 或算法登记数量。

## 修改内容

- Gray–Scott 反应扩散：用周期边界切片累加替代四次全数组 roll，维持原显式 Euler、稳定性限制和工作预算。
- 基因集富集：将逐集合超几何分布生存函数计算改为批量调用，保持集合校验、顺序与 BH 校正。
- 极低温量子热平衡：仅在 Boltzmann 权重求值处处理预期的上溢/下溢，避免零权重极限触发数值警告；超大整数先判断幅度。

## 实测证据

Linux、Python 3.13.5、NumPy 2.3.5、SciPy 1.17.0；OPENBLAS_NUM_THREADS=1、OMP_NUM_THREADS=1。基线完整源码和测试在独立目录重建，git hash-object 分别为 56e28f0c27328b2198d46c9b5311b58ded9d0d32、52459c129cab8c279c83ee1ecaaa6aeca01b121a，与 GitHub 一致。基线原有两组测试均通过。

修改后实际运行 python test-rhmath-multiphysics.py -v：5组通过、0失败、0跳过，0.106秒。覆盖8项专业方法实际数值参考与非法参数；新增三种网格200步反应扩散对照（rtol=atol=1e-12）、128基因集富集概率与BH参考对照（rtol=1e-13）、极低温量子权重与输入边界。

同容器随机种子17，两版本各3次预热，9次交替计时中位数，含参数转换与结果构造，不含进程启动、HTTP、浏览器：
- Gray–Scott 64×64网格500步：51.597 → 34.639 ms，1.490倍。
- 1000基因背景、100选中基因、128集合富集：7.996 → 2.279 ms，3.509倍。
不是整站性能或全部输入的保证。

实测 Git blob：源码 c70c914574581f66334bd0b3c7f027271ec7172b；测试 a83c36951910f227c5fcfadea706a0f71b0698e2。两者均经 GitHub create_blob 核对一致，并以原 blob SHA 更新。新回归位于既有全量验收套件。

## 未完成

实际 git ls-remote 返回 Could not resolve host: github.com；不能直接克隆完整仓库。基线四套 CI 失败。本次是独立专业模块实算，不是全162方法、浏览器、40工作流、GPU/HPC或生产部署验收。不强行合并、不宣称全面完成。

<!-- RHMath archive end docs/rhmath-multiphysics-performance-20261206.zh-CN.md -->

---

<a id="archive-8" name="archive-8"></a>

## 档案 8：npz-verification-20261206

原文件：`docs/rhmath-npz-verification-20261206.zh-CN.md`；Git blob：`b0843bb07f81e350ba95f90bac97f1771b2c7a34`。

<!-- RHMath archive begin docs/rhmath-npz-verification-20261206.zh-CN.md b0843bb07f81e350ba95f90bac97f1771b2c7a34 -->
# 科研压缩数组与数据精度验收（2026-12-06）

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 bdcdf242e2222e577f338772994e4d7b3ca0a0bd。不增加 Office 功能。

## 功能与边界
- 本地可信科学数据 NPZ 增加显式数组键及窗口读取。兼容 NumPy 普通和压缩归档；仅选定 NPY 成员暂存私有临时目录，不按归档路径解包；禁止 pickle、重复目标键、超预算成员。文件上限2 GB、成员解压上限128 MB、归档成员最多1024、输出最多65536个元素、秩1–5。压缩成员必须完整解码到临时磁盘，不声称任意压缩块随机读取。
- 修复空 HDF5 数据集、超64位浮点与 JSON 整数精度边界。整数使用 NumPy min/max 后转 Python int 检查，不发生有符号最小值绝对值溢出。哈希过程中检查文件尺寸上限，仍需完整双次哈希。
- 既有本地 science-file --slice 分支调用该模块；此次未实测该入口、浏览器导入或整站 HTTP 链路。仅测试独立 array-slice CLI，未新增网页入口或 NPZ 无切片/元数据检查。
- 用法：python scripts/rhmath-array-slice.py data.npz signal '[[0,100,25],[1,10,3]]' --array-only

## 实际执行
Linux，Python 3.13.5，NumPy 2.3.5，SciPy 1.17.0，h5py 3.15.1。
- python test-rhmath-array-slice.py -v：6 组通过，0失败，0跳过，0.072秒；包含原3组 HDF5、经典 NetCDF、NPY/NetCDF4 和新增3组 NPZ、预算、精度边界。
- 真正运行独立 CLI，压缩 NPZ 中100×10数组按行步长25、列步长3读取，输出 [[1,4,7],[251,254,257],[501,504,507],[751,754,757]] 与 NumPy 参考完全一致。
- 65536元素 int64 精度检查微基准，随机种子17、5次预热、每轮30次检查、9轮中位数：原逐元素 Python 4.767680 ms，NumPy 归约 0.012142 ms，约393倍。仅此校验子步骤，不是读取、解压、哈希或整站速度。
- 原始两文件 Git blob 与基线一致；实际测试后的 Git blob 与远端创建结果一致：源码 0e916c585a55dd7ed3329d8a3ce568aaa58bda13，测试 4ddcaa19c711cb7ddcf2cda3ef664f1d6672bfbf。更新前核对分支头及文件 SHA，不强制覆盖。

## 剩余阻塞
当前容器 git ls-remote 真实返回 Could not resolve host: github.com，不能克隆完整仓库。基线四套 CI 失败，未确认整站、专业引擎全量、移动端、GPU/HPC、生产部署通过。不得把数据导入测试当成全平台科学实算。
<!-- RHMath archive end docs/rhmath-npz-verification-20261206.zh-CN.md -->

---

<a id="archive-9" name="archive-9"></a>

## 档案 9：process-and-kernel-verification-20261206

原文件：`docs/rhmath-process-and-kernel-verification-20261206.zh-CN.md`；Git blob：`859419b0622fabdd4de54e2d8498bb0903b2ddc3`。

<!-- RHMath archive begin docs/rhmath-process-and-kernel-verification-20261206.zh-CN.md 859419b0622fabdd4de54e2d8498bb0903b2ddc3 -->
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

<!-- RHMath archive end docs/rhmath-process-and-kernel-verification-20261206.zh-CN.md -->

---

<a id="archive-10" name="archive-10"></a>

## 档案 10：scientific-file-integration-20261206

原文件：`docs/rhmath-scientific-file-integration-20261206.zh-CN.md`；Git blob：`d91405815aef1361ef8c22ff4eb8fe7a151f0a55`。

<!-- RHMath archive begin docs/rhmath-scientific-file-integration-20261206.zh-CN.md d91405815aef1361ef8c22ff4eb8fe7a151f0a55 -->
# 通用科研文件导入集成验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 ed1f0d90b8a63607b7eec8eba270bc3276d3435a。本轮补齐 NPZ 通用文件入口的检查、完整导入和切片调用；不增加 Office 功能。支持可信本地文件，元数据最多128条、归档最多1024成员、NPY 1.0/2.0 元数据头最多10000字节，预读长度后限制解码。完整导入最多65536元素、秩1–3；归档成员最大128 MB，沿用选定成员暂存和原文件 SHA-256 校验。不执行 pickle；拒绝重复键及不支持成员。普通科学数组统一拒绝超过64位数据类型及超出 JavaScript 安全整数区间的数值。HDF5 空数据集拒绝。

## 实际执行
Python 3.13.5，NumPy 2.3.5，SciPy 1.17.0，h5py 3.15.1，tifffile 2026.5.15。通过 GitHub 文件接口获取基线源码，两个本机原始文件 Git blob 与远端一致。实际运行 python test-rhmath-science-file-npz.py -v，5组通过、0失败、0跳过，0.977秒（不是整站性能）。含真实普通及压缩 NPZ、完整导入/切片、CLI、HDF5、NetCDF、MAT、TIFF、NPY、重复成员、大小限制、超长压缩元数据头和精度检查。最终测试源码 Git blob c2e1eac0ef24a9bff16d4edcd32c2fb879dc0a68，测试文件 9f4311d56ab6cd6af3be2efd9c49251700b78a27；提交前核对 blob SHA。新测试加入 PY_SUITES，尚未运行全量验收。

## 限制
元数据检查不认证整个数组内容；完整解码仍依赖原有资源上限。没有新增网页入口或验证真实浏览器、GPU/HPC。检查过并行调度源码但未修改或实测取消行为。当前容器 git ls-remote 返回 Could not resolve host: github.com；基线4套CI失败，专业CI三个任务日志均404 BlobNotFound。未合并、未部署，不宣称全平台功能或性能已达标。

<!-- RHMath archive end docs/rhmath-scientific-file-integration-20261206.zh-CN.md -->

---

<a id="archive-11" name="archive-11"></a>

## 档案 11：shared-input-performance-20261206

原文件：`docs/rhmath-shared-input-performance-20261206.zh-CN.md`；Git blob：`4c1e23fcfe7714278d1079e7c7a91859f90467b0`。

<!-- RHMath archive begin docs/rhmath-shared-input-performance-20261206.zh-CN.md 4c1e23fcfe7714278d1079e7c7a91859f90467b0 -->
# 跨学科科研输入性能及边界验收

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

基线 0ecdbf013a800c2af0d498d21bec150718ca8812。仅修改科研共享输入模块，不扩充 Office。

## 修改内容

- UTF-16 字符预算先判断 Unicode 码点数量下界，超限直接拒绝，不再为必定超限的字符串分配编码缓冲；ASCII 序列无需重复编码。
- 工作流引用路径沿用相同的 UTF-16 校验，保持禁止路径及原有预算。
- JSON UTF-8 预算对 ASCII 使用准确字符长度，对多字节字符串仍实际编码；超出码点下界的文本提前拒绝编码。仍需完成 JSON 序列化，未实现流式序列化。
- 保持现有数值、嵌套、数组及字符串预算。拒绝孤立代理项。

## 本机真实测试及性能

Python 3.13.5。通过 GitHub 文件接口读取并在容器重建完整源码和测试；原文件 Git blob 为 4114871869279ca9969edc7742623fab9e874df0、07474b2a635b78214f5746a405dfe4c91de2894c，均与远端匹配。原版测试5项通过（0.006秒）。修复后 python test-rhmath-input.py -v，8项通过、0失败、0跳过（0.009秒）。覆盖 ASCII、中文、补充平面字符、精确边界、代理项及提前拒绝超长输入。最终实测 blob d9cd06e1638c631154d1af07f776c5d36ff3f5b5、82cf36c833944bfa87ea7302018be160ae216228，与提交前 GitHub create_blob 一致。测试已位于既有 input 验收套件。

同容器、每版本3次预热、7轮交替计时取中位数：
- 100000字符 DNA 字符串校验，每轮3000次：20.065 → 0.222 微秒/次，约90.25倍，仅长度校验。
- 含8条100000字符 ASCII 序列的 JSON 字节预算校验，每轮30次：2969.944 → 2936.808 微秒/次，约1.01倍，主要耗时仍是 JSON 序列化。
以上不是科学算法实算或整站性能，不外推其他输入或设备。

## 完整交付阻塞

本机 git ls-remote 实际退出128，无法解析 github.com。基线四套 CI 失败；专业引擎 run 47607470844 的3个任务无步骤记录，验收产物为空；registry-static 日志下载返回404 BlobNotFound。因此没有根因诊断、整站、全专业引擎、GPU/HPC、移动端或生产部署通过证据。未合并、未部署，不将共享输入测试视为专业引擎实算，不宣称全面完成。

<!-- RHMath archive end docs/rhmath-shared-input-performance-20261206.zh-CN.md -->

---

<a id="archive-12" name="archive-12"></a>

## 档案 12：stream-verification-20261206

原文件：`docs/rhmath-stream-verification-20261206.zh-CN.md`；Git blob：`9aa43cd10a052d204f1da5c3220d36a30fd70b79`。

<!-- RHMath archive begin docs/rhmath-stream-verification-20261206.zh-CN.md 9aa43cd10a052d204f1da5c3220d36a30fd70b79 -->
# 科研批处理流式结果验收（2026-12-06）

> **历史验收档案（2026-12-06 同步索引）**：本文仍以原验证提交、环境及实际记录为准，不回填后续通过数、不改变历史结论。最新 main 合并、统一工作台、目录规模、未通过验收及部署状态见[统一版本与验收索引](RHMATH-CURRENT.zh-CN.md)。

## 修改范围

基线 `9d36b888eef29bd7fa70cf9d4247c43ee7f44db2`。不增加 Office 功能或科研方法计数。修复科研批处理跨学科通用 NDJSON 接收器：

- 按 UTF-8 原始字节计算单行上限（5,100,000，包含换行），与 HTTP 服务端一致；总响应预算仍为 82,000,000 字节。
- 按接收块查找换行，增量解码并在完整行时拼接，不反复从头扫描未完成的大行。
- 在实际读取到 EOF 且确认无尾随内容后才发布汇总；连接中断时保留已校验的完整项目，不将不完整连接显示成成功汇总。
- 保留严格 UTF-8 解码、项目顺序、完成计数、读锁释放与取消处理。

## 实测证据

Node.js v22.16.0，独立提取接收函数和辅助函数，运行 `node --test` 六组测试，6 通过、0 失败、0 跳过：分块 UTF-8；截断保留完整行；顺序、摘要和摘要值校验；5,100,000 字节边界及超限一字节；汇总后尾随数据及读取异常；非法 UTF-8 和读锁释放。接收函数长度 2511 个 UTF-16 代码单元，FNV-1a 32 位（按代码单元）为 035fd27b，与提交前计算的远端目标片段一致；提交后完整文件回读与目标字符串一致。独立测试不是全仓测试，非浏览器实机或专业科学计算性能测量。

源码提交 e876e40d36af547f78400014e8ca950a1f37dbb5；回归脚本提交 58f3f6e29ff0b976c69521efc505f31fef5e7218。使用当前文件 blob SHA 更新，无强制覆盖；新增测试已纳入既有测试文件。

## 剩余阻塞

容器 GitHub DNS 解析失败，不能克隆完整仓库；基线四套 CI 失败。未运行完整仓库、真实 HTTP 全链路、移动端、GPU/Slurm 或 Cloudflare 生产验收。未证实整站流畅或全平台完成，不合并，不将流式测试视为科学引擎实算。
<!-- RHMath archive end docs/rhmath-stream-verification-20261206.zh-CN.md -->

---

<a id="archive-13" name="archive-13"></a>

## 档案 13：verification-20261205

原文件：`docs/rhmath-verification-20261205.zh-CN.md`；Git blob：`5166c4d5cb7aabddbc0bb25e99dc757c416941e6`。

<!-- RHMath archive begin docs/rhmath-verification-20261205.zh-CN.md 5166c4d5cb7aabddbc0bb25e99dc757c416941e6 -->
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

<!-- RHMath archive end docs/rhmath-verification-20261205.zh-CN.md -->
