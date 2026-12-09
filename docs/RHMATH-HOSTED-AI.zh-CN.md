# RHMath 托管开源模型试运行（2026-12-09）

继承全站目录整合候选 aeba318，不替代现有 BYOK、附件授权、数学计算、编译或发布门禁。本轮仅后端文本试运行。生产 Pages 项目 rhmath 与独立 Worker ruoshui-rh 共用 src/worker.js，经 build-rh.mjs 打包。不要将其他项目 sqrs 或 RHMath-Micro 当作本次部署目标。

- 快速：rhmath-fast → @cf/openai/gpt-oss-20b；深度：rhmath-deep → @cf/openai/gpt-oss-120b；自动：先快速，仅明确 HTTP 404/410 才尝试深度，不因超时、额度或未知错误重复推理。
- 接口：同源 /api/ai/v1/chat/completions，OpenAI Chat Completions 文本子集；现有 AI 工作台可手动填写 HTTPS 完整地址、模式 OpenAI、上述模型 ID 和独立试运行令牌。流式响应直接转发服务商 SSE，非流式明确返回路由 ID；路由 ID 不证明推理后端身份。尚未实际验证 Workers AI 响应协议与现有浏览器 SSE 解析兼容性。
- 服务器配置：AI Workers AI binding；AI_PILOT_LIMIT 为独立 Rate Limiting binding（建议 4 次/60 秒，共用键；每个 Cloudflare 位置近似限制，并非全局计费上限）；RHMATH_AI_PILOT_TOKEN 为独立随机 32–256 字符 secret；RHMATH_AI_PILOT_ENABLED=true 最后启用。缺少任一条件拒绝推理。独立 Worker 配置包含 AI 与限流定义；Pages 需单独确认目标环境支持并绑定，若不支持限流则保持关闭或经独立 Worker 接入，不得移除门禁。不要使用 Cloudflare 部署令牌或管理员令牌作为试运行令牌，不得提交 secret。
- 每个请求最多 32 KiB、24 条消息、24,000 字节文本及 2,048 输出 token；只接受白名单模型和普通文本，不接收图片、URL、任意供应商、工具或用户 API Key。现有视觉辅助模型和本机文件处理保留。取消仅保证客户端/应用不继续处理，不承诺停止已提交的 GPU 推理或计费。
- 本轮未实现匿名免费额度、全局每日硬预算、自动视觉路由、GPU 自部署适配器与前端模式按钮。先在隔离预览验证真实模型、中文数学、完整/截断响应、SSE、拒绝请求和限流；再实施账户级预算与用户身份后才开放公众。禁止在 CI 中自动消耗真实推理额度；现有测试使用 mock AI binding。
- 官方： https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/ 、 https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/ 、 https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ 。

## 第二阶段：2026-12-09

独立试用页 /hosted-ai/，从开放数学、综合工作台、AI 组卷进入。固定同源请求，不复用 BYOK 密钥字段；不存储访问令牌、不自动发送或重试。自动模式单张内联图片只走 @cf/qwen/qwen3.8-27b，不向文字模型降级，拒绝外部图片 URL，PNG/JPEG/WebP <=1 MiB，验证文件签名但不承诺完整解码。深度模式允许至 8192 输出 token。此处仅候选，真实 Qwen 图片与 GPT-OSS 完整响应仍须测试。

新增独立 AI_PILOT_BUDGET D1 binding 硬性前置门禁。仅对独立专用数据库执行 cloudflare-rh/ai-pilot-schema/0001_daily.sql；不得将 SQL 放入生产研究 D1 自动迁移目录。UTC 每日跨节点共享最多40次推理尝试、65536个预留最大输出 token、8张图片；失败和回退均计入，不退回预算。单条原子 UPSERT 在实际推理前预留；数据库、表、绑定异常立即停止。该上限不是实际账单美元保证：输入 token、图像 token、网络及其他服务开支仍应另行控制。状态接口只检查配置存在，不消耗推理额度也不证明真实健康。前一阶段的文本限定和2,048全局输出描述被本节替代；试用页只做非流式单轮，原工作台 PDF 解析和授权链路保留，未自动接入组卷、科研和出版，不开放匿名访问。

## 第三阶段：接入原工作台

综合工作台与 AI 组卷的原模型下拉框增加 RHMath 自动/快速/深度/图片四个预设，固定当前 HTTPS 同源地址，保留既有资料授权与结果校验；仍需输入独立令牌。令牌格式收紧为 rhmath-pilot- 加 32–128 位 URL-safe 随机字符（旧无标记令牌不再启用试运行，尚未部署生产）。共享请求入口同时核验令牌类型、模型别名、接口协议、同源地址及完整路径；禁止将试运行令牌发往第三方 API，也禁止将第三方 API 密钥发往内置接口。工作台内置模型暂用非流式请求，深度模式显式请求 8192 输出 token。原工作台单图的正文、标签合并成一个文本片段，仅授权后发送给视觉模型；不承诺多图、扫描 PDF 或深度模式自动视觉辅助，需拆分或使用原有独立视觉服务。现有共享配置持久化路径仍不纳入内置接口；每页单独填写令牌。真实 Workers AI 响应和数学能力仍待隔离预览验证，不降低完成状态检查或生产门禁。
