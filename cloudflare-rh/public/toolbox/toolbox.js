import {TOOLS,execute} from './toolbox-core.js';
import {filterToolDirectory,toolDirectoryHref,resolveToolDirectoryEntry} from './toolbox-navigation.js';
import {captureScreen,videoGif} from './toolbox-video.js';
const image=(id,title,...fields)=>({id,category:'image',title,inputs:[{label:'图片（静态输出，GIF仅首帧）',type:'file',value:''},...fields.map(([label,value])=>({label,value,type:'text'}))]});
const txt=(label,value='')=>({label,value,type:'text'});
const IMAGE_TOOLS=[
 {id:'image-mask',category:'image',title:'灰度遮罩抠图（提供遮罩，非AI）',inputs:[{label:'两张相同尺寸图片：原图在前、遮罩在后',type:'image-files',value:''},txt('遮罩方向 normal/invert','normal')]},
 image('image-sharpen','图片锐化（传统边缘增强）',['强度 0–200','50'],['阈值 0–100','10']),
 image('image-comic','卡通描边滤镜（非AI）',['色阶 2–16','6'],['边缘阈值 5–255','40']),
 image('image-avatar-frame','头像挂饰（圆形/方形边框）',['输出边长 px','400'],['边框宽 px','12'],['边框颜色 HEX','#336699'],['形状 circle/square','circle']),
 image('image-foreground','取样前景分割（非AI，连通颜色）',['前景点 X','5'],['前景点 Y','5'],['背景点 X','0'],['背景点 Y','0'],['偏向前景 -100–100','0']),
 image('image-repair-rect','小选区插值修复（非AI）',['左 px','8'],['上 px','8'],['宽 px','4'],['高 px','4'],['迭代 10–200','80']),
 image('image-chroma-smooth','彩色摩尔纹抑制（色度平滑）',['半径 1–6','2'],['强度 0–100','100']),
 {id:'image-stitch',category:'image',title:'多图拼接（横向/纵向）',inputs:[{label:'2–12张图片，按选择顺序',type:'image-files',value:''},{label:'方向 horizontal/vertical',type:'text',value:'horizontal'},{label:'间隔 px',type:'text',value:'8'},{label:'背景 HEX',type:'text',value:'#FFFFFF'}]},
 image('image-background','纯色背景去除（边缘连通，非AI）',['背景 HEX','#FFFFFF'],['颜色容差 0–255','20']),
 image('image-oil','油画滤镜（局部色阶）',['半径 1–4','2'],['色阶 4–32','16']),
 image('image-denoise','图片中值去噪（非AI修复）',['半径 1–2','1']),
 image('image-perspective','文档图片四点透视矫正',['角点 左上;右上;右下;左下（x,y）','0,0;99,0;99,99;0,99'],['输出宽 px','100'],['输出高 px','100']),
 image('image-format','图片格式转换',['输出 png/jpeg/webp/bmp','png']),
 image('image-compress','图片质量压缩',['输出 jpeg/webp','jpeg'],['质量 0.05–1','0.7']),
 image('image-resize','图片尺寸调整',['宽 px','800'],['高 px','600']),
 image('image-grayscale','图片灰度化'),
 image('image-pixelate','图片像素化',['像素块','12']),
 image('image-rotate','图片旋转',['顺时针角度','90']),
 image('image-flip','图片翻转',['horizontal / vertical','horizontal']),
 image('image-crop','图片裁剪',['左','0'],['上','0'],['宽','100'],['高','100']),
 image('image-grid','九宫格切图'),
 image('image-target','图片目标体积压缩',['输出 jpeg/webp','jpeg'],['目标上限 KiB','100']),
 image('image-ascii','图片转字符画',['列数 8–200','80']),
 image('image-id-photo','证件照尺寸裁剪（无自动抠图）',['宽 px','295'],['高 px','413'],['透明区域背景 HEX','#FFFFFF']),
 image('image-adjust','图片亮度对比度饱和度',['亮度 -100–100','10'],['对比度 -100–100','10'],['饱和度 -100–100','0']),
 image('image-threshold','文档图片黑白扫描（阈值）',['阈值 0–255','128']),
 image('image-caption','表情包文字制作',['底部文字','你好 RHMath'],['字号 px','24'],['文字 HEX','#FFFFFF']),
 image('image-watermark','图片文字水印',['水印文字','RHMath'],['字号 px','24'],['文字 HEX','#FFFFFF'],['不透明度 %','40'])
];
const pdf=(id,title,inputs)=>({id,category:'pdf',title,inputs});
const pdfInput={label:'PDF 文件（20 MB以内）',type:'pdf-file',value:''},range={label:'页码（空白为全部；如 1,3-5）',type:'text',value:''},password={label:'已知PDF打开密码（可空）',type:'password',value:''};
const PDF_TOOLS=[
 pdf('images-to-pdf','多张图片转 PDF（按选择顺序）',[{label:'PNG/JPEG/WebP 图片，最多20张',type:'image-files',value:''}]),
 pdf('pdf-to-images','PDF 逐页转 PNG',[pdfInput,range,password]),
 pdf('pdf-long-image','PDF 转长图 PNG',[pdfInput,range,password]),
 pdf('pdf-html','PDF 转 HTML（图像保版式与提取文本）',[pdfInput,range,password]),
 pdf('pdf-docx','PDF 转 Word（可编辑文本重排）',[pdfInput,range,password]),
 pdf('pdf-xlsx','PDF 转 Excel（逐行文本，非表格识别）',[pdfInput,range,password]),
 pdf('pdf-pptx','PDF 转 PPT（可编辑文本重排）',[pdfInput,range,password]),
 pdf('pdf-extract-images','PDF 提取嵌入图像（解码PNG）',[pdfInput,range,password]),
 pdf('pdf-raster','PDF 转纯图 PDF（有损栅格化）',[pdfInput,range,password]),
 pdf('pdf-compress','PDF 瘦身（有损纯图，全部页面）',[pdfInput,{label:'渲染 DPI（36–150）',type:'text',value:'96'},password,{label:'JPEG 质量（0.1–0.9）',type:'text',value:'0.5'}]),
 pdf('pdf-text','PDF 文本提取（不含 OCR）',[pdfInput,range,password]),
 pdf('pdf-info','PDF 元数据与页数读取',[pdfInput,{...range,label:'页码（此工具忽略）'},password])
];
const pageRange={label:'页码（空白全部；1,3-5，可指定顺序）',type:'text',value:''};
const edit=(id,title,inputs)=>({id,category:'pdf',title,inputs,editor:true});
const PDF_EDIT_TOOLS=[
 edit('pdf-merge','PDF 合并（保留页面对象）',[{label:'PDF 文件，按选择顺序，最多20份',type:'pdf-files',value:''}]),
 edit('pdf-split','PDF 拆分 / 提取指定页',[pdfInput,pageRange]),
 edit('pdf-reorder','PDF 页面管理（重排、删除、重复）',[pdfInput,pageRange]),
 edit('pdf-insert','PDF 跨文件插页',[{label:'先选基础 PDF，再选插入来源 PDF（共两份）',type:'pdf-files',value:''},txt('插在第几页之后（0为开头）','1'),txt('来源页码（可指定顺序）','1')]),
 edit('pdf-sign-appearance','PDF 签名外观（非数字签名）',[pdfInput,pageRange,txt('本人签名文字','RHMath'),txt('左侧位置 %','60'),txt('底部位置 %','8'),txt('签名宽度占页面 %','30')]),
 edit('pdf-rotate','PDF 页面旋转',[pdfInput,pageRange,txt('角度（90度倍数）','90')]),
 edit('pdf-crop','PDF 页面裁剪（点 pt）',[pdfInput,pageRange,txt('左','10'),txt('下','10'),txt('右','10'),txt('上','10')]),
 edit('pdf-resize','PDF 页面尺寸调整（拉伸至指定尺寸）',[pdfInput,pageRange,txt('宽 pt','595.28'),txt('高 pt','841.89')]),
 edit('pdf-number','PDF 加页码',[pdfInput,pageRange,txt('字号 pt','12'),txt('起始页码','1')]),
 edit('pdf-watermark','PDF 添加文字水印',[pdfInput,pageRange,txt('水印文字','RHMath'),txt('宽度占页面百分比','60'),txt('透明度 0.05–1','0.25')]),
 edit('pdf-metadata-edit','修改 PDF 元数据',[pdfInput,txt('标题',''),txt('作者',''),txt('主题',''),txt('关键词，逗号分隔',''),txt('创建者','RHMath')])
];
const REGEX_TOOL={id:'regex',category:'develop',title:'正则表达式校验（独立线程）',inputs:[{label:'正则表达式',type:'textarea',value:'\\d+'},{label:'标志（如 gi）',type:'text',value:'g'},{label:'待匹配文本',type:'textarea',value:'A12 B34'}]};
const MARKDOWN_TOOL={id:'markdown',category:'develop',title:'Markdown 编辑器与 HTML 导出',inputs:[{label:'Markdown（GFM；原始HTML与外部图片仅作文本显示）',type:'textarea',value:'# RHMath\n\n**Markdown** 示例'}]};
const media=(id,title,inputs)=>({id,category:'image',title,inputs,media:true});
const MEDIA_TOOLS=[
 media('qr-generate','二维码生成（短文本）',[{label:'文本或链接（最多106 ASCII字节）',type:'textarea',value:'https://example.org'},txt('每模块像素','8')]),
 media('qr-style','二维码美化（高对比配色）',[{label:'短文本',type:'textarea',value:'RHMath'},txt('每模块像素','8'),txt('前景 HEX','#123456'),txt('背景 HEX','#FFFFFF')]),
 media('qr-card','二维码名片（短 vCard）',[txt('姓名','RHMath'),txt('电话',''),txt('邮箱',''),txt('每模块像素','8')]),
 media('qr-scan','二维码扫描（浏览器接口）',[{label:'二维码图片',type:'file',value:''}]),
 media('gif-compose','GIF 合成（多图）',[{label:'按选择顺序上传2至40张静态图片',type:'image-files',value:''},txt('宽 px','320'),txt('高 px','240'),txt('每帧毫秒','200'),txt('循环次数（0无限）','0')]),
 media('gif-split','GIF 分解（逐帧 PNG）',[{label:'GIF 动图，最多40帧',type:'gif-file',value:''}])
];
const OFFICE_TOOLS=[['docx','Word'],['xlsx','Excel'],['pptx','PPT']].map(([kind,label])=>({id:kind+'-pdf',category:'doc',title:label+' 转 PDF（内容重排，非原版式）',inputs:[{label:'上传 .'+kind+'（8 MB以内）',type:kind+'-file',value:''}]}));
const OCR_TOOLS=[
 {id:'ocr-image',category:'private',title:'图片文字识别（PaddleOCR 私有服务）',inputs:[{label:'PNG/JPEG（4 MiB以内，执行将发送至本站私有服务）',type:'ocr-image-file',value:''}]},
 {id:'ocr-pdf-paddle',category:'private',title:'扫描 PDF 文字与公式识别（PaddleOCR 私有服务）',inputs:[{label:'PDF（4 MiB、10页以内，执行将发送至本站私有服务）',type:'pdf-file',value:''}]},
 {id:'ocr-pdf-mineru',category:'private',title:'扫描 PDF 版面转录（MinerU 私有服务）',inputs:[{label:'PDF（4 MiB、10页以内，执行将发送至本站私有服务）',type:'pdf-file',value:''}]}
].map(t=>({...t,private:true,inputs:[...t.inputs,{label:'本站私有原生服务令牌（仅本次，不是模型 API 密钥）',type:'password',value:''}]}));
const PDF_SECURITY_TOOLS=[
 {id:'pdf-encrypt',title:'PDF 密码加密（AES-256 私有服务）',extra:[{label:'新打开密码（12–64位无空格ASCII）',type:'password',value:''}]},
 {id:'pdf-decrypt',title:'PDF 解密（已知所有者密码，私有服务）',extra:[]}
].map(t=>({...t,category:'private',private:true,security:true,inputs:[{label:'PDF（4 MiB、100页以内）',type:'pdf-file',value:''},{label:'本站私有原生服务令牌（仅本次）',type:'password',value:''},{label:'所有者密码（加密时设新密码；解密时提供已有密码）',type:'password',value:''},...t.extra]}));
const OFFICE_RENDER_TOOLS=[['docx','Word'],['xlsx','Excel'],['pptx','PPT']].map(([kind,label])=>({id:kind+'-render-pdf',category:'private',private:true,officeRender:true,title:label+' 转 PDF（LibreOffice 原生渲染，私有服务）',inputs:[{label:'上传 .'+kind+'（4 MiB以内；不支持宏或外部链接）',type:kind+'-file',value:''},{label:'本站私有原生服务令牌（仅本次）',type:'password',value:''}]}));
const LOCAL_OCR_TOOLS=[
 {id:'local-ocr-table',category:'doc',localOcr:true,title:'图片转 Excel（手动网格 OCR，须核对）',inputs:[{label:'裁剪为表格区域的 PNG/JPEG/WebP（8 MiB）',type:'ocr-image-file',value:''},txt('语言 eng / chi_sim / chi_sim+eng','chi_sim+eng'),txt('横线位置百分数（行边界）','0,50,100'),txt('竖线位置百分数（列边界）','0,50,100')]},
 {id:'local-ocr-image',category:'image',localOcr:true,title:'图片 OCR（本机中英文）',inputs:[{label:'PNG/JPEG/WebP（8 MiB以内）',type:'ocr-image-file',value:''},txt('语言 eng / chi_sim / chi_sim+eng','chi_sim+eng')]},
 {id:'local-ocr-pdf',category:'pdf',localOcr:true,title:'扫描 PDF OCR（本机中英文，最多5页）',inputs:[{label:'PDF（8 MiB以内）',type:'pdf-file',value:''},txt('语言 eng / chi_sim / chi_sim+eng','chi_sim+eng'),txt('1至5个明确页码，以逗号分隔','1'),password]}
];
const LANGUAGE_TOOLS=[
 {id:'pronunciation-lookup',category:'education',language:true,title:'汉字读音查询（多音字与语境拼音）',inputs:[txt('汉字或词语（1–40字）','重庆银行'),txt('声调 symbol/num/none','symbol')]},
 {id:'simplified-traditional',category:'text',language:true,title:'简体繁体转换（OpenCC 地区词汇）',inputs:[{label:'待转换文字',type:'textarea',value:'汉语与软件'},txt('来源 cn/t/tw/twp/hk','cn'),txt('目标 cn/t/tw/twp/hk','t')]},
 {id:'chinese-pinyin',category:'text',language:true,title:'文字转拼音（多音字词典）',inputs:[{label:'中文文本',type:'textarea',value:'重庆银行'},txt('声调 symbol/num/none','symbol')]},
 {id:'local-speech',category:'text',language:true,speech:true,title:'文本转语音（设备本地朗读，不导出音频）',inputs:[{label:'朗读文本（最多2000字符）',type:'textarea',value:'你好，欢迎使用若水工具箱。'},txt('语言 zh-CN/zh-TW/en-US/en-GB','zh-CN'),txt('语速 0.5–2','1'),txt('音调 0.5–2','1')]}
];
const VIDEO_TOOLS=[
 {id:'screen-record',category:'video',video:true,title:'在线录屏（本机，无音频）',inputs:[txt('最长秒数（1–120）','30'),txt('帧率（5–30）','15')]},
 {id:'video-gif',category:'video',video:true,title:'视频转 GIF（片段采样）',inputs:[{label:'MP4/WebM/MOV（40 MiB以内）',type:'video-file',value:''},txt('开始秒','0'),txt('结束秒','2'),txt('采样帧率 1–10','5'),txt('宽度 px 32–640','320')]}
];
const EDUCATION_TOOLS=[
 {id:'periodic-table',category:'education',education:true,title:'元素周期表（118元素查询与下载）',inputs:[txt('元素名/符号/原子序数；如 周期4,族8 / 57-71 / 镧系；空白显示全部','')]},
 {id:'mind-map',category:'education',education:true,title:'便捷思维导图（缩进大纲转 PNG）',inputs:[{label:'每级两个空格，最多40节点',type:'textarea',value:'学习计划\n  数学\n    微积分\n    线性代数\n  物理'}]},
 {id:'handwriting',category:'education',education:true,title:'字帖生成（田字格/米字格 A4 PDF）',inputs:[{label:'1–40个汉字',type:'textarea',value:'天地玄黄宇宙洪荒'},txt('格型 tian/mi','tian'),txt('每字示范格数 1–4','3')]}
];
const OFFICE_FORMAT_TOOLS=[['docx','Word','ODT'],['xlsx','Excel','ODS'],['pptx','PPT','ODP']].flatMap(([kind,label,target])=>[
 {id:kind+'-odf',title:label+' 转 '+target+'（私有服务）'},
 {id:kind+'-compress',title:label+' 文档无损压缩（私有服务）'}
].map(t=>({...t,category:'private',private:true,officeRender:true,inputs:[{label:'上传 .'+kind+'（4 MiB以内）',type:kind+'-file',value:''},{label:'本站私有原生服务令牌（仅本次）',type:'password',value:''}]})));
const LED_TOOL={id:'led-sign',category:'life',led:true,title:'手持弹幕 LED（本机滚动显示）',inputs:[txt('单行文字','欢迎使用 RHMath'),txt('文字颜色 HEX','#00FF99'),txt('背景颜色 HEX','#101010'),txt('滚动速度 px/s','100')]};
const FILE_AUDIT_TOOLS=[
 {id:'file-audit',category:'develop',fileAudit:true,title:'文件头与SHA-256检查（非杀毒）',inputs:[{label:'本机文件（32 MiB以内）',type:'audit-file',value:''},txt('预期 SHA-256（可选，64位十六进制）','')]},
 {id:'apk-audit',category:'develop',fileAudit:true,title:'APK安装包结构检查（不验证签名）',inputs:[{label:'APK（32 MiB以内）',type:'apk-file',value:''},txt('预期 SHA-256（可选，64位十六进制）','')]}
];
const YAML_TOOLS=[
 {id:'yaml-to-json',category:'develop',yaml:true,title:'YAML 转 JSON（安全子集）',inputs:[{label:'YAML（最多4万字符，不支持锚点、标签及合并）',type:'textarea',value:'name: RHMath\nitems:\n  - 1\n  - 2'}]},
 {id:'json-to-yaml',category:'develop',yaml:true,title:'JSON 转 YAML（安全子集）',inputs:[{label:'JSON（最多4万字符）',type:'textarea',value:'{"name":"RHMath","items":[1,2]}'}]}
];
const DOCUMENT_FIELD_TOOLS=[['invoice-fields','发票字段提取'],['waybill-fields','运单字段提取'],['business-card-fields','名片字段提取'],['license-fields','营业执照字段提取'],['container-fields','集装箱编号提取'],['identity-fields','身份证字段提取（号码隐藏）'],['bank-card-fields','银行卡字段提取（号码隐藏）'],['passport-fields','护照字段提取（号码隐藏）'],['regional-permit-fields','港澳台证件字段提取（号码隐藏）'],['vehicle-document-fields','车辆证件字段提取（号牌隐藏）'],['bank-receipt-fields','银行回单字段提取'],['tax-receipt-fields','完税证明字段提取'],['medical-receipt-fields','医疗票据金额提取'],['ride-receipt-fields','网约车行程单字段提取']].map(([id,title])=>({id,category:'image',documentFields:true,localOcr:true,title:title+'（本机 OCR / 文本，须核对）',inputs:[{label:'可选：PNG/JPEG/WebP 图片（8 MiB以内）',type:'ocr-image-file',value:''},txt('语言 eng / chi_sim / chi_sim+eng','chi_sim+eng'),{label:'或粘贴每行“标签: 值”的文本（与图片二选一）',type:'textarea',value:''}]}));
const PORTRAIT_TOOL={id:'portrait-mask',category:'private',private:true,portrait:true,title:'模型抠图（私有 ONNX，管理员配置后可用）',inputs:[{label:'PNG/JPEG（4 MiB、200万像素以内；发送至本站私有服务）',type:'ocr-image-file',value:''},{label:'本站私有原生服务令牌（仅本次）',type:'password',value:''}]};
const SELFIE_TOOL={...PORTRAIT_TOOL,id:'portrait-selfie',title:'AI 人像抠图（MediaPipe 私有服务，须启用）'};
const PDF_SEARCH_TOOL={id:'pdf-local-search',category:'life',pdfSearch:true,title:'本地 PDF 文件搜索（最多5份，非互联网）',inputs:[{label:'PDF文件（最多5份，总40 MiB，不支持加密）',type:'pdf-files',value:''},txt('搜索词（2–120字符）','关键词'),txt('大小写 ignore/exact','ignore')]};
const STEG_TOOLS=[
 {id:'image-steg-hide',category:'image',steg:true,title:'图片隐写（加密文本或小文件）',inputs:[{label:'载体PNG/JPEG/WebP（输出PNG，不可重新压缩）',type:'ocr-image-file',value:''},{label:'秘密文字（与文件二选一）',type:'textarea',value:''},{label:'或秘密文件（128 KiB以内）',type:'audit-file',value:''},{label:'口令（12–256字符，不保存）',type:'password',value:''}]},
 {id:'image-steg-reveal',category:'image',steg:true,title:'图片隐写提取（若水PNG）',inputs:[{label:'本工具生成的未修改PNG',type:'ocr-image-file',value:''},{label:'口令（12–256字符，不保存）',type:'password',value:''}]},
 {id:'text-steg-hide',category:'text',steg:true,title:'文字隐写（加密文字）',inputs:[{label:'载体文字',type:'textarea',value:'示例文字'},{label:'秘密文字（4000 UTF-8字节以内）',type:'textarea',value:''},{label:'口令（12–256字符，不保存）',type:'password',value:''}]},
 {id:'text-steg-reveal',category:'text',steg:true,title:'文字隐写提取（若水格式）',inputs:[{label:'本工具生成的完整隐写文字',type:'textarea',value:''},{label:'口令（12–256字符，不保存）',type:'password',value:''}]}
];
const CONTRACT_VERIFY_TOOL={id:'contract-verify',category:'private',private:true,verifySignature:true,contractVerify:true,title:'合同 PDF 验签（完整性及指纹核对）',inputs:[{label:'已签名PDF（4 MiB以内，不需要私钥）',type:'pdf-file',value:''},{label:'本站私有原生服务令牌（仅本次）',type:'password',value:''},txt('可选：独立可信原文件SHA-256（64位）',''),txt('可选：独立可信签名证书SHA-256（64位）','')]};
const GEO_IP_TOOL={id:'geo-ip-country',category:'life',geoIp:true,title:'IP归属地查询（IPv4/IPv6，国家或地区）',inputs:[txt('IP地址（本地查询，不上传查询值）','1.0.0.1')]};
const ALL_TOOLS=[GEO_IP_TOOL,CONTRACT_VERIFY_TOOL,...STEG_TOOLS,PDF_SEARCH_TOOL,SELFIE_TOOL,PORTRAIT_TOOL,...DOCUMENT_FIELD_TOOLS,...YAML_TOOLS,...FILE_AUDIT_TOOLS,LED_TOOL,...OFFICE_FORMAT_TOOLS,...EDUCATION_TOOLS,...VIDEO_TOOLS,...LANGUAGE_TOOLS,...LOCAL_OCR_TOOLS,...TOOLS,...IMAGE_TOOLS,...MEDIA_TOOLS,...PDF_TOOLS,...PDF_EDIT_TOOLS,...OFFICE_TOOLS,REGEX_TOOL,MARKDOWN_TOOL,...OCR_TOOLS,...PDF_SECURITY_TOOLS,...OFFICE_RENDER_TOOLS,{id:'pdf-verify-signature',category:'private',private:true,verifySignature:true,title:'PDF 数字签名验签（完整性与覆盖范围）',inputs:[{label:'已签名PDF（4 MiB以内；不需要私钥）',type:'pdf-file',value:''},{label:'本站私有原生服务令牌（仅本次）',type:'password',value:''}]}];
let markdownTimer;
async function markdownPreview(g){
 try{const {renderMarkdown}=await import('/toolbox/markdown.mjs');if(g!==generation||active?.id!=='markdown')return;
 const output=renderMarkdown(inputs[0].value);
 const doc=new DOMParser().parseFromString(output.body,'text/html');
 $('markdownPreview').replaceChildren(...Array.from(doc.body.childNodes).map(n=>document.importNode(n,true)));
 $('markdownPreview').hidden=false;$('result').textContent=output.html;$('copy').disabled=false;$('download').disabled=false;$('status').textContent='完成（本机计算）';
 }catch(e){if(g===generation)$('status').textContent=String(e.message||e).slice(0,300)}
}
function scheduleMarkdown(){clearTimeout(markdownTimer);$('markdownPreview').hidden=true;$('markdownPreview').replaceChildren();if(active?.id==='markdown'){const g=generation;markdownTimer=setTimeout(()=>markdownPreview(g),200)}}

let regexCancel=null;
function regexRun(values){return new Promise((resolve,reject)=>{
 const worker=new Worker('/toolbox/toolbox-regex-worker.js');
 const finish=(err,value)=>{clearTimeout(timer);worker.terminate();regexCancel=null;err?reject(Error(err)):resolve(JSON.stringify(value,null,2))};
 const timer=setTimeout(()=>finish('正则匹配超时，已停止独立线程'),1500);
 regexCancel=()=>finish('已取消');
 worker.onmessage=({data})=>data?.ok?finish(null,data.matches):finish(data?.error||'匹配失败');
 worker.onerror=()=>finish('正则线程加载失败');
 worker.postMessage({pattern:values[0],flags:values[1],input:values[2]});
})}
const $=id=>document.getElementById(id),node=(tag,t)=>{const el=document.createElement(tag);if(t!==undefined)el.textContent=t;return el};
const labels={data:'数据换算',text:'文本',develop:'开发',life:'生活',education:'教育',image:'图片',pdf:'PDF',doc:'文档',video:'视频',private:'私有服务（需授权）'};
let active=null,inputs=[],generation=0,urls=[],ocrController=null;
function cancelOcr(){ocrController?.abort();ocrController=null}
function clearFiles(){for(const url of urls)URL.revokeObjectURL(url);urls=[];$('files').replaceChildren()}
window.addEventListener('pagehide',()=>{cancelOcr();clearFiles();if(active?.private)for(const input of inputs)if(input.type==='password')input.value='' });
function markSelected(){for(const b of $('catalog').querySelectorAll('button[data-tool-id]'))b.setAttribute('aria-pressed',String(b.dataset.toolId===active?.id))}
function list(){
 const rows=filterToolDirectory(ALL_TOOLS,$('query').value,$('category').value,labels);
 $('catalog').replaceChildren(...rows.map(t=>{const b=node('button',t.title);b.type='button';b.dataset.toolId=t.id;b.onclick=()=>select(t);return b}));
 markSelected();
 const local=rows.filter(t=>!t.private).length,remote=rows.length-local;
 $('count').textContent=local+' 项本地工具'+(remote?' + '+remote+' 项私有服务工具':'')+(rows.length?'':'；请更换关键词或分类。');
}
function select(tool){if(active===tool)return;generation++;cancelOcr();regexCancel?.();clearFiles();active=tool;inputs=[];$('title').textContent=tool.title;$('fields').replaceChildren();$('result').textContent='';$('status').textContent='';$('run').disabled=false;$('copy').disabled=true;$('download').disabled=true;for(const field of tool.inputs){const label=node('label',field.label),input=node(field.type==='textarea'?'textarea':'input');if(input.tagName==='INPUT')input.type=['pdf-file','pdf-files','image-files','gif-file','docx-file','xlsx-file','pptx-file','ocr-image-file','video-file','audit-file','apk-file'].includes(field.type)?'file':field.type;if(field.type==='file')input.accept='image/png,image/jpeg,image/webp,image/gif,image/bmp';else if(['docx-file','xlsx-file','pptx-file'].includes(field.type))input.accept='.'+field.type.split('-')[0];else if(field.type==='ocr-image-file')input.accept=tool.localOcr?'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp':'image/png,image/jpeg,.png,.jpg,.jpeg';else if(field.type==='audit-file')input.accept='*/*';else if(field.type==='apk-file')input.accept='.apk,application/vnd.android.package-archive';else if(field.type==='video-file')input.accept='video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov';else if(field.type==='gif-file')input.accept='image/gif';else if(field.type==='pdf-file'||field.type==='pdf-files'){input.accept='application/pdf,.pdf';input.multiple=field.type==='pdf-files'}else if(field.type==='image-files'){input.accept='image/png,image/jpeg,image/webp';input.multiple=true}else input.value=field.value;if(field.type==='password'){input.autocomplete='off';input.spellcheck=false}input.maxLength=tool.id==='school-list-import'&&field.type==='textarea'?2000000:200000;input.oninput=()=>{generation++;cancelOcr();regexCancel?.();clearFiles();$('result').textContent='';$('status').textContent='';$('copy').disabled=true;$('download').disabled=true;$('run').disabled=false;scheduleMarkdown()};label.append(input);$('fields').append(label);inputs.push(input)}$('workbench').hidden=false;const href=toolDirectoryHref(tool.id);$('toolLink').href=href;history.replaceState(null,'',href);markSelected();scheduleMarkdown()}
$('query').oninput=list;$('category').onchange=list;
function clearDirectorySearch(){$('query').value='';$('category').value='';list();$('query').focus()}
$('clearDirectorySearch').onclick=clearDirectorySearch;
$('query').onkeydown=e=>{if(e.key==='Escape'&&($('query').value||$('category').value)){e.preventDefault();clearDirectorySearch()}};
for(const [value,label] of Object.entries(labels)){const o=node('option',label);o.value=value;$('category').append(o)}
$('run').onclick=async()=>{if(!active)return;const g=++generation,id=active.id;$('run').disabled=true;$('copy').disabled=true;$('download').disabled=true;$('result').textContent='';try{clearFiles();if(active.private){
 const file=inputs[0].files[0],token=inputs[1].value,security=active.security,officeRender=active.officeRender,verifySignature=active.verifySignature,contractVerify=active.contractVerify,expectedFileSha=contractVerify?inputs[2].value:'',expectedCertificateSha=contractVerify?inputs[3].value:'',portrait=active.portrait,ownerPassword=security?inputs[2].value:undefined,userPassword=security?inputs[3]?.value:undefined;for(const input of inputs)if(input.type==='password')input.value='';
 if(!file)throw Error('请选择需要识别的文件');
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('请输入私有原生服务令牌（不是模型 API 密钥）');
 if(location.protocol!=='https:')throw Error('需要 HTTPS 私有原生服务');
 if(!confirm(portrait?'将所选图片发送至本站私有模型服务 '+location.origin+'？需要管理员配置经审查的模型，服务端可接触原图；仅处理有权使用的图片。':security?'将所选PDF和密码发送至本站私有服务 '+location.origin+'？仅处理有权修改的文档；服务端可接触明文，签名PDF不支持。' :officeRender?'将所选 Office 文档发送至本站私有转换服务 '+location.origin+'？需要管理员启用，转换版式须核对。':verifySignature?'将PDF发送至本站私有验签服务 '+location.origin+'？只检查完整性及覆盖范围，不上传私钥、不确认身份或法律效力。':'将所选文件发送至本站私有 OCR 服务 '+location.origin+'？请确认有权处理该资料。识别文字和公式需要人工核对。'))throw Error('未授权发送文件');
 const controller=new AbortController();ocrController=controller;const timer=setTimeout(()=>controller.abort(),185000);
 try{const {toolboxOcr,toolboxPdfSecurity,toolboxOfficeRender,toolboxPdfVerify,toolboxContractVerify,toolboxPortrait}=await import('/toolbox/ocr.mjs');if(g!==generation)return;if(portrait){$('status').textContent=id==='portrait-selfie'?'私有 LiteRT 人像推理中…':'私有 ONNX 模型推理中…';const item=await toolboxPortrait(file,{origin:location.origin,token,consent:true,signal:controller.signal,mode:id});if(g!==generation)return;const url=URL.createObjectURL(item.blob);urls.push(url);const a=node('a',item.name+' · '+item.blob.size+' 字节');a.href=url;a.download=item.name;const preview=node('img');preview.src=url;preview.alt='模型遮罩结果';$('files').append(preview,a);$('status').textContent='完成（管理员配置模型，须检查遮罩）';return}if(verifySignature){$('status').textContent='PDF 验签中…';const report=await (contractVerify?toolboxContractVerify:toolboxPdfVerify)(file,{origin:location.origin,token,consent:true,signal:controller.signal,...(contractVerify?{expectedFileSha,expectedCertificateSha}:{})});if(g!==generation)return;$('result').textContent=report;$('status').textContent='完成（仅密码学完整性及覆盖范围，不证明身份）';$('copy').disabled=false;$('download').disabled=false;return}if(security||officeRender){$('status').textContent=security?'私有 PDF 安全处理中…':'LibreOffice 原生渲染中…';const options={origin:location.origin,token,consent:true,ownerPassword,userPassword,signal:controller.signal};const item=await (security?toolboxPdfSecurity:toolboxOfficeRender)(id,file,options);if(g!==generation)return;const url=URL.createObjectURL(item.blob);urls.push(url);const a=node('a',item.name+' · '+item.blob.size+' 字节');a.href=url;a.download=item.name;$('files').append(a);$('status').textContent=security?'完成（私有 PDF 密码处理）':id.endsWith('-compress')?'完成（文档无损压缩）':id.endsWith('-odf')?'完成（OpenDocument 转换，须核对版式）':'完成（LibreOffice 渲染，须核对版式）';return}$('status').textContent='私有 OCR 识别中…';const result=await toolboxOcr(id,file,{origin:location.origin,token,consent:true,signal:controller.signal});if(g!==generation)return;$('result').textContent=result;$('status').textContent='完成（私有 OCR 转录，须核对）';$('copy').disabled=false;$('download').disabled=false}
 finally{clearTimeout(timer);if(ocrController===controller)ocrController=null}return;
 }if(active.yaml){const w=new Worker(new URL('./toolbox-yaml-worker.js',import.meta.url),{type:'module'});const result=await new Promise((resolve,reject)=>{let done=false;const finish=(err,value)=>{if(done)return;done=true;clearTimeout(timer);w.terminate();regexCancel=null;err?reject(Error(err)):resolve(value)};const timer=setTimeout(()=>finish('YAML 转换超时，已停止'),5000);regexCancel=()=>finish('已取消');w.onmessage=e=>e.data?.ok?finish(null,e.data.result):finish(e.data?.error||'转换失败');w.onerror=()=>finish('YAML 运行时加载失败');w.postMessage({id,source:inputs[0].value})});if(g!==generation)return;$('result').textContent=result;$('status').textContent='完成（本机安全子集转换）';$('copy').disabled=false;$('download').disabled=false;return}if(active.steg){const values=inputs.map(i=>i.type==='file'?i.files[0]:i.value);for(const input of inputs)if(input.type==='password')input.value='';const {textHide,textReveal,imageSteg}=await import('./toolbox-steg.js');if(g!==generation)return;const r=id==='text-steg-hide'?{text:await textHide(...values)}:id==='text-steg-reveal'?{text:await textReveal(...values)}:await imageSteg(id,id==='image-steg-reveal'?[values[0],'',null,values[1]]:values);if(g!==generation)return;if(r.item){const url=URL.createObjectURL(r.item.blob);urls.push(url);const a=node('a',r.item.name+' · '+r.item.blob.size+' 字节');a.href=url;a.download=r.item.name;$('files').append(a)}else{$('result').textContent=r.text;$('copy').disabled=false;$('download').disabled=false}$('status').textContent='完成（本机加密隐写；仅本工具格式，编辑或压缩可能破坏负载）';return }if(active.geoIp){const w=new Worker(new URL('./toolbox-geo-ip.js',import.meta.url),{type:'module'});const result=await new Promise((resolve,reject)=>{let done=false;const finish=(err,value)=>{if(done)return;done=true;clearTimeout(timer);w.terminate();regexCancel=null;err?reject(Error(err)):resolve(value)};const timer=setTimeout(()=>finish('归属数据库查询超时'),60000);regexCancel=()=>finish('已取消');w.onmessage=e=>e.data?.ok?finish(null,e.data.result):finish(e.data?.error||'查询失败');w.onerror=()=>finish('查询Worker加载失败');w.postMessage({address:inputs[0].value})});if(g!==generation)return;$('result').textContent=JSON.stringify(result,null,2);const attribution=node('a','IP Geolocation by DB-IP');attribution.href='https://db-ip.com';attribution.target='_blank';attribution.rel='noopener noreferrer';$('files').append(attribution);$('status').textContent=result.status==='ambiguous'?'数据冲突：当前地址有多个地区覆盖，无法确定归属':'完成（本机国家或地区级参考）'+(result.conflictingRanges?'；快照含其他重叠区间，详见报告':'');$('copy').disabled=false;$('download').disabled=false;return}if(active.pdfSearch){const controller=new AbortController();ocrController=controller;const timer=setTimeout(()=>controller.abort(),120000);try{const {searchLocalPdfs}=await import('./toolbox-pdf.js');if(g!==generation)return;const result=await searchLocalPdfs(Array.from(inputs[0].files),inputs[1].value,inputs[2].value,{signal:controller.signal,progress:t=>{if(g===generation)$('status').textContent=t}});if(g!==generation)return;$('result').textContent=result;$('status').textContent='完成（本地 PDF 文字搜索）';$('copy').disabled=false;$('download').disabled=false}finally{clearTimeout(timer);if(ocrController===controller)ocrController=null}return}if(active.fileAudit){const {auditFile}=await import('./toolbox-file-audit.js');if(g!==generation)return;const result=await auditFile(id,inputs[0].files[0],inputs[1].value);if(g!==generation)return;$('result').textContent=result;const checksum=JSON.parse(result).checksumStatus;$('status').textContent=checksum==='matched'?'SHA-256 匹配（非来源或安全认证）':checksum==='mismatch'?'SHA-256 不匹配：请勿将此文件视为预期原件':'完成（未提供预期摘要，非安全认证）';$('copy').disabled=false;$('download').disabled=false;return}if(active.led){cancelOcr();const controller=new AbortController();ocrController=controller;const {startLed}=await import('./toolbox-life.js');if(g!==generation)return;startLed(inputs.map(i=>i.value),$('files'),controller.signal);$('status').textContent='本机弹幕已开启，可暂停或全屏';return}if(active.education){const {educationRun}=await import('./toolbox-education.js');if(g!==generation)return;const output=await educationRun(id,inputs.map(i=>i.value));if(g!==generation)return;for(const item of output){const url=URL.createObjectURL(item.blob);urls.push(url);const a=node('a',item.name+' · '+item.blob.size+' 字节');a.href=url;a.download=item.name;if(item.blob.type==='image/png'){const img=node('img');img.src=url;img.alt=item.name;$('files').append(img)}$('files').append(a)}$('status').textContent='完成（本机教育工具）';return}if(active.video){const controller=new AbortController(),stopController=new AbortController();ocrController=controller;const stop=node('button',id==='screen-record'?'停止录屏并保存':'取消转换');stop.type='button';stop.onclick=()=>id==='screen-record'?stopController.abort():controller.abort();$('files').append(stop);const options={signal:controller.signal,stopSignal:stopController.signal,progress:t=>{if(g===generation)$('status').textContent=t}};try{const values=inputs.map(i=>i.type==='file'?i.files[0]:i.value);const item=await (id==='screen-record'?captureScreen:videoGif)(values,options);if(g!==generation)return;stop.remove();const url=URL.createObjectURL(item.blob);urls.push(url);const a=node('a',item.name+' · '+item.blob.size+' 字节');a.href=url;a.download=item.name;if(item.blob.type==='image/gif'){const img=node('img');img.src=url;img.alt='GIF预览';$('files').append(img)}$('files').append(a);$('status').textContent='完成（本机媒体处理）'}finally{stop.remove();if(ocrController===controller)ocrController=null}return}if(active.language){const {languageConvert,speakLocal}=await import('./toolbox-language.js');if(g!==generation)return;if(active.speech){const controller=new AbortController();ocrController=controller;const stop=node('button','停止朗读');stop.type='button';stop.onclick=()=>controller.abort();$('files').append(stop);try{const result=await speakLocal(inputs.map(i=>i.value),{signal:controller.signal,progress:t=>{if(g===generation)$('status').textContent=t}});if(g===generation)$('status').textContent=result}finally{stop.remove();if(ocrController===controller)ocrController=null}return}const result=await languageConvert(id,inputs.map(i=>i.value));if(g!==generation)return;$('result').textContent=result;$('status').textContent='完成（本机文字转换）';$('copy').disabled=false;$('download').disabled=false;return}if(active.documentFields){const controller=new AbortController();ocrController=controller;const timer=setTimeout(()=>controller.abort(),180000);try{const {documentFields}=await import('./toolbox-document-fields.js');if(g!==generation)return;const report=await documentFields(id,inputs.map(i=>i.type==='file'?i.files[0]:i.value),{signal:controller.signal,progress:t=>{if(g===generation)$('status').textContent=t}});if(g!==generation)return;$('result').textContent=JSON.stringify(report,null,2);$('status').textContent='完成（本机字段候选，须人工核对）';$('copy').disabled=false;$('download').disabled=false}finally{clearTimeout(timer);if(ocrController===controller)ocrController=null}return}if(active.localOcr){const controller=new AbortController();ocrController=controller;const timer=setTimeout(()=>controller.abort(),180000);try{const {localOcr}=await import('./toolbox-local-ocr.js');if(g!==generation)return;const result=await localOcr(id,inputs.map(i=>i.type==='file'?i.files[0]:i.value),{signal:controller.signal,progress:t=>{if(g===generation)$('status').textContent=t}});if(g!==generation)return;if(id==='local-ocr-table'){const item=result.item,url=URL.createObjectURL(item.blob);urls.push(url);const a=node('a',item.name+' · '+item.blob.size+' 字节');a.href=url;a.download=item.name;$('files').append(a);$('result').textContent=JSON.stringify({scope:'手动网格分区识别，所有单元格均为文本，须人工核对',rows:result.cells},null,2);$('status').textContent='完成（本机表格 OCR，须核对）'}else{$('result').textContent=result;$('status').textContent='完成（本机 OCR 转录，须核对）'}$('copy').disabled=false;$('download').disabled=false}finally{clearTimeout(timer);if(ocrController===controller)ocrController=null}return}if(id==='markdown'){clearTimeout(markdownTimer);await markdownPreview(g);return}if(active.category==='image'||active.category==='pdf'||active.category==='doc'){
 const isPdf=active.category==='pdf',isDoc=active.category==='doc';
 const process=isDoc?async(id,values)=>{const {officeToPdf}=await import('/toolbox/office.mjs'),{jpegPdf}=await import('./toolbox-pdf.js');return officeToPdf(id.split('-')[0],values[0],jpegPdf)}:isPdf?(active.editor?(await import('./toolbox-pdf-edit.js')).processPdfEdit:(await import('./toolbox-pdf.js')).processPdf):active.media?(await import('./toolbox-media.js')).processMedia:(await import('./toolbox-image.js')).processImage;
 if(g!==generation)return;
 const output=await process(id,inputs.map(i=>i.type==='file'?(i.multiple?Array.from(i.files):i.files[0]):i.value));
 if(g!==generation)return;
 for(const item of output){const url=URL.createObjectURL(item.blob);urls.push(url);const a=node('a',item.name+' · '+item.blob.size+' 字节');a.href=url;a.download=item.name;const p=node('p');if(item.preview||item.blob.type.startsWith('image/')){const preview=node('img');preview.src=url;preview.alt=item.name;p.append(preview)}p.append(a);$('files').append(p)}
 $('status').textContent=isDoc?'完成（本机文档内容重排）':isPdf?'完成（本机PDF处理）':'完成（本机图像处理）';return;
}
const values=inputs.map(i=>i.value);const result=await (id==='regex'?regexRun(values):execute(id,values));if(g!==generation)return;$('result').textContent=result;$('status').textContent='完成（本机计算）';$('copy').disabled=false;$('download').disabled=false}catch(e){if(g===generation)$('status').textContent=String(e.message||e).slice(0,300)}finally{if(g===generation)$('run').disabled=false}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('result').textContent);$('status').textContent='已复制'}catch{$('status').textContent='剪贴板不可用，请手动选中结果复制'}};
$('download').onclick=()=>{const url=URL.createObjectURL(new Blob([$('result').textContent],{type:active.id==='markdown'?'text/html;charset=utf-8':'text/plain;charset=utf-8'})),a=node('a');a.href=url;a.download=active.id+(active.id==='markdown'?'.html':active.id==='yaml-to-json'||active.verifySignature||active.documentFields||active.pdfSearch||active.id==='pronunciation-lookup'||active.geoIp||active.id==='postal-code-lookup'?'.json':active.id==='json-to-yaml'?'.yaml':active.private?'.md':'.txt');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
list();const selected=resolveToolDirectoryEntry(ALL_TOOLS,location.search);if(selected)select(selected);else if(new URLSearchParams(location.search).has('tool'))$('count').textContent+='；指定工具不存在或链接无效，请从目录选择。';
