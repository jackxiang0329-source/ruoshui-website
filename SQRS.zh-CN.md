# 三千弱水 · 书房与 AI 对话

目标地址为 https://sqrs.pages.dev/chat/ 。书房首页的「AI 对话」可打开聊天，聊天侧栏的「返回书房」可回到首页。手机安装时先打开 `/chat/`。iPhone 在 Safari 分享菜单选择「添加到主屏幕」，Android 在 Chrome 菜单选择「安装应用」。

## 发布到现有 sqrs 项目

`sqrs-pages.zip` 包含从线上核对的书房首页和它引用的公开资源，以及聊天 App。原书房脚本、数据模块、样式和图标按原文件保留，首页只增加导航链接。若实际项目还有未出现在首页引用中的页面、资源或服务端路由，请用原项目的完整构建目录合并后发布。

1. 如有原始构建目录，或有其他页面、服务端路由，请按下节合并。Cloudflare Pages 每次发布使用完整构建产物。
2. 在 Cloudflare 的 **Workers & Pages → sqrs** 打开现有项目。若是直接上传项目，在 **Create a new deployment** 选择 **Production** 并上传内层 `sqrs-pages.zip`。如果项目采用 Git 自动部署，请将同样的改动合入该项目绑定的仓库和生产分支。
3. 上线后打开 https://sqrs.pages.dev/ ，点击「AI 对话」。访问 https://sqrs.pages.dev/chat/api/health 应返回 `{"ok":true}`。
4. 到 `sqrs` 项目 **Settings → Variables and Secrets** 配置 `APP_ACCESS_TOKEN`、`PROVIDERS_JSON` 及使用的 `UPSTREAM_…` 密钥。打开聊天设置的「模型服务」，使用网关口令连接。可参考 `source/providers.example.json`。DeepSeek 官方 API 可在 App 中单独配置。

## 使用原站构建目录

```bash
cd source
pnpm install --frozen-lockfile
pnpm build --sqrs
node scripts/merge-study.mjs "/path/to/original-pages-output" "../sqrs-production"
```

脚本把原站构建目录复制到 `sqrs-production`，写入聊天资源，再向首页主导航追加链接。已有 Workers 或 Functions 时，应在原入口挂载 Chat 的 `handleApi(request, env, '/chat/')`，仅对 `/chat/api/*` 转发，避免替换原 Worker。把该项目生产分支对应的完整构建目录发布到原项目。

书房本地数据和聊天数据各有自己的存储键。这个部署使用原书房网址，收藏、资料链接和札记可继续在原浏览器打开。旧临时 Workers 网址上的聊天记录可通过 App 中的历史导出和导入搬到新地址。
