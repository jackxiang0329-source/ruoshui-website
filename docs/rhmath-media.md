# RHMath 媒体下载（Cobalt）
独立可选工具：`/toolbox/media.html`。沿用 [Cobalt](https://github.com/imputnet/cobalt) 官方 [API 协议](https://github.com/imputnet/cobalt/blob/main/docs/api.md)，不复制 AGPL-3.0 上游代码至 MIT 网站，不使用官方公共实例绕过验证。若修改或分发上游，按其许可提供对应源码及声明。

管理员按 [官方自部署说明](https://github.com/imputnet/cobalt/blob/main/docs/run-an-instance.md) 在独立 Linux/Docker 主机部署固定版本，配置有效 HTTPS 域名、API key、请求与下载限额、并发、流量预算、出站网络保护、升级和日志隐私策略。实例需允许浏览器访问其签名下载链接；媒体文件不经 RHMath Worker。仅公开且有下载许可的内容，禁止绕过 DRM、登录和付费限制。

在既有 rhmath Pages 生产环境配置：
- COBALT_API_URL：独立授权实例 HTTPS 根地址，不带查询或路径。
- COBALT_API_KEY：实例 UUID v4 格式 API key，作为 Secret。
- RHMATH_MEDIA_ACCESS_TOKEN：另行生成至少 24 字符高熵访问口令，作为 Secret；仅分发给授权用户。不是上游 API key。
未配置则返回 503。可用性探测仅代表配置齐全，非真实后端健康检查。服务端不主动记录下载链接或保存历史；上游及基础设施日志另行管理。公开开放前需要独立的身份/限流方案，不能把共享口令公开发布。

本轮实现视频、音频、无声视频、画质、音频格式、单链接及多媒体选择、取消和错误提示。支持平台以实例版本为准，RHMath 额外实施域名允许清单，不承诺小红书。local-processing 暂不支持。测试：node scripts/test-rhmath-media.mjs（模拟上游，非真实下载）。真实验收需授权实例和可合法下载样本，检查桌面/手机、网络/超时、限流、签名链接、服务成本和无关功能回归。生产发布继续保留原门禁。

新增高级画质、音频码率、命名、可选元数据移除，以及经同源口令鉴权的实例状态探测。探测仅返回受限版本和平台列表，不转发上游密钥，不证明真实媒体下载可用。拒绝公共 Cobalt 官方域名及显式内网域名/地址；域名形式检查不替代管理员的 DNS、出站网络与上游限流配置。探测、解析共享单一操作锁，清空后旧请求结果不得回填。真实浏览器使用明确标记的同源模拟响应检查 UI，不是实际 Cobalt 下载验收。
