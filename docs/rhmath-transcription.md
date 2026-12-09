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
