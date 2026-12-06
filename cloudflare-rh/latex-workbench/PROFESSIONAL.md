# RHMath 专业开源工具扩展

> **当前版本同步（2026-12-06）**：2026-12-06 源码基线 `1c2217e`，PR #2、#3、#4 已合并。统一目录 `/research-hub.html`，一体化工作台 `/latex.html`：科研计算、专业数学、AI 与 Office、LaTeX、文献证据、测量六模块同页；90 项浏览器计算、162 项专业算法、13 学科、40 套流程、25 个开放数学登记页面。保留独立入口与开放数学/Lean，跨模块项目数据和模型配置尚未完全统一。 最新 main 独立科研回归通过；主站构建因全平台搜索排序断言失败而阻断，原生编译 SyncTeX 查询验收失败；最新部署在构建阶段失败，此前部署明确缺少 `CLOUDFLARE_API_TOKEN`。候选 XeLaTeX 修复仍在诊断分支。源码合并不代表完整验收或生产发布成功。 六类私有专业执行器仍位于一体化工作台专业设置中；不与 162 项本机科研算法混为同一服务。原授权、运行限制、许可及工具真实可用性条件不变。 详见[统一版本与验收索引](../../docs/RHMATH-CURRENT.zh-CN.md)。以下历史测试按原验证对象理解。

## 使用方式

工作台的“专业设置与工具 → 专业开源工具（私有服务）”提供六类真实执行器；选定的文本输出可加入下一次智能出版请求，下载输出不执行 HTML。原版 ElegantBook、ElegantNote、ElegantPaper 在“新建工程模板”中选择，载入时随工程附加原版 .cls、许可和上游提交记录。PDF 仍由既有 TeX Live 工作流编译。

## 管理员部署

默认不开启。沿用 native_service.py 的同源 HTTPS 私有令牌与反向代理，在**独立低权限、无敏感资料、限制网络及 CPU/内存/磁盘的可信单操作者环境**中启用 --enable-professional。此端点不是公网多租户沙箱。必须预先安装依赖、下载 OCR 模型、配置服务账户的 PATH 和模型缓存。反向代理需允许 5.6 MB JSON 请求、11.3 MB 响应及至少 180 秒工具执行。客户端取消仅停止等待；服务端进程组最迟在超时后清理。不要自动安装或运行模型提供的代码。

| 工具 | 依赖与首批范围 |
|---|---|
| Pandoc | pandoc CLI，固定 --sandbox；Markdown、LaTeX、HTML、DOCX、ODT 输入，多格式输出。部分发行版的 DOCX/ODT/EPUB writer 在 sandbox 下因数据文件未嵌入而失败，应使用兼容构建；严禁自动取消 sandbox。 |
| MinerU | mineru CLI，预下载本地 pipeline 模型，pdfinfo；PDF 至多10页。 |
| PaddleOCR | paddleocr 3.x 的 PPStructureV3、兼容 PaddlePaddle、Pillow、pdfinfo，预缓存模型；公式/表格识别，PDF 至多10页或单张 PNG/JPEG。 |
| SageMath | sage CLI，固定 sage -python 脚本计算最大8×8整数矩阵 Smith 标准形，并验证 U*A*V=D 与 U、V 的幺模性。 |
| Lean 4 | lean CLI（已安装并选定工具链），仅固定生成的封闭整数加减乘等式，by decide 与 #print axioms；不接受任意 Lean 源码、导入或 tactic。 |
| Plotly | Python plotly，有限数值点生成自含 plotly.js 的 HTML，离线下载。 |
| ElegantLaTeX | 原版类文件及许可证已入库，依赖 TeX Live 对应宏包、字体、BibTeX；不代表全部浏览器运行时均已支持。 |

输入最大4 MiB，输出最大8 MiB，OCR 文字最大119000字节。OCR 识别不是数学证明，图像资源未导出，公式必须与原文核对。Pandoc 仅转换单个输入，不承诺保留多文件 TeX 工程、样式、图形、宏及全部引用。Plotly 初版限二维折线和散点。工具目前通过专业面板手动选择，不是自然语言自动多轮调度。

## 验证

在相应服务虚拟环境运行 python test_professional_worker.py（需要 pandoc 和 plotly）；浏览器前端测试 node scripts/test-rh-professional.mjs 已加入构建门禁。已本机执行真实 Pandoc Markdown→LaTeX、HTML→Markdown 与 Plotly HTML 三项，及七项非法请求拒绝测试。MinerU、PaddleOCR、SageMath、Lean 4 未在当前环境安装，不宣称实际运行通过。当前 Debian Pandoc 3.1.11.1 的 sandbox DOCX writer 缺少内置数据，未通过写出验收。上游三个 .cls 和三份 License 的 Git blob 哈希与固定提交完全一致。完整浏览器、服务器联调、实际 Elegant 编译与正式部署仍待验收。

上游资料：
- https://pandoc.org/MANUAL.html
- https://github.com/opendatalab/MinerU
- https://www.paddleocr.ai/main/en/version3.x/pipeline_usage/PP-StructureV3.html
- https://doc.sagemath.org/html/en/reference/matrices/sage/matrix/matrix2.html
- https://lean-lang.org/theorem_proving_in_lean4/
- https://plotly.com/python-api-reference/generated/plotly.io.write_html.html
- 各原版模板来源及许可：cloudflare-rh/public/latex/examples/elegant/ 中对应文件。
