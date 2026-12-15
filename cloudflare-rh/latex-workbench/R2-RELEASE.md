# 统一 BusyTeX 固定资源安装与上线边界

本流程仅安装固定版本 `texlyre-busytex-assets-v1.4.1-rhmath-zh-v1` 的 15 个对象（854860625 字节）。安装不等于 Pages 上线，不改变现有生产绑定或默认编译器。

## 前置条件

由仓库管理员在 GitHub 配置专用 Environment `rhmath-r2-release`，限制为 main，启用必要审核；若环境未受保护，不应运行安装。环境变量 `RHMATH_R2_ACCOUNT`、`RHMATH_R2_BUCKET` 指向已存在的专用 R2 桶。环境 Secrets `RHMATH_R2_ACCESS_KEY`、`RHMATH_R2_SECRET_KEY` 使用仅该桶对象读写的 S3 兼容凭据。不得将密钥放入提交、输入框、命令行参数或日志；本流程不创建桶、不授予权限。

## 手动安装

候选通过审查并合入 main 后，在 Actions 的 RHMath Chinese local WASM overlay candidate 工作流选择 main，显式设置 install_r2=true，并填写 confirmation 为固定版本、冒号、实际已配置桶名组成的字符串。普通 PR、push、默认手动运行均不写 R2。

无凭据候选任务必须完成真实 Xe/Lua 中文书籍、主站三引擎联调、固定资源摘要与安装器回归后，才上传临时完整资源（约 855 MB，保留 1 天）。独立环境任务只下载本次运行产物，核对 checkout SHA、目标、确认值，重新从仓库固定清单计算全部资源摘要，然后仅在最后一步注入专用凭据执行安装。若审批超过产物保留期，重新运行验收；不使用其他运行的产物替代。

安装器对已存在对象完整读回，不覆盖异物；仅条件创建缺失对象，写入后逐字节读回；全部安装结束后再次对完整15对象集合执行 GET 与摘要核验。中途失败保留已验证对象，可重试同一版本，不删除或改写已有内容。该阶段不发送用户稿件。

独立只读核验：在受信环境持有该固定版本的本地完整资源及专用桶只读凭据时，使用相同明确版本与桶确认，执行 `python scripts/install-rh-unified-r2.py <固定资源目录> --verify-remote`。此模式仅 GET，不创建、覆盖、删除或激活对象；缺失、长度、类型、元数据或摘要不符均失败。未来切换或回滚前须独立验证对应版本完整资源；当前工具只接受仓库现行固定版本，不能验证或安装1 GiB实验版本，也不能自动回滚 Pages。

## 后续上线（独立审批）

确认 15 个对象全部实际读回通过后，才考虑将现有 Pages 项目的 RHMATH_BUSYTEXT_ASSETS 绑定指向该专用桶，并设置 RHMATH_BUSYTEXT_RELEASE 为固定版本。候选同源环境须实际执行：

```sh
node scripts/verify-rh-unified-remote.mjs https://rhmath.pages.dev
```

该命令的地址示例为正式站；正式站未配置时预期失败。预览环境使用其明确的 HTTPS origin，并核对全部字节。静态桥接必须使用对应候选验收产物，重新核对 installation.json 与全部文件，并通过全站构建及浏览器验收。现有生产部署仍受原有硬门禁约束；不得用 R2 安装成功替代浏览器验收或擅自切换默认内核。

当前此流程为候选实现，尚无实际 R2 安装、环境配置或生产部署证据。

## 1 GiB 独立预览入口（候选源码，非生产授权）

预览部署须独立核对实际桶名、环境、账号及绑定，不能以 JavaScript 对象引用不等代替桶身份核对。Worker 使用明确的 HTTPS 预览 origin（例如 https://abc123.rhmath.pages.dev）、RHMATH_BUSYTEXT_PREVIEW_ORIGIN、RHMATH_BUSYTEXT_PREVIEW_RELEASE（固定实验版本 texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity1g-exp-v1）以及 RHMATH_BUSYTEXT_PREVIEW_ASSETS 独立绑定。现有正式域名与其他 origin 仍使用原固定资源入口；匹配预览 origin 但错误版本或缺少绑定时不回退。

在已经独立完成资源交付和预览配置的环境，访问该 origin 的 /latex.html?rhmath-runtime=capacity1g 并明确勾选 BusyTeX（或使用已验收的预览默认构建），前端会话和 iframe 必须一致确认固定实验版本后才传递原稿。版本选择在页面加载时固定，切换须重新导航，避免跨版本复用当前页面 PDF 缓存。旧清单、错误版本和混合结果均拒绝。不带参数的原有页面保留旧协议。不得将该示例域名当作已存在部署。

此改动尚未提供实验资源的远程安装授权或预览部署流程；现有安装器仍只接受原固定版本，真实预览桶交付及全字节读回、浏览器完整验证必须另行完成。

## 预览独立安装器（候选实现）

`scripts/install-rh-capacity-preview-r2.py` 从完整15资源目录、固定内核原始保留产物、真实九轮浏览器 result.json、实际 checkout 与 workflow run 重算资源计划；默认仅本地核验，使用 `--output <新JSON文件>` 独立写出，不覆盖现有文件。CI 无凭据执行完整计划验证。任何远程模式必须由受信环境独立核对 CI 成功、产物来源及审批值（不能以自生成报告作为批准）。

只读 `--verify-remote` 与条件安装 `--apply` 互斥。独立环境提供 RHMATH_PREVIEW_R2_ACCOUNT、RHMATH_PREVIEW_R2_BUCKET、RHMATH_PREVIEW_R2_ACCESS_KEY、RHMATH_PREVIEW_R2_SECRET_KEY、现行 RHMATH_R2_BUCKET（必须不同名）、RHMATH_BUSYTEXT_PREVIEW_ORIGIN、RHMATH_PREVIEW_R2_APPROVED_REPORT_SHA256、RHMATH_PREVIEW_R2_APPROVED_CHECKOUT、RHMATH_PREVIEW_R2_APPROVED_RUN，以及 RHMATH_PREVIEW_R2_CONFIRM（预览版本:桶:origin）。写入还须 RHMATH_PREVIEW_R2_ALLOW_WRITE=1。审批变量由受保护环境管理员核对，不能由候选报告自动填充。凭据不得写入源码、日志或命令行；必须真实核对不同桶及最小权限。工具不创建桶、不覆盖对象、不变更 Pages 绑定或默认引擎。未执行远程安装或真实预览验收。

## 隔离 TLS 预览浏览器验收

原有九轮回环 HTTP 编译保留，不替代预览版本握手。新增本地自签 TLS 测试：Chromium 将固定虚拟预览域名解析到 127.0.0.1 临时端口，禁止其他 HTTP(S) 及 WebSocket 目标；只从已核验本地 nginx 流式读取真实资源。正向执行 XeLaTeX 桌面、LuaLaTeX 移动端中文六字体 PDF；负向在相同预览入口返回旧固定清单，要求编译失败且不请求内核资源。浏览器仅在此隔离测试忽略自签证书。该测试不是实际 Cloudflare 域名、R2 或公网 TLS 验收；不更改任何远程配置。

## 完整候选资源移交（待新版 CI 验证）

成功完成九轮回环实编、完整安装计划和隔离 HTTPS 双引擎/错误版本拒绝后，工作流额外输出 `capacity-preview-handoff-not-release`（7日保留）。包含 runtime/（15项真实资源）、pair/（固定内核及保留收据）、evidence/（原始九轮、验收收据、安装计划、TLS报告）、bridge/（真实构建桥接及对应源码）、handoff.json（实际 checkout、run、全部文件长度与SHA-256）。重新移交前从实际字节重算安装计划并与原计划逐字节比较；仅全部通过才上传该成品。原诊断产物仍保留。该产物不具备远程写入授权；受信发布环境必须独立核实 GitHub run 成功及 artifact 身份、重算摘要并经明确审批，禁止直接将 handoff.json 当作签名或启用生产。完整网站仍须在目标提交下构建，并显式传入桥接目录；此产物不是 Pages 全站部署包。

## 远程安装强制绑定完整移交成品

远程模式（`--apply` 与 `--verify-remote`）必须额外提供 `--handoff <已下载的完整移交目录>` 及由受信管理员独立核实的 `RHMATH_PREVIEW_R2_APPROVED_HANDOFF_SHA256`。原 runtime、pair、result.json 参数必须指向该目录内固定路径。连接 R2 前独立重算完整文件清单、九轮凭证、HTTPS 双引擎与旧清单拒绝报告、桥接成品及安装计划；校验失败不创建远程客户端。原审批 checkout/run/report SHA 与桶隔离门禁继续保留。本地计划模式不受影响。该摘要是审批绑定，不是签名，管理员仍须确认 GitHub 成功 run 和 artifact 身份。无远程凭据或审批时不得安装。
