# Sculta → Blender 本机渲染交接（待真实 Blender 验收）

独立于 Cloudflare / 网页端。用户从三维工作台导出 GLB 后，可在本机安装 Python 3 与 Blender（建议 4.5 LTS 或更新受支持版本），在仓库根目录执行：

```bash
python tools/sculta/render.py model.glb --check
python tools/sculta/render.py model.glb studio.png --size 1024 --samples 32
```

如 Blender 不在 PATH，添加 `--blender "完整可执行文件路径"`。只接收本机自包含 GLB 2.0，拒绝 URI 资源、超过 32 MiB 的文件和已有输出路径。CPU Cycles、正交相机、三点照明、PNG；限制尺寸、采样和 600 秒子进程超时。无需 API Key，不上传文件，不启动服务。输入预检并非完整 glTF 验证或安全沙箱，仅处理来源可信的模型；建议使用已更新的 Blender。真实几何、材质、照明和渲染质量需要安装 Blender 后验收。

```bash
cd tools/sculta
python -m unittest -v test_render
```

本轮实际执行 Python 预检 1 个测试方法（1 个正常和 5 个异常样例），以及两个 Python 文件语法编译。未安装 Blender，未生成实际渲染图。站内按钮、APK 及远程渲染服务尚未接入。

## 第六阶段：独立验收
本机预检改为必须含嵌入式 BIN 数据，检查缓冲区长度、视图偏移、数据类型、URI 及截断。此检查不是完整 glTF 规范验证。执行 `python -m unittest -v test_glb_guard test_render`（在 tools/sculta 下）。另可运行 `python tools/sculta/smoke_blender.py --output-dir ./sculta-render-evidence`（需要 Blender 和 Pillow，输出目录中的 studio.png 不得已存在）。GitHub Actions 新增仅手动触发的 Sculta offline Blender smoke；上传实际 GLB、PNG 和报告，检查像素非近乎均匀。不会触发网站部署。
