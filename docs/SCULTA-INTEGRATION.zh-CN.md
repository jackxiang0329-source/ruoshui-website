# Sculta 三维建模工作台（第一阶段）
弱水百宝箱主站入口 /sculta/。保持现有 MIT 应用架构，独立加载上游 GPL-3.0-or-later 的 Sculta WASM 0.4.7；不把引擎打入聊天运行时。构建从固定 npm 版本取得原始二进制和许可证，记录 npm 对应 gitHead、完整性及源码下载入口。发布前仍应确认对应源码和 GPL 分发义务完整满足；此处不构成法律合规结论。
- 本地 Worker 执行，严格模式拒绝近似布尔与无效网格；16 KiB 脚本、20 秒超时、32 MiB 输出限制。
- 七视图 PNG、几何检查报告、GLB/STL/STEP/3MF/OBJ/SVG/PNG 导出；多部件采用场景导出。
- AI 接入为规范读取与手动粘贴；未接现有模型调用、自动修复循环、交互式 WebGL 或 Blender 服务。
- 构建门禁执行真实 WASM，检查法兰、PNG/GLB 文件头、其他格式非空、非法脚本与输入约束。浏览器、移动 WebView、复杂模型及生产发布须另行验收。
- 生产发布沿用主站既有 GitHub Actions 与 Cloudflare 授权门禁。不新增分支。
