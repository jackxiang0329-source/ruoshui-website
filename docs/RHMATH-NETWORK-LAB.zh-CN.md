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

## 进阶测量与报告

快速模式保留低流量检测；进阶模式使用固定白名单的逐级载荷（64 KiB 至 4 MiB 下载、64 KiB 至 1 MiB 上传），提供 HTTP P95 延迟、相邻有效样本抖动、传输期间并发 HTTP 延迟以及分档速率。采用有效大样本 75 分位作为速率估计，不等于链路上限。单轮进阶传输约 11.6 MiB。仍不提供真实 IP 包丢包率。Cloudflare 最新测量接口要求授权令牌，暂不直接调用；真实 UDP 丢包需要管理员配置 TURN。参考 https://developers.cloudflare.com/network-quality/reference/measurement-endpoints/ 与 https://github.com/cloudflare/speedtest 。

同族出口比较要求至少两个有效同族样本；IPv4 与 IPv6 单样本不能宣称一致。DNS 结果去重并识别上游错误；情报字段缺失与 false 分开。导出脱敏 Markdown / JSON；打印完整结果含 IP，界面明确提示。全部仍在单页，不自动保存。

## 多源探测、可视化与生产保护

IP.SB 官方文档 https://ip.sb/api/ 提供跨域 IPv4/IPv6 专用接口及调用者 GeoIP；增加三个浏览器探测点，用户授权后执行。仅在 IP 完全相同时与 Cloudflare 国家及 ASN 比较；不同出口不判断归属冲突。所有外部探测结束后再测速，避免流量互相竞争。进阶测速逐步绘制实际样本，不以零代替失败。报告 schema 3 采用明确字段白名单和状态枚举，禁止原始 IP、组织、第三方错误及浏览器指纹进入 JSON。

Cloudflare Workers 限流适配：NETWORK_LAB_TRANSFER_LIMITER（建议 20 次/60 秒/IP），NETWORK_LAB_REQUEST_LIMITER（建议 100 次/60 秒/IP），NETWORK_LAB_LIMITER（情报，建议 3 次/60 秒/IP）。绑定一旦设置，异常或缺失客户端 IP 时拒绝；未绑定时基础检测保持兼容，IP 情报仍拒绝调用。Pages 生产项目需通过支持的绑定或 WAF 独立配置限流；代码不等于已开启。限流为边缘近似，仍需配置总流量告警。参考 https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ 。

## 历史比较与测量可靠性

所有对比仍在同一网页。默认不写入 localStorage / IndexedDB；当前、上一轮及手动基准只保存在内存，刷新丢失。支持选择当前或上一轮作为基准，也可导入不超过 128 KiB 的 schema 2/3 JSON；导入经字段白名单二次脱敏，不执行原始内容。不同模式不计算速度、延迟差值。CSV 导出只有固定指标名和数值，不含 IP 或原始错误。

浏览器 JSON/文本响应上限为 128 KiB，下载按档位流式计数并校验实际字节数，不将未获取结果写成零。负载延迟只统计在传输完成之前结束的并发 HTTP 请求，避免把传输结束后的观测当作持续负载。HTTP 请求失败率与真实 IP 丢包严格分离。新增导入、对比、CSV、响应大小与隐私回归；真实 Chromium 运行仍以 CI 结果为准。

## RDAP 官方登记查询

遵循 RFC 9224 的 IANA IPv4/IPv6 注册表最长前缀发现、RFC 9083 网络对象范围验证；仅允许五个已知 RIR HTTPS 基址及同一 IP 的严格重定向。独立授权勾选、专用 NETWORK_LAB_RDAP_LIMITER 限流绑定（建议 3 次/60 秒/IP），缺少绑定时不外联。不支持用户提供任意 IP 或 URL，不返回联系人、电子邮件、原始实体等。登记国别与实际出口位置、网络信誉分别理解，登记明细不进入脱敏报告。来源：https://www.rfc-editor.org/rfc/rfc9224.html ，https://www.rfc-editor.org/rfc/rfc9083.html ，https://data.iana.org/rdap/ipv4.json ，https://data.iana.org/rdap/ipv6.json 。

## 诊断提示与长图

依据脱敏结果生成确定性诊断提示（不是账号风险判断）；负载延迟差超过 100 ms 仅为提示阈值，不是通用合格标准。PNG 长图使用本地 Canvas 绘制，仅使用报告白名单字段，不调用外部图片或上传数据，不包含 IP、组织、RDAP 联系人和原始情报。已将 PNG 文件头验证与提示内容加入 Chromium 脚本；需以 CI 运行结果为准。

## 发布保护与外部连通性摘要

`NETWORK_LAB_REQUIRE_LIMITS=1` 启用严格模式：缺少相应限流绑定时拒绝传输与 ping，基础 info 仍可返回配置状态。默认兼容现有 Pages 安装；未检测到绑定不代表存在 WAF。生产管理员必须核对 Pages 支持的限流配置，或使用经授权的 Worker 服务绑定与 WAF；不能将 Workers 配置视为 Pages 已部署。Cloudflare 原生限流按位置近似计数，不提供跨位置严格额度。上传总读取时限 8 秒，超时 HTTP 408；客户端上传使用随机载荷，降低可压缩零数据造成的偏差。原有七个外部探测点新增实际 HTTP 完整请求耗时和成功/尝试计数，无新增外部请求。报告 schema 3 向后兼容，新增字段仅限耗时与地址族，不含原始地址。官方资料：https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ 、https://developers.cloudflare.com/pages/functions/bindings/ 。

## 失败分类和授权路径验收

固定探测失败分类：超时、429 限流、503 暂不可用、其他 HTTP 错误、网络或 CORS（浏览器无法可靠区分）、格式异常、载荷异常、地址族不匹配及未知。UI 显示固定标签；报告仅保存白名单状态，不保存上游错误文本。下载/上传样本保留失败原因；旧 schema 3 报告缺字段时兼容为空。Chromium 测试扩展到 320px，加入七个外部探测点的确定性固定响应、错误地址族、429、DNS 响应、进阶测速 503、脱敏断言。第三方响应是测试夹具，不代表实际外网验收；WebRTC 真实 STUN 仍需另行验证。
