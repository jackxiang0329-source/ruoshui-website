# QQ 浏览器帮小忙逐项功能覆盖清单

调研基线：2026-12-06，原站公开分类卡片。九类网页共165张卡片，其中生活分类“卡路里查询”重复，按分类名称去重164项。浏览器插件是另一独立目录，不纳入164项；目前未完整清点插件，不能宣称全部复刻。仅记录工具名称及独立实现状态，不复制原站描述、素材或第三方接口。已验收指 PR #9、#10 已合并操作或 PR #11 前一提交 c658d41 的实际专项及纯计算验收；PR #11 尚未合并，新候选为当前第五批四项功能，待CI。任何对应实现均不表示原站所有交互、边界及性能等价。未标注项为缺失。

| 分类 | 卡片 | 类内去重 |
|---|---:|---:|
| 图片 | 52 | 52 |
| PDF | 19 | 19 |
| 数据换算 | 13 | 13 |
| 生活娱乐 | 27 | 26 |
| 教育 | 16 | 16 |
| 文本 | 7 | 7 |
| 文档 | 9 | 9 |
| 开发 | 20 | 20 |
| 视频 | 2 | 2 |
| 合计 | 165 | 164 |

## 图片

来源：https://tool.browser.qq.com/category/img

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| 图片压缩 | 部分（候选增强） | image-compress/image-target：质量及固定尺寸目标上限；不保证任意目标可达 |
| 证件照生成 | 部分（候选） | image-id-photo：中心裁剪及透明区填色；无自动抠图、合规检测 |
| 身份证识别 | 部分（候选） | identity-fields：本机标签候选，号码只显示末四位，不提取住址或姓名 |
| 银行卡识别 | 部分（候选） | bank-card-fields：发卡行、掩码卡号，非卡片验真，不提取安全码 |
| 印刷体识别 | 部分（候选） | local-ocr-image：Tesseract.js 本机中英文；ocr-image 私有PaddleOCR；精度待验收 |
| 手写体识别 | 缺失 | 待独立实现及端到端验收 |
| 广告体识别 | 缺失 | 待独立实现及端到端验收 |
| 英语识别 | 部分（候选） | local-ocr-image / local-ocr-pdf：eng语言模型，待真实识别验收 |
| 护照识别 | 部分（候选） | passport-fields：掩码号码及日期，不识别MRZ或验证真伪 |
| 运单识别 | 部分（候选） | waybill-fields：运单号及承运商标签提取，非实时物流 |
| 集装箱识别 | 部分（候选） | container-fields：标签编号格式候选，不验证ISO校验位 |
| 车辆证件识别 | 部分（候选） | vehicle-document-fields：掩码号牌、类型、登记日期候选 |
| 营业执照识别 | 部分（候选） | license-fields：名称、信用代码、成立日期标签提取，非证照验真 |
| 名片识别 | 部分（候选） | business-card-fields：明确标签姓名/单位/职位/邮箱/电话，非自动版式 |
| 港澳台证件识别 | 部分（候选） | regional-permit-fields：掩码编号、证件类型、有效期候选 |
| 银行回单识别 | 部分（候选） | bank-receipt-fields：日期、金额、掩码参考号 |
| 完税证明识别 | 部分（候选） | tax-receipt-fields：日期、税额、税种标签候选 |
| 医疗票据识别 | 部分（候选） | medical-receipt-fields：日期和金额，不提取诊断或患者身份 |
| 网约车行程单识别 | 部分（候选） | ride-receipt-fields：日期、金额、平台，不提取地址和轨迹 |
| 人脸年龄选择 | 缺失 | 待独立实现及端到端验收 |
| 图片编辑器 | 部分（候选增强） | 原裁剪旋转等及 image-adjust/image-watermark/image-stitch/image-background/image-foreground；取样连通分割非AI，画笔与组合编辑待实现 |
| 提取文字 | 部分（私有服务候选） | ocr-image：PNG/JPEG 转 Markdown，需授权发送、人工核对 |
| 图片转字符画 | 候选 | image-ascii：亮度映射、列数、纯文本导出 |
| 人脸性别转换 | 缺失 | 待独立实现及端到端验收 |
| 增加图片大小 | 部分（已验收） | image-resize：普通重采样，不是超分 |
| 发票提取 | 部分（候选） | invoice-fields：本机OCR/粘贴文本，明确标签字段候选，非发票查验 |
| 图片日漫滤镜 | 部分（候选） | image-comic：传统色阶与亮度描边，非日漫AI风格迁移 |
| 头像二次元 | 缺失 | 待独立实现及端到端验收 |
| 美化你的头像 | 缺失 | 待独立实现及端到端验收 |
| 油画滤镜 | 部分（候选） | image-oil：局部亮度色阶众数，非AI风格迁移 |
| 人像分割 | 缺失 | 待独立实现及端到端验收 |
| 照片美化 | 部分（候选） | image-adjust亮度/对比度/饱和度，image-sharpen传统锐化；非AI美颜 |
| 文档图片扭曲恢复 | 部分（候选） | image-perspective：用户指定四角透视矫正，不自动识别文档或恢复弯曲页面 |
| 图片修复 | 部分（候选） | image-denoise中值去噪；image-repair-rect人工小选区调和插值修复，非语义修复 |
| 图片去摩尔纹 | 部分（候选） | image-chroma-smooth：抑制高频色度条纹，不消除亮度摩尔纹或恢复细节 |
| 多人卡通画 | 缺失 | 待独立实现及端到端验收 |
| 童话脸 | 缺失 | 待独立实现及端到端验收 |
| 乔丹风格化 | 缺失 | 待独立实现及端到端验收 |
| 国漫水彩风 | 缺失 | 待独立实现及端到端验收 |
| 头像挂饰 | 部分（候选） | image-avatar-frame：圆形/方形自定义边框，无第三方素材 |
| GIF分解 | 部分（候选） | gif-split：ImageDecoder合成帧PNG和时长，需浏览器支持 |
| 二维码生成 | 部分（候选） | qr-generate：Model 2 L，版本1–5，短UTF-8文本 |
| 九宫格切图 | 已有对应实现（已验收） | image-grid |
| 图片格式转换 | 部分（候选增强） | image-format：PNG/JPEG/WebP/BMP；批量及动画待实现 |
| GIF合成 | 部分（候选） | gif-compose：静态图帧、固定256色、时长循环 |
| 二维码美化 | 部分（候选） | qr-style：高对比配色，无Logo叠加 |
| 二维码名片 | 部分（候选） | qr-card：短vCard，受字节容量限制 |
| 图片黑白化 | 已有对应实现（已验收） | image-grayscale |
| 图片像素化 | 已有对应实现（已验收） | image-pixelate |
| 图片隐写 | 缺失 | 待独立实现及端到端验收 |
| 表情包制作 | 部分（候选） | image-caption：静态底部文字，未实现动画及贴纸 |
| 二维码扫描 | 部分（候选） | qr-scan：依赖浏览器BarcodeDetector；不支持时明确提示 |

## PDF

来源：https://tool.browser.qq.com/category/pdf

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| PDF转Word | 部分（候选） | pdf-docx：原页文字重新排版为可编辑DOCX；无版式重建/OCR |
| PDF转Excel | 部分（候选） | pdf-xlsx：页码、行序、文本单元格；不推断表格结构 |
| PDF转HTML | 部分（新候选） | pdf-html：离线图像保版式与文本提取；可编辑结构重建未完成 |
| PDF转图片 | 部分（已验收及新候选） | pdf-to-images逐页PNG已验收；pdf-long-image长图候选 |
| PDF转PPT | 部分（候选） | pdf-pptx：原页文字拆为可编辑幻灯片；非原版式复原 |
| PDF加水印 | 部分（已验收） | pdf-watermark：居中、宽度、透明度；位置角度待实现 |
| PDF瘦身 | 部分（候选） | pdf-compress：全部页有损栅格化，DPI及质量控制，仅输出更小文件；非无损优化 |
| PDF签名 | 部分（候选） | pdf-sign-appearance 文字外观；pdf-verify-signature 私有验签（完整性/覆盖范围）；本机 PKCS#12 CLI 签署，不上传私钥，不验证身份或法律效力 |
| 图片转PDF | 已有对应实现（已验收） | images-to-pdf |
| PDF拆分 | 已有对应实现（已验收） | pdf-split：选定页生成新文件 |
| PDF合并 | 部分（已验收） | pdf-merge：完整文件合并；跨文件逐页选择待实现 |
| 转纯图PDF | 已有对应实现（已验收） | pdf-raster |
| PDF页面管理 | 部分（候选增强） | pdf-reorder/pdf-rotate/pdf-insert：重排、删除、重复、旋转、两文件指定页插入；不保证文档级签名及书签 |
| PDF图片提取 | 部分（新候选） | pdf-extract-images：支持普通嵌入图像解码PNG，不是原始压缩流或全部特殊图像 |
| PDF加解密 | 部分（私有服务候选） | AES-256 R6加密与已知所有者密码解密；需安装pikepdf、HTTPS授权；不破解密码 |
| PDF页面裁剪 | 已有对应实现（已验收） | pdf-crop |
| 修改PDF元数据 | 已有对应实现（已验收） | pdf-metadata-edit |
| PDF加页码 | 已有对应实现（已验收） | pdf-number |
| 修改PDF页面尺寸 | 已有对应实现（已验收） | pdf-resize |

## 数据换算

来源：https://tool.browser.qq.com/category/data

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| 温度转换 | 已有对应实现（已验收） | temperature |
| 投资收益计算 | 部分（已验收） | investment：固定收益假设 |
| 五险一金计算 | 部分（已验收） | social-contribution：用户指定合计费率，独立基数与分项政策待实现 |
| 进制转换 | 已有对应实现（已验收） | radix：2–36进制整数 |
| 房贷计算 | 部分（已验收） | mortgage已验收，mortgage-principal已验收；其他方案待核验 |
| 数字大小写转换 | 部分（已验收） | rmb-uppercase：人民币正向转换 |
| BMI计算 | 已有对应实现（已验收） | bmi |
| 时间戳转换 | 已有对应实现（已验收） | timestamp/timestamp-inverse |
| 日期计算 | 部分（已验收） | date-diff/date-add 已验收，weekday已验收 |
| 计算器 | 已有对应实现（专项已验收） | calculator：科学计算器，弧度函数、指数及括号 |
| 长度转换 | 已有对应实现（已验收） | length |
| 字节数换算 | 已有对应实现（已验收） | bytes |
| 硬盘分区 | 部分（已验收） | partition-plan：只规划容量，不执行系统分区 |

## 生活娱乐

来源：https://tool.browser.qq.com/category/life

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| 垃圾分类查询 | 缺失 | 待独立实现及端到端验收 |
| 搜狗百宝箱 | 缺失 | 待独立实现及端到端验收 |
| 合同验签 | 缺失 | 待独立实现及端到端验收 |
| 合同对比 | 部分（候选） | contract-diff：用户粘贴合同文字逐行差异，不作法律审查 |
| 搜狗PDF文件搜索 | 缺失 | 待独立实现及端到端验收 |
| 今天吃什么 | 已有对应实现（已验收） | choose：用户自填候选 |
| 卡路里查询 | 部分（候选） | food-energy：自填营养标签计算，不是食品数据库查询 |
| 英文创业公司/项目名生成 | 部分（候选） | project-name：随机英语词组，不查商标域名 |
| 手持弹幕LED | 部分（候选） | led-sign：本机Canvas滚动、暂停、全屏（设备支持时） |
| 文本颜艺 | 部分（候选） | face-text：三种颜文字模板 |
| 古诗词取名 | 部分（候选） | classic-name：10组古典文献取名灵感，含出处和摘句 |
| 车牌归属地 | 缺失 | 待独立实现及端到端验收 |
| 电话区号查询 | 缺失 | 待独立实现及端到端验收 |
| 英文人名生成 | 部分（候选） | english-name：随机名字组合，不代表真实身份 |
| 血型遗传规律 | 部分（实算已验收） | blood-type：常规ABO遗传可能性，不含罕见表型及其他血型系统 |
| IP归属地 | 缺失 | 待独立实现及端到端验收 |
| 随机数生成 | 已有对应实现（已验收） | random |
| 快递查询 | 缺失 | 待独立实现及端到端验收 |
| 医院推荐 | 缺失 | 待独立实现及端到端验收 |
| 食物热量表 | 缺失 | 待独立实现及端到端验收 |
| 世界时间校准 | 部分（已验收） | world-time：本机时间，无校时 |
| 随机网名 | 部分（候选） | nickname：随机中文词组 |
| 快递信息提取 | 部分（候选） | waybill-fields：运单号及承运商候选，非实时数据 |
| 邮编查询 | 缺失 | 待独立实现及端到端验收 |
| 保质期计算 | 已有对应实现（已验收） | date-add：自然日计算，不作药品使用判断 |
| 取名字 | 缺失 | 待独立实现及端到端验收 |

## 教育

来源：https://tool.browser.qq.com/category/education

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| 去手写 | 缺失 | 待独立实现及端到端验收 |
| 字帖生成 | 部分（候选） | handwriting：田字格/米字格A4图像PDF，多页描红；无笔顺教学 |
| 亲戚关系计算 | 部分（候选） | kinship-lookup：精选明确关系路径，非全部关系推理 |
| 高校查询 | 缺失 | 待独立实现及端到端验收 |
| 字数计算 | 部分（已验收） | word-count：字符、汉字、英文词、行；句子统计待实现 |
| 历史朝代查询 | 部分（候选） | dynasty-lookup：精选纪年与并存政权，按年份或朝代查询 |
| 各国首都 | 部分（候选） | capital-lookup：44国精选静态数据，不是全球名录 |
| 成语接龙 | 部分（候选） | idiom-chain：精选词库同字接龙 |
| 便捷思维导图 | 部分（候选） | mind-map：缩进树形大纲转PNG，非自由拖拽编辑 |
| 汉字标准发音 | 缺失 | 待独立实现及端到端验收 |
| 元素周期表 | 部分（候选） | periodic-table：118元素编号、符号、中文名、周期/族查询及PNG/CSV；f区族不指定 |
| 翻译 | 缺失 | 待独立实现及端到端验收 |
| 汉字偏旁 | 部分（候选） | radical-lookup：40个精选汉字的常见部首/偏旁形式，未收录返回空 |
| 歇后语 | 部分（候选） | saying-lookup：12条精选常见歇后语 |
| 词语注解 | 缺失 | 待独立实现及端到端验收 |
| 成语大全 | 部分（候选） | idiom-lookup：精选常见成语及原创简释 |

## 文本

来源：https://tool.browser.qq.com/category/text

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| 文本转语音 | 部分（候选） | local-speech：仅设备声明本地语音，支持停止，非音频导出 |
| 简体繁体转换 | 部分（候选） | simplified-traditional：OpenCC 地区词典，支持 cn/t/tw/twp/hk |
| 文本比较 | 部分（专项已验收） | text-compare/text-diff：逐行位置及最小行级插入删除差异；原站全部交互仍待核对 |
| 文字转拼音 | 部分（候选） | chinese-pinyin：pinyin-pro 多音字词典，声调符号/数字/无声调 |
| 火星文翻译器 | 部分（候选） | mars-text：有限趣味字符替换，不可逆、非标准语言翻译 |
| 文本去重 | 部分（实算已验收） | dedupe/dedupe-advanced：行、段落及忽略空白 |
| 文字隐写 | 缺失 | 待独立实现及端到端验收 |

## 文档

来源：https://tool.browser.qq.com/category/doc

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| Word转PDF | 部分（候选） | docx-pdf 本地重排；docx-render-pdf 私有 LibreOffice 原生渲染，非完全保真 |
| Word格式转换 | 部分（候选） | docx-odf：Word转ODT原生可编辑文件，私有服务 |
| PPT格式转换 | 部分（候选） | pptx-odf：PPT转ODP，版式须核对 |
| Excel转PDF | 部分（候选） | xlsx-pdf 本地重排；xlsx-render-pdf 私有 LibreOffice 原生渲染，限制公式 |
| 文档瘦身 | 部分（候选） | docx/xlsx/pptx-compress：ZIP无损重压缩，逐部件字节核验，仅实际缩小才返回 |
| PPT转PDF | 部分（候选） | pptx-pdf 本地重排；pptx-render-pdf 私有 LibreOffice 原生渲染，限制嵌入对象 |
| Excel格式转换 | 部分（候选） | xlsx-odf：Excel转ODS，公式/版式须核对 |
| 图片转Excel | 部分（候选） | local-ocr-table：手动指定行列边界逐格OCR，原生XLSX纯文本，不自动识别复杂表格或合并单元格 |
| 文档扫描 | 部分（候选） | image-threshold 本地黑白化；ocr-pdf-paddle/ocr-pdf-mineru 私有扫描PDF转录，未实现透视校正 |

## 开发

来源：https://tool.browser.qq.com/category/develop

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| 密码安全检测 | 部分（实算已验收） | password-check：本地弱模式检查，不查询泄露数据库 |
| 文件安全检测 | 部分（候选） | file-audit：文件头及SHA-256，非病毒检测或安全保证 |
| 手机安装包检测 | 部分（候选） | apk-audit：ZIP结构及签名容器外观，不验证签名/权限/恶意软件 |
| 颜色转换 | 部分（实算已验收） | color/color-inverse：HEX、RGB、HSL双向 |
| JSON diff | 已有对应实现（已验收） | json-diff |
| JSON校验 | 已有对应实现（已验收） | json-format |
| md5加密 | 已有对应实现（专项已验收） | md5：遗留摘要，不是可逆加密 |
| Unicode编解码 | 已有对应实现（已验收） | unicode-encode/decode |
| url编解码 | 已有对应实现（已验收） | url-encode/decode |
| JSON格式化 | 已有对应实现（已验收） | json-format |
| 在线加解密 | 部分（专项已验收） | aes-encrypt/aes-decrypt：AES-256-GCM/PBKDF2，原站其他算法和兼容格式待补 |
| URL解析 | 已有对应实现（已验收） | url-parse |
| 随机密码生成 | 部分（实算已验收） | password/password-config：安全随机，字符类型配置 |
| base64编码 | 已有对应实现（已验收） | base64-encode/decode：UTF-8文本 |
| markdown编辑器 | 部分（新候选） | markdown：GFM实时预览与安全HTML导出，禁用原始HTML和外链资源 |
| 正则校验 | 部分（专项已验收） | regex：捕获组及超时Worker，其他编辑交互待验收 |
| YAML/JSON互相转换 | 部分（候选） | yaml-to-json/json-to-yaml：固定版本js-yaml，独立Worker，限JSON兼容安全子集，拒绝锚点/标签/合并 |
| userAgent工具 | 部分（实算已验收） | ua：常用浏览器及系统启发式识别 |
| 开发语言输出hello world | 部分（实算已验收） | hello-world：10种语言示例 |
| uuid生成 | 已有对应实现（已验收） | uuid：v4 |

## 视频

来源：https://tool.browser.qq.com/category/video

| 原站功能 | 实现状态 | RHMath入口或差距 |
|---|---|---|
| 在线录屏 | 部分（候选） | screen-record：用户授权屏幕选择，MediaRecorder无音频WebM/MP4，本机处理 |
| 视频转gif | 部分（候选） | video-gif：浏览器解码、指定片段采样、固定256色GIF |

## 独立插件与专有服务

https://tool.browser.qq.com/category/pc_plugin 为独立插件市场，包含第三方浏览器扩展、银行硬件、办公、商业服务等。需完整盘点、分别核查许可、权限与服务条件，不可将插件链接视为实现。第三方服务须合法接入或独立等价替代，不得绕过鉴权、付费或设备安全限制；证件、医疗及金融数据需明确授权并最小化处理。所有条目须实际输入输出、边界、性能、隐私安全及兼容性证据后才可标为完整。

2026-12-06 更新：PR #10 已合并 a9ca162；PR #11 的 c658d41 通过47项纯计算、10项预检、完整主站构建及真实浏览器计算、MD5、AES、文本差异、正则和超时隔离专项（47626569547）；旧XeLaTeX仍失败。后续新提交增加PDF长图、离线HTML、嵌入图像提取与Markdown，候选总入口75，不能将入口数当成原站等价覆盖数。新候选须单独复验。

新增独立 Chromium MV3 扩展源码 `extensions/rhmath-local/`，仅弹窗内文本摘要/统计/JSON格式化，无站点访问权限，不计入网页候选入口；尚未上架或完成浏览器安装验收。

第二十五批额外辅助入口：local-record-lookup仅查询用户自填对照表；ipv4-scope仅检查IPv4部分特殊地址段。均不视为真实邮编/区号/IP归属地查询，原站相关缺失项保留。

第二十八批额外 image-mask 仅使用用户提供的同尺寸灰度遮罩，保留人像分割为缺失；没有取得经核验的模型权重、分发许可与真实推理验收前，不宣称AI抠图已实现。

## 第三十批逐项覆盖快照（按分类及名称去重）

| 分类 | 原站独立项 | 对应实现（既有标记） | 部分或候选 | 缺失 |
|---|---:|---:|---:|---:|
| 图片 | 52 | 3 | 37 | 12 |
| PDF | 19 | 7 | 12 | 0 |
| 数据换算 | 13 | 7 | 6 | 0 |
| 生活娱乐 | 26 | 3 | 11 | 12 |
| 教育 | 16 | 0 | 11 | 5 |
| 文本 | 7 | 0 | 6 | 1 |
| 文档 | 9 | 0 | 9 | 0 |
| 开发 | 20 | 9 | 11 | 0 |
| 视频 | 2 | 0 | 2 | 0 |
| 合计 | 164 | 29 | 105 | 30 |

此为覆盖文档状态统计，不是最新浏览器全部通过或等价覆盖认证；特别是第28、29批页面曾因txt初始化顺序导致工具箱启动失败，本轮修复并加入入口模块初始化回归，待真实浏览器复验。独立候选入口171（156本地+15私有），不能替代164项去重覆盖统计。

第三十一批增加私有 `portrait-mask` ONNX CPU 推理适配候选，默认无模型不可用。管理员必须审查模型许可、来源、预处理契约及实际人像准确率，固定SHA-256并显式启用；合成网络测试仅验证推理/遮罩管线，不代表语义分割效果。原站人像分割仍标记缺失。当前172网页候选入口（156本地+16私有）。

第三十三批新增 `portrait-selfie`：Google MediaPipe Selfie Segmenter square 官方固定 v1（Apache-2.0，249537字节），LiteRT 本机私有服务推理；真实公开样本CI尚待结果。未将人像分割缺失状态提前改为通过；无模型配置默认拒绝。173网页候选（156本地+17私有）。
