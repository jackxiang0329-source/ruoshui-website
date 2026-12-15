# 弱水 ElegantBook 阅读体验精修模板 v1.1

基于 v1.0 舒展排版及 ElegantBook v4.7 原版。默认启用“三千弱水杂谈”浅灰色水印（封面不显示），正文仍为 11pt、1.28 行距、4pt 段距、9pt 公式间距。所有封面图形均为纯 TikZ 矢量几何，不依赖图片。

## 正式编译入口

**只需编译 `main.tex`**。运行 `latexmk -xelatex -halt-on-error -file-line-error main.tex`，输出 `main.pdf`。需安装 XeLaTeX、latexmk、Biber、NewTX、TeX Gyre 及 Noto CJK、AR PL KaitiM GB 字体。字体须在系统或 TeX 环境安装。

若从 GitHub 的共享目录编译，先在当前目录运行 `export TEXINPUTS="$(realpath ../../elegantbook/4.7):${TEXINPUTS:-}"`，以固定上游类。独立下载包已含原版类和 LPPL 许可证。

## 新书与封面

在 main.tex 修改书名、英文副标题、作者和正文。默认对书名计算稳定哈希，选择八类图案并改变旋转角和部分几何参数。为了避免不同书籍偶然得到相似图案，可为每书登记不同的正整数 `\RuoshuiCoverSeed`（建议 1–9999999）；种子模 8 决定图案家族。0–7 依次为椭圆花饰、内旋轮线、对数螺线、嵌套多边形、模弦包络、极坐标玫瑰线、Lissajous 曲线、环形圆阵。图库中 8–15 分别展示八类。无需生成外部图片。

水印由 layout.tex 默认开启；如需调整，在加载 layout.tex 之前定义 `\RuoshuiWatermarkText`。默认封面无水印，目录和正文有水印。

layout.tex 为通用版式，exercise-layout.tex 为可选题库宏，cover.tex 为可复用封面，cover-gallery.tex 为独立封面图库入口（非正式正文）。迁移旧项目须检查旧宏、版式设置及局部兼容类，不直接覆盖正文、数学题或 ElegantPaper/ElegantNote。
