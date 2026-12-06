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
