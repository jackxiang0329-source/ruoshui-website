# 三千弱水书房 · 后台与 AI 对话

此版本以 `sqrs.pages.dev` 线上公开网页及其引用的静态资源为底稿。公开首页保留书目筛选、搜索、查看详情和阅读札记，删除公开页面上的编辑、导入、删除和资料链接写入控件。首页导航新增「AI 对话」，页脚新增「站长后台」。

- `/` 是公开只读书房。浏览器只读取 `GET /api/study`。旧站访客的编辑原先只保存在各自浏览器，本版本也没有清除旧浏览器数据。
- `/admin/` 验证站长密钥并签发限时 HttpOnly Cookie。可维护书目、札记与资料链接，保存待发布改动后，点击「发布到书房」写入 D1。发布冲突会提示重新载入。原站导出的 JSON 可在后台导入，先检查其中的私人内容，再决定是否发布。
- `/chat/` 是可安装的私人多模型聊天 App。页面和模型 API 使用同一套登录会话。第三方模型密钥在 Cloudflare Secrets 配置，详见 `source/providers.example.json`。
- 首页的固定文案、项目卡片版式、HTML、CSS 和代码继续在源码中维护。后台管理的是阅读档案、札记和资料链接。

## 对话页面布局

对话消息和输入框共用居中宽度。窗口变窄时桌面侧栏切换为抽屉，当前草稿和对话保持打开。模型选择及模型服务设置在顶栏。

## 私人对话登录

打开 `/chat/`，使用私人对话口令登录。登录有效期为 8 小时。在「设置 → 模型服务」可以退出，服务器会撤销当前会话。更换 `CHAT_LOGIN_TOKEN` 后重新发布，旧会话随之失效。

对话默认保存在浏览器。登录后在手机和电脑分别打开「设置 → 数据管理 → 开启同步」，便可同步文字对话、改名、分支和单条删除。两个设备同时修改时会保留本机副本。附件原件留在添加附件的设备，超出单条数据库大小的对话可通过 ZIP 导出。导入 ZIP 或删除全部本地记录后会暂停同步，云端记录可在重新开启时取回。打开新版对话或登录页会移除旧版保存在浏览器中的 DeepSeek API Key 和网关口令。

侧栏「搜索对话历史」可搜索标题、问题、回复和附件文件名。回复中的 Markdown 表格支持复制、下载 CSV 和全屏查看。私人对话的页面需要联网，安装版应用也需要登录。对话时所用的上下文和附件会发给选择的模型服务；启用备用模型时，符合切换条件的请求也会发给备用模型。

## 对话工具

登录后点顶栏「工具」。GitHub 可按仓库和分支浏览目录，预览 UTF-8 文本文件，将文件附加到草稿，或打开 `.tex` 源文件。公开仓库可直接读取。如果 Contents API 触发公开访问限流，工具会读取 GitHub 的公开源码归档，浏览器读取此备用归档的上限为 12 MB。私有仓库需要在 Pages 生产环境加 `GITHUB_READ_TOKEN` Secret，使用只允许目标仓库 `Contents: Read-only` 的细粒度令牌。

LaTeX 使用 Siglum/BusyTeX 的 TeX Live 2026 浏览器编译器，支持主文件、附带依赖、编译日志、引擎选择和 PDF 下载。对话里的 `latex` / `tex` 代码块可打开编译器，公式片段会自动补齐文档结构和常见数学宏包。回复下方的「导出回复（PDF / 纯文本）」把 Markdown、表格和公式转换成 LaTeX，中文回复使用随编译加载的 CJK 字体。该入口提供 UTF-8 纯文本下载，以及典雅书稿、学术论文、清雅讲义、竞赛题解、留白简刊五种版式，支持编译 PDF 和浏览器打印。典雅书稿采用 ElegantBook 风格的书名页眉和分色题解标题，使用标准 LaTeX 宏包即可编译。自动生成的 LaTeX 会把常见 Unicode 数学符号、上下标转换为等价命令。PDF 默认先用当前聊天模型润色适合编辑的说明段落，公式、题干、结论及表格留在原处。润色失败时使用原稿。首次编译从 Siglum 下载引擎、宏包和字体，编译在浏览器中进行。主文件上限 1 MB，附带依赖合计上限 20 MB。自定义模板需要提供其 `.cls`、`.sty`、字体及其他项目依赖。添加依赖目录时，目录里的相对路径会保留。编译前会检查 Markdown 公式中未闭合的花括号和环境，以及重名项目文件。资源临时加载失败时会重建编译器并重试一次。完整 TeX 由引擎报告源码错误和缺失依赖，编译面板提供生成的源码下载。引擎项目源码见 https://github.com/SiglumProject/siglum 和 https://github.com/SiglumProject/busytex 。

从一条回复导出时，先在「导出正文（Markdown）」查看和编辑整理后的稿件。自动整理去除可识别的开场白、明确标注的草稿段落和结尾邀约。「恢复原文」可以取回完整回复。编辑后的同一份稿件可编译或打开独立的 A4 预览。该预览借鉴 [mdnice](https://github.com/mdnice/markdown-nice) 将 Markdown 内容、公式渲染和排版主题分开的做法。

触屏设备上的回复操作直接显示「导出」。手机编译完成后可以在当前页面翻页预览，也可以下载 PDF。支持文件分享的浏览器会提供「保存或分享 PDF」，通过系统菜单保存到手机。私人对话中的手机编译优先经本站加载 TeX 资源，加载失败时可重试原始资源地址。

生图使用 Cloudflare Workers AI 的 FLUX.1 schnell。需要在 Pages 生产环境配置名为 `CHAT_AI` 的 Workers AI 绑定和重新部署。使用 Cloudflare 账号共享的 Workers AI 额度。生成图片可下载或附加到草稿。

## 六家模型接入

在 Cloudflare 打开 **Workers & Pages → sqrs → Settings → Variables and Secrets → Production**。给需要使用的服务添加 Secret，再重新部署。登录后在「模型服务 → 服务商接入状态」查看并刷新模型。该状态表示服务器已发现 Key，实际可调用模型以各家账户权限为准。

| 服务商 | Secret | 默认文字模型 | 可选模型变量 |
| --- | --- | --- | --- |
| OpenAI | `UPSTREAM_OPENAI` | `gpt-5.4` | `MODEL_GPT` |
| Anthropic | `UPSTREAM_ANTHROPIC` | `claude-sonnet-4-6` | `MODEL_CLAUDE` |
| Google | `UPSTREAM_GEMINI` | `gemini-3.5-flash` | `MODEL_GEMINI` |
| 火山方舟 | `UPSTREAM_DOUBAO` | `doubao-seed-2-1-pro-260915` | `MODEL_DOUBAO` |
| 阿里云百炼 | `UPSTREAM_QWEN` | `qwen3.6-plus`、`qwen-vl-ocr` | `MODEL_QWEN`、`MODEL_QWEN_OCR` |
| 月之暗面 | `UPSTREAM_KIMI` | `kimi-k2.5` | `MODEL_KIMI` |

豆包、千问、Kimi 预设使用中国区 API。涉及区域或专属接入点时，可以在现有 `PROVIDERS_JSON` 中按同 ID 覆盖预设，指定相符的服务商、协议和功能。继续支持原有的自定义模型和 OpenRouter。配置项只保存在 Cloudflare，站点登录口令与 API Key 分开管理。

GPT 提供原生联网搜索和代码解释器，Claude 提供搜索、网页阅读和托管代码执行，Gemini 提供 Google 搜索、链接理解、代码执行及短视频输入。豆包提供联网搜索与识图。千问提供原生联网搜索、识图和独立 OCR 路由。Kimi 提供思考开关、识图和带文字层的 PDF 文件抽取。Kimi PDF 先传到月之暗面抽取正文随后请求删除其临时文件。网页阅读和代码工具由服务商运行，需在「模型服务」手动开启。作品台支持编辑、下载代码和预览静态 HTML/SVG。

生图模型按需启用。对已设置 Key 的服务商，另加普通变量 `MODEL_IMAGE_GPT`（例如 `gpt-image-2.5-flare`）、`MODEL_IMAGE_GEMINI`（例如 `gemini-3.1-flash-image`）或 `MODEL_IMAGE_DOUBAO`（填写火山方舟 Seedream 模型 ID）。`MODEL_VIDEO_DOUBAO` 填已开通的 Seedance 模型 ID 后可提交视频任务和刷新状态。新增模型与媒体服务按对应供应商的可用额度计费，原 Cloudflare FLUX 生图仍在菜单里。

## AMD、NVIDIA 与 API 中转站

在原 Pages 项目 **Workers & Pages → sqrs → Settings → Variables and Secrets → Production** 添加以下配置。设置保存并应用到生产部署后，登录对话，打开「模型服务」并点击「刷新模型」。

| 服务 | 配置项 | 值 |
| --- | --- | --- |
| AMD 国际版 | `UPSTREAM_AMD_TOKEN_LAB`（Secret） | [Token Lab](https://notebooks.amd.com/tokenlab) 的 API Key |
| AMD 中国区 | `UPSTREAM_AMD_TOKEN_FACTORY`（Secret） | [Token Factory](https://developer.amd.com.cn/radeon/tokenfactory) 的 API Key |
| NVIDIA NIM | `UPSTREAM_NVIDIA`（Secret） | [NVIDIA API Catalog](https://build.nvidia.com/models) 的开发试用 Key |
| 中转站 | `RELAY_BASE_URL` | 服务商的 OpenAI 兼容地址，例如 `https://relay.example/v1` |
| 中转站 | `UPSTREAM_RELAY`（Secret） | 同一个中转站发给你的 API Key |
| 中转站（可选） | `RELAY_MODEL_IDS` | 上游模型 ID，以逗号或换行分隔，例如 `model-a,model-b` |

有目录的中转站通常只需配置 Base URL 和 Secret。服务端读取其 `GET /models`，对话请求发送至 `POST /chat/completions`。没有目录接口，或者只想启用部分模型时，填写 `RELAY_MODEL_IDS`。更多中转站可以各用一个 Secret，并通过 `PROVIDERS_JSON` 添加完整聊天地址、模型 ID 和兼容协议。以中转站实际开放的端点和能力为准。

在「设置 → 模型服务 → 本机 API 配置」中，官方预设已有接口地址。自定义中转需要填写 HTTPS API 地址与密钥，再选择 Chat Completions 或 Responses。点击「连接并使用」会在未选模型时读取模型目录并选中一个聊天模型。也可点「读取模型列表」后从下拉框切换。接口未提供目录时，在「高级选项」手动填入模型 ID。支持跨域的 OpenAI 兼容中转可使用浏览器直连。中转需要经站点转发时，在 Pages 的 Production 环境将可信中转的 HTTPS 来源填入 `DEVICE_API_ALLOWED_ORIGINS`，以逗号隔开，例如 `https://relay-one.example,https://relay-two.example`。设置生效后，在对应的本机配置勾选「经站点转发」。配置里的 API Key 保存在使用它的设备上。

AMD 模型 ID 自动取自官方目录。国际版跳过明确标记为非免费的模型，入门点数有有效期。中国区模型走免费试用的每日点数额度，目录中的 `free` 表示调用是否消耗零点。聊天模型出现在对话模型下拉框。AMD 的 MinerU 文档识别、OmniVoice 语音合成、Clef、d3 和 d3-flash 的是非判断由「工具 → AMD 工具」按目录展示。中国区服务用于个人开发与测试，服务条款说明会记录请求与输出，请勿提交隐私或保密材料。

NVIDIA 读取 `https://integrate.api.nvidia.com/v1/models`。聊天下拉框使用该目录的模型 ID。「工具 → NVIDIA 工具」提供内容分类和嵌入向量 JSON 下载。部分多模态模型支持上传图片。上游试用端点返回 404 的目录条目和需单独申请的视频检测入口在 NVIDIA 工具内显示单独的状态。开发试用可能限流，公开目录也可能比该 API 的目录更广。

中转站会处理发给它的会话内容和附件。页面与模型 API 均需站点登录，浏览器接收服务商名称、状态和模型 ID。服务商的 API Key 仅保存在生产环境的 Secrets 中。

## 通用联网搜索

私人对话默认使用公开来源。时效性问题自动检索，其他问题可手动开启「智能搜索」。后端按主题查询已接入的官方 RSS、公开 GitHub 仓库发行记录、新闻索引和论文数据库，并把可核对的来源交给模型。检索只使用当前问题，官方订阅源在同一 Worker 实例内缓存三分钟。没有足够资料时，会显示提示。

如需扩大网页检索覆盖范围，可在 Pages 的 Production 环境添加 `SEARCH_SEARXNG_URL`，指向启用了 JSON 格式的自有或受信 SearXNG 实例。公开来源找不到资料时，仅在同时配置 `SEARCH_ALLOW_TAVILY_FALLBACK=true` 和 `TAVILY_API_KEY` 的情况下才使用 Tavily 补查。

Tavily 每次只接收当前一条消息的检索文字。能识别发布方时，先在官网和官方文档中搜索，找不到结果再查询全网，最多提供 5 条带链接的参考资料。没有官方依据时，回复会提示无法从官方资料确认。可在问句中写 `site:developers.cloudflare.com` 限定域名。免费方案的额度见 [Tavily 官方说明](https://docs.tavily.com/documentation/api-credits)。

## 对话附件

选择常用的回答模型后，可直接附加图片、PDF 或受支持的文本文件。没有原生 PDF 能力时，浏览器先读取 PDF 的文字和页码。没有文字层的页面转为图片。所选模型没有识图能力时，站点只把相应图片发给已配置的 AMD 或 NVIDIA 识图模型，再把识图结果交给所选模型回答。浏览器解析 PDF 每个最多 8 MB、100 页和 6 万字符，每条消息合计最多 10 张图片或扫描页。

## MinerU PDF 识别

在 Cloudflare Pages 的 Production 环境添加 Secret `MINERU_API_KEY` 后重新部署。在聊天页的「工具 → MinerU PDF 识别」上传 PDF。网站单文件上限为 32 MB，MinerU 会识别文字、公式和表格，并生成 Markdown、TeX、结构化 JSON 及包含原始资源的完整 ZIP。含插图的文档可下载 ZIP 后保留资源目录。

## 在 Cloudflare 发布

1. 在原有 `sqrs` Pages 项目所在账户创建 D1 数据库（例如 `sqrs-study`），执行 `source/study/migrations/0001_study.sql`、`source/study/migrations/0002_chat_sessions.sql` 和 `source/study/migrations/0003_cloud_chat_history.sql`。可在 D1 控制台运行 SQL，或用 CLI 执行：

   ```bash
   npx wrangler@4.163.0 d1 execute sqrs-study --remote --file=study/migrations/0001_study.sql
   npx wrangler@4.163.0 d1 execute sqrs-study --remote --file=study/migrations/0002_chat_sessions.sql
   npx wrangler@4.163.0 d1 execute sqrs-study --remote --file=study/migrations/0003_cloud_chat_history.sql
   ```

2. 在现有 Pages 项目的 **Settings → Bindings**，把上述数据库绑定为 `STUDY_DB`。在 **Variables and Secrets** 分别新增 `STUDY_ADMIN_TOKEN` 和 `CHAT_LOGIN_TOKEN`，各用一个独立的随机密钥。示例生成命令：

   ```bash
   node -p "require('node:crypto').randomBytes(32).toString('base64url')"
   ```

3. 原项目若使用 Cloudflare 直接上传，准备好账号、数据库绑定和密钥后，可在 Windows 的 `source` 目录双击 `deploy-sqrs.cmd`。也可解压外层交付包，再把内层的 `sqrs-pages.zip` 上传到原 `sqrs` 项目的新部署。使用 Git 集成时，先将源码合入该项目生产仓库，构建命令设为 `pnpm build:study`，输出目录设为 `dist-study`。本发布包来自线上公开文件。若原项目另有未出现在首页的路由、文件或 Worker 逻辑，请先把那些资源合进构建产物。
4. 发布后检查公开书房与后台。用新浏览器打开 `/chat/`，确认需要登录，再验证模型列表和退出。配置六家原生模型时只需添加对应的 `UPSTREAM_…` Secret。需要自定义模型时再填写 `PROVIDERS_JSON`。
5. 旧版个别浏览器中的札记不会自动发布。已有旧版 JSON 导出可从后台导入。若未导出，可在原浏览器打开后台，点击「读取旧版浏览器数据」，检查内容后再发布。点击读取和导入时，内容仅在当前后台草稿里。



## 发布 Android 安装包

公开下载页为 `https://sqrs.pages.dev/android/`。现有 APK 联网打开「设置 → 关于」可检查最新安装包版本。用户在浏览器下载，再通过 Android 系统确认安装。

1. 使用 `android/build.sh` 和原发布签名生成 APK。包名保持 `com.sqrs.chat`，同时提高 `versionCode`、`versionName`，并同步 Android WebView 的 `SQRSAndroid/` 版本标记。
2. 用 `apksigner verify --print-certs` 检查签名。当前 APK 的签名证书 SHA-256 为 `f9aee5e7d6fb337bd00d052067f4cd05e8f24354aa07b93621b3c70dfba506e1`。将新包命名为 `SQRS-Chat-Android-<versionName>.apk` 放入 `android/releases/`，更新 `current.json` 的版本和 APK 的 SHA-256。已发布版本对应的安装包使用长期缓存，更新时请用新的版本路径。
3. 重新构建并发布 `dist-study/`。构建会校验 APK 哈希并更新下载页和 `/android/latest.json`。发布后核对下载文件的 SHA-256，再在旧版 APK 里验证「检查更新」和覆盖安装。

## GitHub 推送后自动发布

在仓库的 **Settings → Secrets and variables → Actions** 中添加 `CLOUDFLARE_API_TOKEN`，值为具有 **Cloudflare Pages → Edit** 权限的发布令牌。工作流已配置 `sqrs` 所在的 Cloudflare 账号。

每次推送到 `automatic-attachment-reading`，GitHub Actions 会检查类型、运行 lint、构建站点并通过 Wrangler 上传到原项目的生产分支。可在 Actions 的 **Deploy sqrs to Cloudflare Pages** 查看发布和正式站验证结果。首次添加令牌后，推送一次到该分支即可触发。

## 重新构建

在 `source` 目录用 Node.js 22.12+ 与 pnpm 执行：

```bash
pnpm install --frozen-lockfile
pnpm type
pnpm lint
pnpm build:study
```

## 查看请求量和发布次数

用现有发布环境的 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN` 运行 `node scripts/sqrs-usage.mjs`。如果发布令牌无法读取 Analytics，为同一账户配置有 **Account Analytics → Read** 权限的 `CLOUDFLARE_ANALYTICS_TOKEN`。令牌由环境变量传入。

报告从当天 UTC 00:00（北京时间 08:00）开始，分别显示生产部署次数、`sqrs` 生产 Functions 请求数及账户 Workers 请求数。错误率按 Cloudflare 的调用错误计算。业务接口返回的 HTTP 4xx 或 5xx 需要按接口检查。Analytics 没有提供数据时显示 `null`。也可在 Cloudflare 的 **Workers & Pages → sqrs → Functions Metrics** 查看趋势。

界面小改动可合在一次发布中。影响登录、发送和数据的修复按实际影响及时发布。
