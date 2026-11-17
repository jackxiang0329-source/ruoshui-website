# 三千弱水 · 对话

基于 DeepSeek 官方 `chat-demo v0.1.1`（MIT）改造。前端保留历史导入、会话分支、Markdown、KaTeX 和 Mermaid。Cloudflare 网关支持管理员配置的 OpenAI Chat Completions 与 Anthropic Messages 接口，供同一界面切换模型。

## Cloudflare Pages

1. 解压外层发布包。在 Cloudflare「Workers & Pages」中创建独立的 Pages 项目，选「Direct Upload / Drag and drop」，将里面的 `cloudflare-pages.zip` 直接上传。该 ZIP 已包含 `_worker.js` 和 PWA 文件。项目名可取 `ruoshui-chat`。成功后用控制台显示的地址。
2. 到项目「Settings → Variables and Secrets」，选择 Production 环境，添加以下值。API Key 和应用口令都使用 Secret 类型。
3. 配置环境变量后创建一次新部署，再访问自己的网址。在「设置 → 模型服务」输入应用口令并连接。出现模型后，在输入框上方切换。

| 名称 | 填入内容 |
| --- | --- |
| `APP_ACCESS_TOKEN` | 自己生成的随机口令，至少 16 字符。用于打开网页中的模型网关。 |
| `PROVIDERS_JSON` | `source/providers.example.json` 中的 JSON 数组。保留要用的模型，替换示例中的端点和模型 ID。 |
| `UPSTREAM_OPENROUTER` | OpenRouter API Key。使用示例中的 OpenRouter 路线时设置。 |
| `UPSTREAM_CUSTOM` | 自己的 Chat Completions API Key。使用示例中的自定义路线时设置。 |
| `UPSTREAM_ANTHROPIC` | Anthropic API Key。使用示例中的 Claude 路线时设置。 |

如果认领的是临时 **Workers** 预览，在认领后的 Worker「Settings → Variables and Secrets」添加相同变量并部署变更即可。该路径使用 Worker 自己的 `workers.dev` 地址。Pages 部署使用独立的 `pages.dev` 地址。

应用口令可用 Node.js 生成：

```bash
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

### 配置模型

- `id` 是应用自己的固定标识，`label` 是选择菜单里的名字，`model` 是上游要求的模型 ID。
- `endpoint` 填完整 HTTPS 接口。OpenAI 兼容服务通常以 `/chat/completions` 结尾，Anthropic 兼容服务以 `/messages` 结尾。`keyEnv` 指向存放该密钥的 `UPSTREAM_…` Secret。
- `images`、`pdf`、`thinking` 和 `search` 按上游能力设置。OpenRouter 可将 `thinking`、`search`、`pdf` 设为 `openrouter`，图像支持则显式设为 `true`。官方 DeepSeek 直连在 App 内填写自己的 Key。
- 给主模型设置 `fallbackId` 并在 App 设置中启用备用模型。收到 HTTP 429 或 503 且备用模型支持当前请求的附件和联网功能时，网关会在回复开始前尝试一次备用模型。
- 第三方路线的附件支持 PDF、PNG、JPEG、GIF 和 WebP，由模型配置决定。每条消息最多 10 个文件，请求附件合计最多 8 MB。OpenRouter 路线支持联网搜索和读网页，引用是否显示取决于上游是否返回引用数据。独立的录音转写入口沿用 DeepSeek 语音 API，第三方路线也可用系统键盘听写。回复朗读可使用设备语音。

## 安装到手机

- iPhone 用 Safari 打开部署地址，从分享菜单点「添加到主屏幕」。
- Android 用 Chrome 打开部署地址，从菜单点「安装应用」或「添加到主屏幕」。App 的「设置 → 模型服务」也提供安装入口。
- 安装后可以从主屏幕独立打开。首次加载成功后，离线可以打开缓存的应用界面和浏览本地历史。聊天请求需要联网。聊天记录按设备、浏览器和网址保存，需要迁移时用设置里的 ZIP 导出和导入。

## 从源码重新部署

需要 Node.js 22.12+ 和 pnpm。Windows 用户也可在 `source` 里双击 `deploy-cloudflare.cmd`，脚本会构建并停在 Wrangler 的项目选择和部署流程。

```bash
pnpm install --frozen-lockfile
pnpm type
pnpm lint
pnpm build
npx wrangler@4.163.0 login
npx wrangler@4.163.0 pages deploy dist
```

手动上传时用 `dist` 中的内容。先访问 `/api/health`，应返回 `{"ok":true}`。配置口令和模型后，在 App 中连接并发送消息。免费托管与各家模型 API 的账单分别计算。

## 上游

DeepSeek chat-demo v0.1.1，https://github.com/deepseek-ai/chat-demo 。MIT 原始许可证见 `LICENSE`。
