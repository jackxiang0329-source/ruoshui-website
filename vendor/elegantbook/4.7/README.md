# ElegantBook v4.7 原版

2026-05-01，来自用户提供的 CTAN 发行包。原始 `elegantbook.cls` 未修改；许可证见 LICENSE。

SHA-256: `d2cdb802b3de46b1d659d1a8eb36979aecd761402d3e95296936f433f97549eb`。

正式编译使用 XeLaTeX、latexmk、Biber、TeX Gyre OpenType 字体及适用中文字体。可从仓库根目录运行 `export TEXINPUTS="$PWD/vendor/elegantbook/4.7//:${TEXINPUTS:-}"`，再进入对应讲义目录编译。若目录内存在同名类，需先检查其是否为自定义兼容版本；不要盲目覆盖。保留原有封面、资源和文档类设置。正式验收需整书编译并确认加载的是原版类，不得以 ctexart 等替代。
