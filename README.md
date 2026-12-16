# 三千弱水 · 独立网站工程

> **品牌迁移（2026-12-09）**：网站对外统一为「弱水百宝箱（RUOSHUI TOOLBOX）」，标语「万千工具，一站即达。」；RHMath 保留为数学科研专业子品牌。新首页 `/`，开放数学 `/open-math.html`，综合目录 `/research-hub.html`。现有 `rhmath.pages.dev`、GitHub 仓库、`cloudflare-rh/`、`dist-rh/`、API、数据库、历史发布包与技术标识保持兼容。参见 [品牌与目录映射](docs/BRAND.zh-CN.md)。源码整合不等于生产上线；以下旧名称和历史测试按原版本理解。

> **当前版本同步（2026-12-06）**：2026-12-06 源码基线 `1c2217e`，PR #2、#3、#4 已合并。统一目录 `/research-hub.html`，一体化工作台 `/latex.html`：科研计算、专业数学、AI 与 Office、LaTeX、文献证据、测量六模块同页；90 项浏览器计算、162 项专业算法、13 学科、40 套流程、25 个开放数学登记页面。保留独立入口与开放数学/Lean，跨模块项目数据和模型配置尚未完全统一。 最新 main 独立科研回归通过；主站构建因全平台搜索排序断言失败而阻断，原生编译 SyncTeX 查询验收失败；最新部署在构建阶段失败，此前部署明确缺少 `CLOUDFLARE_API_TOKEN`。候选 XeLaTeX 修复仍在诊断分支。源码合并不代表完整验收或生产发布成功。 三站部署仍独立，不合并 sqrs 书房或私人 AI 账户数据库。v3.3.0 ZIP 为历史发布包，不含全部最新源码。 详见[统一版本与验收索引](docs/RHMATH-CURRENT.zh-CN.md)。以下历史测试按原验证对象理解。

个人学习、AI 对话与数学难题研究的独立网站工程。

| 站点 | 功能 | 地址 |
| --- | --- | --- |
| 三千弱水书房 | 公开书目、资料链接、阅读札记、站长后台 | [sqrs.pages.dev](https://sqrs.pages.dev/) |
| 私人 AI 对话 | 多模型、历史同步、附件、联网、LaTeX 与 PDF 导出 | [sqrs.pages.dev/chat/](https://sqrs.pages.dev/chat/) |
| 弱水百宝箱（RHMath 数学科研频道） | 数学、科研、教育、文档、通用工具、媒体、网络诊断、PDF 采集 | [rhmath.pages.dev](https://rhmath.pages.dev/) |

数学爱好者交流群：**1098718508**。

## 快速入口

- [GameAnything 游戏创作工作台](cloudflare-rh/public/gameanything.html)：本机任务书、知识闯关、多结局互动剧情及 2D 迷宫可视化编辑、固定中文指令生成、可复现种子和自动通关、路径检查、试玩与离线 HTML 导出，以及 [AetherLabsAI 上游](https://github.com/AetherLabsAI/GameAnything) 运行指引；新增 [AI 游戏创作](cloudflare-rh/public/gameanything-ai.html) 源码，复用共享非密钥模型配置与四协议请求模块，支持已验证版本的 AI 修改、失败保留、草稿修复、本地编辑、单步撤销和经授权的图片及短视频三帧采样参考创作、本机工程中心与多版本存档（无云同步）；另提供官方 AetherLabsAI/GameAnything 本机空工程交接清单与 Python 交接器及本地执行回执（核对上游 c93f7c0，用户显式执行；回执 SHA-256 仅核对清单对应关系，非构建证明；不自动构建或发送素材）。另有官方 status show --json 只读验收面板、试玩反馈任务书、本地录像时间点批注和跨版本需求差异比较（不上网、不判定构建成功）。不含云端游戏执行器，真实模型连接仍待验收。

- [当前源码版本与验收索引](docs/RHMATH-CURRENT.zh-CN.md) · [全功能目录](https://rhmath.pages.dev/research-hub.html) · [一体化工作台](https://rhmath.pages.dev/latex.html)（目标上线地址，最新部署未确认）。

- [RHMath 综合智能工作平台开发需求](docs/RHMATH-REQUIREMENTS.zh-CN.md)：长期产品目标、P0/P1/P2 优先级、开源复用、实际开发与严格验收规范；每轮 RHMath 迭代以此为准。
- [统一部署与技术手册](docs/DEPLOY.zh-CN.md)：三站部署、Cloudflare 配置、模型接入、D1、工具、历史归档格式与版本说明。
- [历史 v3.3.0 完整部署包](releases/rhmath-local-v3.3.0.zip)（Windows 解压后运行 DEPLOY-RHMATH.cmd）。
- [历史 v3.3.0 Pages 直传包](releases/rhmath-pages-v3.3.0.zip)（上传至既有 rhmath 生产项目）。

## 项目目录

| 路径 | 内容 |
| --- | --- |
| `study/` | 书房、后台、登录资源与 D1 迁移 |
| `src/` | AI 对话、附件、聊天记录与界面 |
| `server/` | Cloudflare 后端、登录和模型接口 |
| `public/` | 对话静态资源 |
| `cloudflare-rh/` | 弱水百宝箱独立源码、后端与科研脚本（兼容目录名） |
| `scripts/` | 构建、部署入口及开发工具配置 |
| `docs/` | 统一技术手册 |
| `releases/` | 只保留当前两个研究站部署包 |
| `.github/` | CI 与部署工作流 |

## 开发与构建

Node.js 22.12+、pnpm。三个站点按各自部署目标独立构建，不互相覆盖。

```sh
pnpm install --frozen-lockfile
pnpm type
pnpm lint
pnpm build:study
```

书房与私人对话产物为 `dist-study/`；独立对话可运行 `pnpm dev`（http://localhost:8090）或 `pnpm build`（产物 `dist/`）。弱水百宝箱运行 `node scripts/build-rh.mjs`（产物 `dist-rh/`）。Windows 源码部署脚本集中在 `scripts/deploy/`：[书房](scripts/deploy/deploy-sqrs.cmd)、[独立对话](scripts/deploy/deploy-cloudflare.cmd)、[数学观测站](scripts/deploy/deploy-rh.cmd)。开发工具配置和模型示例位于 `scripts/config/`；根目录保留包管理、TypeScript 和 Cloudflare 必要配置。生产口令及服务商密钥仅配置于 Cloudflare Secrets，不提交仓库。更多命令与限制见[统一手册](docs/DEPLOY.zh-CN.md)。

## 上游与许可

AI 对话基于 [DeepSeek chat-demo](https://github.com/deepseek-ai/chat-demo) v0.1.1（MIT）改造；[上游演示](https://deepseek-ai.github.io/chat-demo/)。本仓库保留 [MIT 许可证](LICENSE)；第三方依赖遵循各自许可。

RHMath 专业出版复用现有 chat-demo 衍生聊天端：完整回复可通过“RHMath 专业出版”进入 `rhmath.pages.dev/latex.html` 的参考资料区。跨站交接限定 `sqrs.pages.dev` 与 `rhmath.pages.dev` 的精确来源，使用一次性标识和双向确认，仅传输用户明确选择的正文或草稿任务与原始资料，不传 API Key、会话历史。不兼容浏览器可下载 Markdown 后手动导入。交接本身不调用模型，出版及原工程替换仍需授权。 现有聊天输入框及无附件用户消息支持直接出版，将需求填入 RHMath 出版输入框，无需先生成聊天回答；原聊天草稿不清除。草稿可同时交接 PDF、DOCX、XLSX、PPTX、PNG、JPEG、WebP、TXT、Markdown、TeX、Bib、CSV 原件（最多8份、合计20 MiB），也可仅上传资料。附件以浏览器窗口间结构化克隆传递，不使用 URL 或服务端存储，接收后暂存本页并进入原有附件提取与授权流程。文件类型、名称、数量和大小校验不替代内容识别；后续模型资料和视觉额度仍遵守原有限制。接收方不会自动提交模型请求或覆盖已有需求。模型配置和凭据仍不跨站传输；不兼容的浏览器、格式或超限资料请在出版工作台重新选择原件。旧版正文交接继续兼容。

出版工作台回归门禁可单独运行 `node scripts/build-rh-latex.mjs --check-only`，顺序执行原有测试并在首个失败处停止，不进入运行时资源构建或 Cloudflare 部署。完整构建将固定阶段标签写入 CI 步骤摘要（若可用），方便定位失败；不降低部署门禁。

The repository contains an online study room, a private multi-model chat application, and a mathematical research observatory. See the [unified deployment and technical guide](docs/DEPLOY.zh-CN.md) for setup, configuration, and technical details. Historical files remain available in Git.

GameAnything 本机工作台新增第一人称迷宫（`cloudflare-rh/public/gameanything-explore.html`），复用 2D 地图 JSON，Canvas 射线投射、离散转向、碰撞、金币及出口校验、离线 HTML 导出；非通用 3D 引擎，未完成真实浏览器验收。

迷宫数据与显示模式分离：AI 游戏创作和本机可视化地图编辑器均可切换 2D / 第一人称 2.5D 试玩与 HTML 导出；沿用 grid 工程格式与历史版本，不增加模型请求或迁移存档。

新增多层空间探索 `gameanything-voxel.html`：2—4层、每层3—10格、三轴位置与梯子配对、自动通关、等轴投影与离线导出；独立场景格式，不是通用3D或连续物理引擎。

多层空间场景支持分层可视化绘制、配对梯子与空场景初始化，并已接入 AI 结构化生成、历史版本与本机工程存档；旧游戏项目格式无需迁移。

多层空间探索新增可选 WebGL 1 三维透视渲染（固定网格材质、方向光、深度缓冲、相机旋转）；沿用离散碰撞及存档结构，GPU 不可用时回退等轴投影。独立页面可按选定模式导出离线 HTML，真实 GPU 与浏览器尚待验收。

AI 工作台多层空间游戏支持 Canvas/WebGL 选择、离线导出及历史工程恢复。切换视角不调用模型，不改变场景或存档，重新试玩；渲染失败不影响已验证 JSON，替换预览时释放 GPU 资源。

新增连续运动实验场 `gameanything-physics.html`，复用多层地图，60 Hz 固定物理步、全高墙体阻挡、重力及跳跃、落地拾取、配对梯子瞬时切层，WebGL 或文字备用地图。独立试验模式，不改变已有离散通关及 AI 存档；非通用刚体物理引擎。

连续运动模式已共享独立试玩组件，接入 AI 多层空间预览及离线 HTML 导出。支持开始、暂停、继续、重开、页面隐藏暂停和销毁时释放事件/帧/GPU；保留原 JSON 和离散模式，不调用额外模型。真实浏览器尚待验收。

WebGL 三维与连续运动共用程序化刚性分件角色，支持朝向、步行摆臂摆腿、跳跃与通关姿态；离线 HTML 内嵌角色网格生成代码，不加载外部模型。不是蒙皮骨骼动画或通用角色导入系统。

多层空间场景新增可选 materials 元数据及可视化编辑（五类场景颜色、纯色/棋盘/砖纹/条纹、密度1—12）。固定 WebGL 着色器生成纹理，角色不受场景纹理影响；不接受图片、URL或自定义着色器。旧地图保留原色，JSON与离线HTML保留配置，Canvas备用视图保持原配色。

WebGL 场景支持本地 PNG 贴图：2 MiB、单边4096、800万像素上限，浏览器解码后重采样32×32 RGB十六进制像素，原图不保存。贴图随场景JSON和离线HTML交付，AI修订或修复发送完整场景时可能包含像素；不加载URL，不执行外部着色器。保留旧程序化纹理及角色隔离。

可选动态随身点光源及连续模式金币粒子：有界、确定性、随固定物理步更新，最多4组各10颗，0.6秒消失（暂停冻结、重开清空）。材质配置随JSON和离线HTML保存；无实时投影阴影、全局光照或通用粒子编辑器。

多层场景可选角色外观（五类颜色、帽子/背包/头盔及三种预设）；场景 JSON、本机工程与离线 HTML 保留设置。程序化刚性部件，不支持外部模型或蒙皮骨骼；不影响碰撞和通关。

新增静态三维资产检查 `gameanything-assets.html`，仅支持GLB2.0单场景/单节点/单网格/单三角图元、无变换、内嵌BIN、浮点POSITION及可选无符号索引。2 MiB、10000顶点和10000三角面上限。CPU旋转预览及净化几何JSON导出；不加载外部资源，不支持通用glTF、材质、骨骼、动画或角色替换。

游戏资产中心支持本机静态网格、32×32 RGB贴图、角色配置和完整场景材质四类资产，最多12项/每项3版本/100万字符；资产包导入导出、选定版本复制到场景。静态网格暂不可放入关卡。localStorage 不隔离账号、不云同步，容量或冲突时拒绝写入，非跨标签原子锁。

多层场景可放置最多3个轻量装饰模型（单项300顶点/300三角面，合计600三角面），以空地格锚定、Y轴旋转、统一缩放及颜色；模型几何嵌入场景 JSON 与离线HTML，不依赖资产库。仅WebGL显示并继承场景纹理，装饰可穿过，不改变碰撞或通关规则。
支持本地轻量静态玩家模型替换（300顶点/300三角面，统一缩放、朝向偏移、颜色），随玩家移动、转向、跳跃与楼层变化；保持原碰撞体，模型不蒙皮、不播放步行动画。WebGL/连续模式与离线HTML保存独立几何；恢复原程序化角色不删除原资产或配色。

场景模型新增可选 `solid: true` 整格碰撞，默认无碰撞，旧地图无需迁移。离散/连续运动和可达性检查共用有效格规则，跳跃不能越过阻挡；等轴和文字地图显示为墙，WebGL 地格标红棕色。仅整格固定障碍，不是精确网格碰撞或刚体物理。

GLB 受限导入扩展：支持 float NORMAL、float/normalized u8/u16 COLOR_0（RGB或不透明RGBA）、单一不透明 baseColorFactor。净化资产保存法线和RGB，场景及玩家模型使用旋转后的单位法线和基础色×顶点色×编辑颜色；CPU预览按三角面平均色近似显示。金属度/粗糙度仅校验、丢弃，非PBR或色彩管理渲染；仍禁止外部资源、纹理及透明材质。

GLB 增加受限 TEXCOORD_0（0—1，float或normalized u8/u16）和单个内嵌 PNG baseColorTexture 的异步本地导入，32×32 RGB；原图、采样器效果不保留。资产JSON、场景及离线HTML保留UV和像素，模型按顶点最近像素近似取色，再乘基础色、顶点色和编辑色；不是片元级UV纹理采样。CPU预览按三角面平均色。禁止远程图片、JPEG和透明材质。

WebGL 模型贴图升级：含 UV 的独立模型使用插值 UV 及 fragment shader `texture2D`，线性过滤、边缘钳制；不再先乘顶点近似纹理色，也不继承场景纹理。最多4个可见模型独立纹理，按像素内容去重缓存，移除或隐藏时释放；旧无贴图模型与 CPU 预览保留原路径。保留两类离线HTML；非PBR、原始分辨率或真实GPU验收。

实验性本地玩家骨骼格式：最多8节点父先子后，归一化模型枢轴、单轴旋转，双骨骼线性混合权重，idle/walk/jump循环关键帧（每动作24帧、600 tick以内）；CPU蒙皮位置与法线，连续60Hz时钟，离散按步数采样，原碰撞不变。JSON及离线HTML内嵌；并非GLB skin/animation导入，未实现四元数、交叉淡入淡出或GPU蒙皮。

本地骨骼版本2支持单位四元数[x,y,z,w]及最短弧SLERP，版本1保留原角度插值。连续试玩用独立9tick动作过渡（smoothstep，允许中途换动作），暂停冻结姿态，重开归零；离散试玩仍按步数采样。不是GLB原生蒙皮导入。

实验性受限原生GLB蒙皮直接导入玩家：单独无变换网格、单根父先子后纯平移绑定树（最多8关节、逆绑定矩阵须匹配）、JOINTS_0/WEIGHTS_0（每顶点最多2非零权重）、idle/walk/jump LINEAR旋转循环、共用60Hz对齐关键帧，转换为归一化本地V2骨骼，保留已有材质/UV/PNG限制。拒绝任意绑定矩阵、平移缩放动画、CUBICSPLINE、非循环动作及扩展。原始GLB不保存；场景工程保存转换结果。

骨骼CPU蒙皮优化：每个姿态按父先子后预计算3×4仿射矩阵，顶点及法线直接做双权重混合，复杂度由O(V×D)降为O(J+V)（D为骨骼深度、J为关节数、V为顶点数）。`node scripts/test-gameanything-rig-palette.mjs` 对照旧逐层算法；`node scripts/benchmark-gameanything-rig.mjs` 为可选微基准，非帧率或GPU性能测试，不以耗时作为CI门禁。原格式、碰撞及离线运行兼容；尚未增加GPU专用蒙皮。

资产中心升级为IndexedDB事务库（48项/每项3版本/800万字符；独立资产包400万字符），首次初始化复制旧localStorage库，旧键保留且不再同步。读写事务比较完整快照，避免跨标签页覆盖；BroadcastChannel及焦点刷新。禁止静默回退到旧库，数据库不可用或旧存档损坏时提示错误，未删除旧数据。浏览器实际存储配额仍可能更小；无账号隔离或云同步。

AI游戏工程升级独立IndexedDB（32工程/每项5版本/800万字符，独立工程包200万字符），首次读取复制旧localStorage快照，保留旧键；与资产库分开存储。事务内比较旧快照，冲突拒绝覆盖，跨页通知后需重新读取。所有历史版本仍验证；不保存API密钥、不云同步。

资产库整库备份格式 `ruoshui-game-assets-backup/1`，含全部版本；默认合并，完全相同编号跳过，编号冲突拒绝全部写入；整库替换需二次确认。容量校验后通过同一原子事务保存，不上传。

## 弱水媒体

- [视频与音频下载及本地媒体处理](docs/rhmath-media.md)：独立授权 Cobalt 服务，默认未配置即停用；本地媒体、字幕及离线转写候选保持独立验收，不自动发布。
