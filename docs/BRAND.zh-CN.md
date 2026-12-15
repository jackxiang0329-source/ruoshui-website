# 弱水百宝箱 · 品牌与目录映射

**中文品牌：弱水百宝箱；英文：RUOSHUI TOOLBOX；标语：万千工具，一站即达。**

RHMath 是数学科研专业子品牌，不是整个网站或模型的名称。对外品牌升级不改变已有技术标识、用户数据及部署目标。

## 统一入口

| 栏目 | 对外名称 | 兼容路径 |
| --- | --- | --- |
| 首页 | 弱水百宝箱 | / |
| 数学 | RHMath | /open-math.html、/latex.html#rhMathConsole |
| 教育 | 弱水学堂 | /exam/、/exam-live/、/exam-ai/ |
| 科研 | 弱水科研 | /research-hub.html、/research-projects.html、/research-compute.html |
| 文档 | 弱水文档 | /latex.html |
| 排版 | 弱水排版 | /toolbox/（Markdown Nice 完整编辑器待验收） |
| 媒体 | 弱水媒体 | /toolbox/media-local.html、/toolbox/media-subtitles.html |
| 网络 | 弱水网络 | /network-lab.html |
| 采集 | 弱水采集 | /pdf-collector/ |
| 通用工具 | 弱水工具 | /toolbox/ |

## 文件和目录

- 唯一品牌配置：cloudflare-rh/public/ruoshui-brand.json。
- 首页、响应式样式、Logo、旧首页链接兼容：同目录 index.html、ruoshui-home.css、ruoshui-logo.svg、ruoshui-home.js。
- PWA 标识：site.webmanifest；保留原站点 scope 与 start_url。
- 数学子频道路由：open-math-pages.js；旧根路径的问题参数、历史哈希链接由首页兼容模块转入数学频道。
- 科研目录：scripts/rhmath-research-hub.mjs 与生成的 research-hub.html 同步维护。
- 专业工作台与工具子目录继续保留原始路径、模块 ID 和文件格式。新增品牌资源不替换数学数据或改变工具执行方式。
- 根目录 README.md、现有版本索引、需求文档、部署手册均链接本规则；历史 RHMath 文档文件名保留，避免已有链接失效。
- 云端 Cloudflare Pages 项目 rhmath、域名 rhmath.pages.dev、仓库 ruoshui-website、源码目录 cloudflare-rh/、产物目录 dist-rh/ 保持不变。原 API、D1、R2 绑定、密钥、模型、书房 sqrs 与私人对话站不参与改名。
- 发布清单 open-math-release.json 路径不变，homepage 值为 ruoshui-toolbox；构建、发布身份与线上验收同步使用这一值。

## 验收与持续维护

执行 node scripts/test-ruoshui-brand.mjs、node scripts/rh-deploy-identity.mjs --self-test，再运行原统一构建 node scripts/build-rh.mjs。品牌测试校验名称、分类、静态入口、旧深链接、配置、文档和部署门禁。新首页搜索目前覆盖首页快捷入口，完整目录与工具箱各自保留检索，不宣称所有专业算法已经整合成单一索引。

以主分支及实际 CI 为准，源码合并不代表生产上线或所有运行时功能均通过验收。历史版本、第三方许可证、下载工具文件名与旧项目路径不做机械替换。

## 短域名迁移

首选 `rsbox.pages.dev`（RS + Box），项目候选 `rsbox`。尚未确认可注册或完成部署；生产地址仍是 `rhmath.pages.dev`。Cloudflare Pages 不支持直接重命名现有 pages.dev 子域名，参见 https://developers.cloudflare.com/pages/platform/known-issues/ 。

迁移须先在同一授权账户确认名称及项目可用性，创建独立候选项目，核对同一提交、全部实际绑定与密钥配置、D1/R2、限流、跨站精确来源、认证与回调、CSP、PWA、旧深链接和完整浏览器验收。不同 origin 的 localStorage、IndexedDB、Cookie 和 Service Worker 不会自动迁移；应保留旧站供用户导出备份，采用明确授权的迁移流程。验收成功后才切换主站域名与部署、文档、跨站链接；旧域名继续保留并在数据迁移条件满足后按路径和查询参数安全跳转。不得删除原项目，不得无条件迁移数据库或扩大 CORS 白名单，不影响 sqrs 书房与模型。当前仅登记候选，不执行生产切换。

## 用户中心

统一入口 `/account-center.html`，首页导航链接；复用品牌 Logo、主题与响应式布局。当前仅会话查询及退出，未开放注册、登录或云同步；安全配置及上线条件见 [数据库与安全规范](RUOSHUI-SECURITY.zh-CN.md)。
