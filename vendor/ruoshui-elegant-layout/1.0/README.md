# 弱水 ElegantBook 阅读体验精修模板 v1.0

基准：2026-12-14《高等数学（上）期末考试精选500题》304页精修版。通用版式和题库宏直接拆分自实测主文档，保持官方 ElegantBook v4.7 文档类不变。原书拆分后实际双次 XeLaTeX 编译为304页，500题及1500条 PDF 导航检查通过。该结果不是各仓库的整书验收。

## 文件
- layout.tex：A4、11pt（由文档类选项指定）、1.28倍行距、4pt段距、9pt公式间距、统一章节目次、页眉页脚与学术配色。
- exercise-layout.tex：可选题库宏，包含题号悬挂缩进、选择题列宽、解析分隔、证明标签、双向链接。使用前检查同名宏，非题库无需加载。
- cover.tex：参数化封面，从原书封面适配，保留青绿色横条和简洁层级。
- example.tex：独立示例，演示封面、题目与解答。
- 官方类与许可证：同仓库 vendor/elegantbook/4.7/。

## 接入
仅适用于中文 ElegantBook 书籍。先备份现有排版，自行调整输入路径；不得直接替换 ElegantPaper、ElegantNote 或自定义兼容类。文档类建议选项见 example.tex；现有项目可能需保留特定选项。layout.tex 会设置 geometry、字体、标题、页眉等，请删除冲突的旧设置或逐项迁移。不要覆盖项目专属内容、元数据和题目。原版类应优先使用固定版本，核对 Git blob ad8bb9ce1d0669c8846cc90708901b823aedb72e。

在此目录（Linux）运行：
```sh
TEXINPUTS="$(realpath ../../elegantbook/4.7):${TEXINPUTS:-}" latexmk -xelatex -halt-on-error -file-line-error example.tex
```
需 TeX Live、XeLaTeX、latexmk、Biber（有参考文献时）、NewTX、TeX Gyre、Noto Serif/Sans/Sans Mono CJK SC 和 AR PL KaitiM GB 等原版环境依赖。字体由系统安装，不随仓库复制。正式项目应检查实际载入类文件、两遍编译、缺字、溢出、导航和逐页视觉质量；禁止以兼容类替代正式验收。

本目录只是共享模板发布，不自动改变现有讲义编译入口。原书段落级断行及长公式修正仍应逐项目处理。

`exercise-layout.tex` 与 v1.1 的题库宏内容完全一致，现通过相对 Git 符号链接 `../1.1/exercise-layout.tex` 共用唯一源码。完整检出仓库时原路径保持可用；Windows 请启用 `core.symlinks=true`，独立分发时须解引用链接并包含实际文件。若未来两个版本宏出现差异，应恢复独立的固定版本文件。
