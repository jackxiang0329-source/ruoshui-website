# 弱水百宝箱 · 弱水网络（RHMath 网络诊断）

> **品牌迁移（2026-12-09）**：网站对外统一为「弱水百宝箱（RUOSHUI TOOLBOX）」，标语「万千工具，一站即达。」；RHMath 保留为数学科研专业子品牌。新首页 `/`，开放数学 `/open-math.html`，综合目录 `/research-hub.html`。现有 `rhmath.pages.dev`、GitHub 仓库、`cloudflare-rh/`、`dist-rh/`、API、数据库、历史发布包与技术标识保持兼容。参见 [品牌与目录映射](BRAND.zh-CN.md)。源码整合不等于生产上线；以下旧名称和历史测试按原版本理解。

入口：/network-lab.html；综合科研中心与工具箱均提供导航。仅网站模块，不涉及模型。

## 功能与隐私

单页整合公网出口、IP 情报、DNS/WebRTC 环境、HTTP 延迟与吞吐量以及多源出口对比。页面加载不启动检测，外部探测、IPNET 情报及 RDAP 查询必须分别勾选授权。检测结果默认仅在网页内存，JSON、CSV、Markdown、PNG 报告使用脱敏数据；打印完整页面可能含 IP，界面明确说明。HTTP 失败率不是 IP 丢包率，未取得结果不代表无风险。

## 部署安全

- 基础 info 使用 Cloudflare 请求上下文，不采用用户提交的任意 IP 或 URL。
- ping 必须配置 NETWORK_LAB_REQUEST_LIMITER，upload/download 必须配置 NETWORK_LAB_TRANSFER_LIMITER。缺少对应绑定时返回 503，页面仅在两个绑定均报告存在时主动测速。此项默认严格，不依赖可被误配置的开启开关。
- IPNET 必须同时配置 NETWORK_LAB_IPNET_KEY 和 NETWORK_LAB_LIMITER；RDAP 必须配置 NETWORK_LAB_RDAP_LIMITER。不得在前端存储密钥。缺少绑定不外联。
- 下载固定白名单 64 KiB 至 4 MiB，上传 64 KiB 至 1 MiB，上传总读取时限 8 秒。限流异常拒绝，不以虚构结果代替失败。
- 绑定存在不代表生产 WAF 已生效；管理员仍须核验 Pages 实际绑定、外部探测条款、全局流量告警及真实移动端表现。

## 验收边界

主站构建运行 test-rhmath-network-core.mjs、test-rhmath-network-gateway.mjs、test-rhmath-network-ui.mjs。独立真实 Node 回归涵盖核心计算、固定载荷、限流、上传超时及模拟 RDAP；界面回归为模拟 DOM/HTTP。生产部署、真实浏览器 CORS、IPv6、STUN、DNS 服务及 IPNET 授权尚未完成验收。

本次从 #79 固定提交 1b635c95c139ddf17036a33a9b9589f420154da9 收敛，保留 #85 报告修复。没有配置生产密钥、资源绑定或修改模型。

## 失败分类与独立浏览器验收
收录 #79 后续固定错误枚举和脱敏字段，保留默认严格限流及页面离开取消机制。独立 Chromium 测试使用本地 API、模拟限流及固定第三方响应；不向外部发送真实出口，不代表真实外网或生产验收。新版 CI 尚待验证。
