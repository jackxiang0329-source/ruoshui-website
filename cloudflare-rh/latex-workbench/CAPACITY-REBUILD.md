# BusyTeX 线性内存扩容：独立重建候选

## 已确认的根因范围

PR #128 的运行 48556892968、任务 149188464179 报告 LuaLaTeX 六字体测试在 luaotfload 的 buffer allocation 处失败：请求 603983872 与 605286400 字节，上限 603979776 字节（576 MiB）。同轮 Lua 中文书籍成功。该日志不是宿主内存测量，也不证明所有 Lua 文档都会失败。

上游 [WASM 构建发布](https://github.com/TeXlyre/texlyre-busytex-build/releases/tag/build_wasm_46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86_31802832436_1) 的资源元数据与本库固定清单一致：

| 文件 | SHA-256 |
|---|---|
| busytex.js | 875b87795162cb26b15bd93cffa2e8739bcb900d623ab904029b39402508a1a4 |
| busytex.wasm | 8d1988fc58cd1611c3cbd6bd986c3e607e5ff44f1d94252207ff7aae4cee72e0 |
| texlive-extra.js | 6c935b358ababde879aa2c62b48601d6e6be4ee7f3f9ed86c7f49136b803d618 |
| texlive-extra.data | 9ae117b8fd7eacc13430296278d63603070f083c6f1e647937a6866874c726ae |

[对应 Makefile](https://github.com/TeXlyre/texlyre-busytex-build/blob/46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86/Makefile) Git blob 为 d332e4a6a901393c5df204f77113f07451909a2b，声明初始 67108864、最大 603979776 字节，组合引擎链接参数同时包含 INITIAL_MEMORY、MAXIMUM_MEMORY 和 ALLOW_MEMORY_GROWTH=1。故现有前端不应假装能够提高固定引擎上限。

## 候选构建要求

在隔离 Linux 构建机使用上游提交 46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86 及对应 Emscripten 5.0.4 构建流程。实验目标最大 1073741824 字节（1 GiB，16384 个 WASM 页），初始仍为 64 MiB。不是设备内存保证。

先核对上游源码、工具链、原生构建输入、TeX Live ISO/依赖及字体缓存的精确版本与摘要。上游原始工作流的 ISO 下载、源码依赖等并非全都已由本项目独立固定，不能将其直接称为可复现发布。使用上游依赖准备步骤完成后，候选链接命令为：

```sh
test "$(git rev-parse HEAD)" = 46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86
test "$(git hash-object Makefile)" = d332e4a6a901393c5df204f77113f07451909a2b
make MAXIMUM_MEMORY=1073741824 wasm
```

保留新生成的 busytex.js 与 busytex.wasm 为一对；不得仅替换其中之一，不得二进制热补丁，不得覆盖现有 R2 release。需记录完整构建来源、版本与新摘要。若复用旧宏包/格式文件，必须真实验收其兼容性；不预先假设可复用。

## 必须完成的对照

1. 先运行原固定 576 MiB 版本的独立 Lua 六字体冷启动专项，保留成功与失败样本。
2. 候选版本实查 WASM 最大内存声明与生成 JS 的一致性，再分别执行至少三轮六字体冷启动，必须每轮六种真实字体嵌入、PDF 文本及零致命错误均通过。
3. 重跑 Xe/Lua 中文书籍、三引擎基础与连续切换、BibTeX/Biber/MakeIndex、主站迁移、SyncTeX、固定资源服务和浏览器低内存退出。
4. 测量真实设备的稳定性与资源占用；保留原始引擎和明确的容量诊断，不自动反复重试、不自动改稿。
5. 只有完成所有对照后才另建固定资源版本与安装计划；现有 15 项 pin、生产默认值、旧 R2 对象不变。

当前仅确认上游构建来源与扩容候选方案；没有新二进制、编译结果或生产上线证据。
