# RHMath 网络诊断中心

入口：/network-lab.html；综合科研目录与通用工具箱均提供导航。与模型和私有 AI 站点隔离。

- 基础信息：Cloudflare 请求上下文；不读取代理转发头作为公网地址，不主动保存 IP。
- 外部探测须显式勾选：ipify IPv4/IPv6/双栈、Cloudflare trace、Google STUN。跨域限制、超时、不可用均不视为安全或不连通的证明。
- 小样本测速：5 次 HTTP 请求、固定 1 MiB 下载和 256 KiB 上传，HTTP 往返时间及相邻样本变化；不是 ICMP、真正的丢包率或宽带峰值。公开部署前应在 Cloudflare WAF 对 /api/network-lab/* 配置限流及成本监控。
- 深度 IP 情报可选：需合法授权的 IPNET Key（NETWORK_LAB_IPNET_KEY，Cloudflare Secret）与 NETWORK_LAB_LIMITER 限流绑定，二者缺一不会发起查询。用户必须主动选择情报查询。未启用时显示未检测，风险分不由本站估造。
- DNS 权威探测参考 macvk/dnsleaktest 的公开协议：浏览器发起随机子域名请求并读取 bash.ws 观测结果，尚需真实浏览器验证 CORS、服务可用性及服务条款。失败时显示未确认，不推断无泄露。全部检测结果在同页展示，不再链接四个参考网站。
- 报告仅在浏览器内存，导出不含 IP、归属组织、WebRTC 候选或原始情报；测速和探测仍受服务商日志政策影响。

验证：node --check cloudflare-rh/public/network-lab.js；node scripts/test-rhmath-network-lab.mjs；完整构建 node scripts/build-rh.mjs。实际浏览器 CORS、IPv6、WebRTC、移动端与生产限流须部署后验收。

## 开源设计参考

- MyIP (https://github.com/jason5ng32/MyIP)：AGPL-3.0，仅参考产品架构，未复制代码。
- Cloudflare Speedtest (https://github.com/cloudflare/speedtest)：MIT，参考渐进式测量和负载延迟设计；当前仍使用本站小样本实现，尚未引入官方引擎。
- macvk/dnsleaktest (https://github.com/macvk/dnsleaktest)：MIT，参考公开 DNS 探测协议，独立实现。
- DNSLeakTester (https://github.com/ygbull/DNSLeakTester)、IP Leak Check (https://github.com/ObsisMc/ip-leak-check)、NetCheck (https://github.com/acchuang/netcheck)：参考检测覆盖与失败状态设计，未复制代码。
