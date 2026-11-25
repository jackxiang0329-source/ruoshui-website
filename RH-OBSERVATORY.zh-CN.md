# 三千弱水 · 黎曼观测站

独立静态学术仪表盘。只发布 dist-rh，不覆盖 sqrs 或 ruoshui-chat。无数据库、无模型 API、无访客登录。

## 推荐部署方式：Cloudflare Pages 原生 Git 集成

GitHub Actions 若无法启动，不必等待其恢复。在 Cloudflare 控制台 Workers & Pages 中新建 Pages 项目，选择连接 GitHub，授权读取本仓库。选择独立项目名称 ruoshui-rh（若名称被占用，另取短名）。

| 设置 | 值 |
| --- | --- |
| Repository | jackxiang0329-source/ruoshui-website |
| Production branch | main |
| Root directory | 仓库根目录 |
| Framework preset | None |
| Build command | node scripts/build-rh.mjs |
| Build output directory | dist-rh |
| Node version | 22 |

如果已有同名项目使用 Direct Upload，不能直接切换部署类型时，在原项目使用下方 Wrangler 方案，或另建 Git 集成项目。不要选择现有 sqrs 项目。只有 Cloudflare 实际返回的生产 URL 才能视为上线地址。

## Windows 直接部署（不依赖 GitHub Actions）

在已有仓库工作目录拉取 main 最新版本，双击 deploy-rh.cmd；需要 Node.js 22+、可用网络和本人 Cloudflare 登录授权。若 Wrangler 询问是否创建项目，只确认 ruoshui-rh。首次授权在浏览器完成。也可手动执行：

```sh
node scripts/build-rh.mjs
npx wrangler@4 login
npx wrangler@4 pages deploy dist-rh --project-name ruoshui-rh --branch main
```

## GitHub Actions 备选

deploy-rh-observatory.yml 需要仓库 Actions 可执行、CLOUDFLARE_API_TOKEN（账户 Cloudflare Pages Edit 权限）与 CLOUDFLARE_ACCOUNT_ID。密钥只放 GitHub Secrets，不进入网页、日志或仓库。旧的执行任务在 runner 启动附近失败，日志没有成功返回；实际原因以 GitHub Actions 页面注释为准。

## 数据与质量控制

- RH Shrink：实时逐提交文本统计、原始版本与当前版本比较；离线使用随站历史数据。
- RH Lean Explorer：CC BY 4.0 的主题与聚类 JSON；主题解释由上游 AI 辅助生成。
- RH proof explorer（MIT）：编译证明项公开索引，保留源码链接；只覆盖索引实际包含的节点，不等同内核检查。
- MIT Sutherland：注明日期的独立验证摘要。
- VerifyTask：全仓库压缩与子集 Token 指标分离；目前 Core 1–13 为已核对的上游快照，实时模型排行仍在原网站。
- tamnd：自然语言证明阅读链接与状态提示；不将未人工检查的草稿标作最终证明。

构建程序下载允许公开获取的 JSON 到 dist-rh/upstream，并生成 manifest.json（来源、时间、哈希、状态）。失败时保留真实随站历史或明确显示不可用，不生成虚构数据；无网络测试使用 node scripts/build-rh.mjs --offline。浏览器实时更新只在页面可见时运行。所有原站署名与许可证应保留。Lean 原始源码不在本项目再发布。

## 上线验收

打开 Cloudflare 显示的生产地址，检查首页、历史曲线、CSV 导出、移动端、明暗主题、证明搜索、聚类分页与缺源提示。访问 /manifest.json 确认各镜像数据是否成功下载。独立编译、验证和自然语言审稿仍需遵循各自来源的原始报告。
