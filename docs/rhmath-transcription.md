# RHMath 离线语音转写候选（本机命令行）

本模块复用 whisper.cpp 和原生 FFmpeg，不修改上游代码，也不把模型、音频或转写服务放入 Cloudflare Pages。现阶段是可与字幕工作台通过 SRT 文件衔接的本机命令行工具，并非网页内一键语音识别。用户应有权处理源文件。

## 使用

安装 Node.js 22、可信 FFmpeg 和经过审核的 whisper.cpp；在本机另行获得多语言 GGML 模型并验证来源与摘要。CI 固定 v1.8.2 和官方 tiny 多语言模型的公开 SHA-1 校验值（仅作为上游一致性检查，不替代完整供应链安全审核）。tiny 约 75 MiB；生产模型与许可由管理员审核，不自动下载或提交权重。

```bash
node scripts/rhmath-transcribe.mjs \
  --input /path/to/lecture.mp4 --output /path/to/new-output-dir \
  --model /path/to/ggml-tiny.bin --whisper /path/to/whisper-cli \
  --ffmpeg /path/to/ffmpeg --language zh --threads 4 --seconds 600
```

Windows 也可直接通过 Node 执行，使用实际的 exe 和文件路径；当前仅设计 Linux CI 验收。输出目录必须不存在。生成 transcript.srt、transcript.vtt、transcript.txt；SRT 可在字幕工作台中导入编辑。支持 auto、zh、en、ja、ko、fr、de、es、ru；模型必须支持目标语言。识别质量取决于模型和音质，数学术语、数字及外语混杂需要人工核对。不会翻译或生成说话人标签。

输入最多 256 MiB，仅处理前 600 秒（可减小）；CPU 1–8 线程；FFmpeg 归一为 16 kHz 单声道 PCM；固定参数且不经过 shell，不接收网络 URL、不主动上传。临时目录在正常结束、错误或受控取消时清理，强制关机可能留下文件。使用可信本地二进制，在权限受限环境中处理不可信媒体；不构成沙箱。FFmpeg 文件协议限制不等同于完整文件系统隔离。模型可能在音乐或静音上产生幻觉。

## 验收与边界

- node scripts/test-rhmath-transcribe.mjs：模拟引擎，检查编排、格式、拒绝覆盖及清理。
- .github/workflows/rhmath-transcription.yml：真实 CPU 构建与模型校验，使用 eSpeak 合成原创英文语音，检验三种文件及至少一个预期词组。
- 真实中文、混合语言和长录音质量，浏览器/WASM 或受控服务接入，生产发布尚待独立验收。CI 未成功前不宣称转写实际可用。

上游参考：https://github.com/ggml-org/whisper.cpp/blob/v1.8.2/examples/cli/README.md 和 https://github.com/ggml-org/whisper.cpp/blob/master/models/README.md 。

## 生命周期缺陷修复
实际复现旧版取消 Promise 拒绝后子进程仍存活。新版取消或超时强制终止直接子进程，并等待 close 事件后才完成调用和清理。输出目录或文件（包括符号链接）存在时提前拒绝，不启动引擎；各阶段检查取消。新增 `node scripts/test-rhmath-transcribe-lifecycle.mjs`：真实 Node 子进程取消/超时、启动失败、退出码、已取消信号，以及模拟转写阶段取消、拒绝覆盖、临时文件清理。Node 22.16.0 Linux 已通过；不能证明 Windows 或任意子进程树终止，也不替代 Whisper 模型真实推理和浏览器验收。

## 网页端转写音频准备（不含模型推理）
在 `/toolbox/media-local.html` 新增“转写专用 WAV”，由现有独立 FFmpeg.wasm 资源链路提取第一条音轨并转换为 16 kHz、单声道、16 位有符号 PCM，最多处理前 120 秒，输入仍限 32 MiB。生成 `rhmath-speech.wav` 前通过严格 RIFF/WAVE 长度、fmt、data、样本数及格式检查；无效或截断结果拒绝交付。最大 PCM 3,840,000 字节，完整文件最多再加 65,536 字节；内部 speechFloat32 为后续浏览器 ASR 提供归一化样本，不是识别器。普通 WAV 仍为 44.1 kHz 双声道。现有页面资源未启用时不提供转换。浏览器推理候选需另行审核固定版本、模型摘要与许可、大文件资源路由、工作线程和真实浏览器识别；不自动下载模型或上传音频。参考 whisper.cpp 浏览器示例：https://github.com/ggml-org/whisper.cpp/tree/master/examples/whisper.wasm ，Transformers.js 本地资源配置：https://huggingface.co/docs/transformers.js/v3.8.1/en/custom_usage 。

本轮 Node 22.16.0 实际执行 `node scripts/test-rhmath-media-speech.mjs` 通过；原生 FFmpeg 7.1.5 与独立 ffprobe 执行 `node scripts/test-rhmath-media-speech-native.mjs` 通过：1 秒 44.1 kHz 双声道、2 秒 48 kHz 视频音轨及 130 秒输入截为 120 秒，输出分别 16000、32000、1920000 样本，无音轨拒绝。四个核心/测试 Blob SHA 与本地运行文件一致。新增 WASM 浏览器验收覆盖转写专用 WAV（全部操作扩为十项），尚未运行；不宣称网页 ASR 已完成或生产部署成功。


## 浏览器 Whisper ONNX 候选（默认关闭）

另增独立页面 `/toolbox/media-asr.html`。选择采用 Transformers.js 3.8.1 而非直接移植现有 whisper.cpp CLI：固定 Xenova/whisper-tiny 多语言 ONNX 模型修订 `ce70c25689c3694faf5ec8206517cd53f0cfb03f`、q8、WASM 单线程，模型卡标注 Apache-2.0；管理员必须另审完整依赖、许可证及资产摘要。依据上游固定版本文档与资源目录（https://huggingface.co/docs/transformers.js/v3.8.1/en/custom_usage、https://huggingface.co/docs/transformers.js/v3.8.1/en/api/pipelines、https://huggingface.co/Xenova/whisper-tiny/tree/ce70c25689c3694faf5ec8206517cd53f0cfb03f、https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/）。此选择不替代现有离线 CLI。

资源白名单详见 `media-asr-contract.js`，共 16 个固定路径。运行时通过同源 `/static/asr-engine/runtime/` 与模型 `/static/asr-engine/models/Xenova/whisper-tiny/` 读取。R2 绑定 `RHMATH_ASR_ENGINE_ASSETS`、环境变量 `RHMATH_ASR_ENGINE_PINS`（JSON：release 为 transformers-3.8.1-whisper-tiny-ce70c25-q8，assets 每个白名单路径含 bytes、sha256）以及明确启用 `RHMATH_ASR_ENGINE_ENABLED=1`。对象键为 rhmath/asr/该 release/该 sha256/白名单路径；每个对象 customMetadata 的 release、sha256 必须与配置一致。单文件大小及总计 160 MiB 有界；HEAD/GET 流式只读，不做代理；完整 manifest 检查全部对象，默认 503。元数据与长度核对不是实时内容哈希，发布前需对下载读回内容独立校验，禁止使用测试假摘要配置。当前没有配置 R2 或上传模型。

用户同意后才检查 manifest，资源不完整时不读取 WAV 或创建 Worker。固定同源动态导入，禁止远程模型、禁用浏览器缓存、单线程；输入为前 120 秒标准 PCM WAV，传递 ArrayBuffer，15 分钟超时/取消终止 Worker，导出前校验 SRT。模型末条缺失终点时估计为音频结束时间并显式警告；允许末端不超过 100ms 的越界裁切，拒绝更大偏差、逆序或零时长。输出仅本机 SRT 下载后导入字幕工作台，不宣称数学术语正确。实际 Node 22.16.0 执行 ASR 契约与页面控制器测试通过（模拟库、R2、DOM、Worker；非真实推理）。npm 下载在当前环境 DNS 失败，未执行真实模型或真实浏览器；管理员不得在真实模型、隐私、移动设备、资源供应链及联合验收通过前启用生产。后续需加入离线资产准备/读回及真实语音推理验收脚本。

### 网页本地 ASR 音频信号调理

进入模型推理前，对标准 16 kHz 单声道 PCM WAV 执行本地信号检查：
- 静音或振幅跨度不超过一个 PCM 量化步长的恒定信号拒绝转写。
- 满幅样本比例达到 1% 时提示可能的削波失真；交流 RMS 低于 0.003 时提示低电平，不自动放大近静音噪声。
- 直流偏移绝对值达到 0.02 时进行均值校正；交流 RMS 在 0.003 至 0.03 之间且校正后峰值小于 0.5 时，最多施加 4 倍增益。发生调理时峰值限制为 0.98。
- 不裁剪静音、不改变采样率或样本数、不修改源文件、不上传音频。质量提示随字幕结果展示；阈值为工程启发式，不能视为 VAD、降噪或识别准确率证明。
- 测试覆盖恒定信号、低电平、直流偏移、削波、边界时长、模型调用前拒绝及字幕时间轴不变。真实录音准确率需另行评估。

### 手动分段与原媒体时间轴恢复

音频预处理页的“转写专用 WAV”支持指定起点 0–86400 秒、长度 0.001–120 秒，精度为毫秒。仍限定每个源文件不超过 32 MiB；默认起点 0、长度 120 秒，原有文件名兼容。非零起点的下载名称带起点毫秒数，避免不同分段重名。每段独立提取首条音轨，源媒体时间戳异常、音轨延迟或截断时须人工检查实际起点。

转写页新增原媒体起点输入，默认 0。模型结果先在分段内部校验，再将有效 SRT 起止时间统一加上用户填写的毫秒偏移；原文和时长不变，再次解析校验后才允许下载。不自动从文件名推断，也不自动拼接、去重或跨段推理。修改起点会清除旧结果并取消当前任务。后续需真实 FFmpeg/WASM、移动浏览器和长录音验证；不宣称自动 VAD 或无限长度转写。

### 长 PCM WAV 自动分段（本地工具箱）

独立于 FFmpeg 和模型资产，在本地媒体处理页提供标准 16 kHz 单声道 16 位 PCM WAV 自动规划与逐段下载。长 WAV 限制 900 秒、32 MiB；目标段长 10–120 整秒，单次 ASR 输入契约仍为 120 秒。每 20 ms 计算交流 RMS，使用第 20 百分位能量估计阈值（限制为 0.001–0.015），在目标长度上限前三秒查找连续 100 ms 低能量窗口；找不到时按硬上限切分。切点在整毫秒样本边界上，最后一段可保留不足一帧的尾部。整个分段计划覆盖全部样本、无缺口无重叠，不删除静音、不改变增益或 PCM 数据。低能量检测并非语音活动分类，音乐或噪声不能保证正确断句。

导出时仅重建标准 WAV 头并复制所选样本区间，名称含原 WAV 起点毫秒数；原始辅助元数据不保留。每次只生成一个下载 Blob，修改文件或目标长度、清空及离页时释放状态和旧 URL。当前能量扫描在主线程执行，移动端性能和真实下载兼容性仍需验收。转写页手动填写分段起点；未接入自动连续推理、自动字幕合并、RNNoise 或神经网络 VAD。

本轮从提交源码执行 30 项 V8 合成 PCM 检查通过，新增 Node 回归及 Chromium 真实下载测试脚本；CI 结果待确认，不等同于真实浏览器或真实录音验收。

### 长 WAV 独立 Worker 与生命周期保护

分段扫描及 WAV 重建迁移至独立同源 module Worker。源 File 通过结构化克隆传入，Worker 读取并持有 PCM；主线程仅接收计划和当前导出段的 Transferable ArrayBuffer。进度按约 5% 步长报告，页面支持取消、60 秒分析超时和 15 秒导出超时；文件、目标长度变化或离页终止旧 Worker 并清除旧 URL。采用准备完成后的显式下载链接。FFmpeg 与分段分析/导出互斥，避免同时启动两个重任务。空闲 Worker 保留源文件至清空或离页，不持久化、不上传。

分段计划须满足全样本覆盖、无缝连续、每段长度限制、毫秒边界和合法切点；主线程校验导出 WAV 样本数。新增真实 Node worker_threads 回归及 Chromium 取消、进度、下载测试；本轮从提交源码执行 30 项模拟消息检查通过，真实 Node/Chromium CI 尚未确认。移动端内存和响应速度仍需实测，不宣称实现神经 VAD、降噪或连续 ASR。

### 长 PCM WAV 自动连续转写候选

转写页增加明确选择的长音频模式：标准 PCM WAV 最长 900 秒且不超过 32 MiB，目标分段长度 10–120 整秒；短音频默认仍限制 120 秒。用户同意且本站资源 manifest 校验通过后，将长 WAV File 传入独立 ASR Worker，由其读取、规划无重叠切点、逐段执行信号调理并串行调用同一模型实例。只有首个非恒定段才初始化模型，结束或异常时调用 dispose；取消及离页终止 Worker。全任务最长 60 分钟（短模式仍为 15 分钟），显示段序进度；时间上限是保护阈值，并非运行时间承诺。

仅明确恒定或近恒定信号的段跳过推理并记录警告，不按能量阈值直接跳过普通音频。全部段恒定则拒绝空字幕；任一其他段推理或校验失败则整次失败，不交付部分成功字幕。逐段 SRT 校验后加回分段原始起点，最终限制 5000 条及 1 MiB 并重新解析核对，再应用用户填写的原媒体偏移。无重叠分段避免人为重复覆盖，但不进行语义去重，也不能保证跨段语句完整或模型识别准确。尚无自动重试及断点持久化。

本轮执行仓库源码 29 项模拟 ASR 检查通过（V8，使用 UTF-8 字节长度替代实现），新增核心和页面模拟回归用例。完整 CI、真实 Whisper 推理、移动端耗时内存和模型资产发布仍需验收。

### 可选传统 DSP 增强及电平报告

在短音频、长音频连续转写中新增显式选择的增强模式，默认仍走原有标准预处理。增强在 ASR Worker 内执行：16 kHz PCM 经 80 Hz 二阶 Butterworth 高通，降低低频嗡声与直流干扰；20 ms 帧 RMS 第 20/80 百分位电平差达到条件时，按估计背景电平对低能量帧进行平滑衰减，增益下限 0.35；峰值超过 0.98 时统一限制。保持原始采样数量及时间轴，不修改输入文件，不上传音频。此传统算法不等于 RNNoise、神经 VAD 或声源分离；弱声可能被衰减，实际录音识别效果仍需对比验证。

报告显示传统增强前后 RMS 和峰值 dBFS、低能量衰减是否启用。长音频按实际增强样本数加权汇总均方值，跳过的恒定段不纳入。电平降低不代表信噪比或识别准确率改善。修改模式或清空会取消旧任务并清除旧报告，非法指标拒绝导出。

本轮执行提交源码 25 项合成 DSP 检查与 12 项模拟 ASR 集成检查通过；20 Hz 稳态测试正弦 RMS 比值约 0.06237，1 kHz 约 0.99998；合成低能量区间约 0.34981，高能量区间约 0.99946。结果仅针对测试信号，不可作为真实录音降噪率或准确率。新增 Node 与模拟页面回归，完整 CI 和真实浏览器、Whisper、移动设备验收仍待确认。

### 分段真实波形、平均频谱与增强试听

本地媒体处理页在选定长 WAV 分段并准备原始下载后，允许显式请求增强对比。无需下载 FFmpeg 或 ASR 模型即可使用；独立同源分段 Worker 读取当前段、调用与转写相同的传统增强流程，并计算原始和增强后的真实信号指标。每段仍限制 120 秒，峰值包络最多 256 桶，频谱采用 1024 点 Hann 窗 FFT、最多 32 个跨段均匀抽样窗口，频率间距 15.625 Hz、单边 513 个频点（0–8000 Hz），平均幅度以 dBFS 显示、下限 −120 dBFS。不是实时频谱或声谱图，抽样可能遗漏短暂事件；峰值包络保留每桶最小/最大样本。

页面对比 Canvas 图、RMS 和峰值，使用原始及增强后 Blob 音轨按需试听；增强试听及下载文件量化为 16 位 PCM，样本数不变。原始文件与无损分段下载不修改；恒定段增强失败时保留原始下载。用户切换分段、重新分析、清空、取消或离页时释放预览资源，预览任务最长 30 秒，与 FFmpeg 重任务互斥。仅本地媒体页面 CSP 增加 media-src blob:，不允许网络音频源；不上传文件。两音轨互斥播放，不自动播放。

本轮从实际提交源码执行 34 项合成信号检查及 10 项模拟 Worker 逻辑检查通过，另核对 49 次静态 DOM 引用；1 kHz 正弦频谱峰位准确为 1000 Hz（幅度约 −13.98 dBFS），20 Hz 增强后/前 RMS 约 0.06267。新增 Node 与 Chromium 回归（绘图、试听可解码、下载及释放）；真实浏览器、音频主观效果、移动端性能及 Whisper 仍需 CI 和独立验收。不属于 RNNoise 或神经 VAD。
