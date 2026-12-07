// Private tool artifacts are handled as bytes and text, never inserted as executable HTML.
const engines={pandoc:'Pandoc',mineru:'MinerU',paddleocr:'PaddleOCR',sage:'SageMath',lean:'Lean 4',plotly:'Plotly',office:'Office','pdf-encrypt':'pikepdf','pdf-decrypt':'pikepdf','office-pdf':'LibreOffice','pdf-verify-signature':'pyHanko','office-odf':'LibreOffice','office-compress':'ZIP','portrait-mask':'ONNX Runtime','portrait-selfie':'LiteRT'};
const extensions={markdown:'md',latex:'tex',html:'html',docx:'docx',odt:'odt',epub:'epub'};
const max=8*1024*1024;
export function bytesBase64(bytes){
 let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(raw);
}
export function decodeProfessionalResult(value,task){
 const op=task?.op;
 if(!Object.hasOwn(engines,op)||value?.engine!==engines[op]||typeof value.scope!=='string'||value.scope.length>2000||typeof value.data!=='string'||value.data.length>4*Math.ceil(max/3)||value.data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(value.data))throw Error('专业工具返回无效结果。');
 const expected={'portrait-selfie':'portrait-selfie.png','portrait-mask':'portrait-mask.png','office-odf':'converted.'+({docx:'odt',xlsx:'ods',pptx:'odp'}[task.format]),'office-compress':'compressed.'+task.format,'pdf-verify-signature':'signature-report.json','office-pdf':'converted.pdf','pdf-encrypt':'encrypted.pdf','pdf-decrypt':'decrypted.pdf',pandoc:'converted.'+extensions[task.target],mineru:'recognized.md',paddleocr:'recognized.md',sage:'smith-form.txt',lean:'lean-proof.txt',plotly:'interactive-chart.html',office:['docx','xlsx','pptx'].includes(task.target)?'document.'+task.target:null};
 if(value.filename!==expected[op])throw Error('专业工具返回文件类型不一致。');
 const bytes=Uint8Array.from(atob(value.data),c=>c.charCodeAt(0));
 if(!bytes.length||bytes.length>max)throw Error('专业工具结果超限。');
 const ext=value.filename.split('.').at(-1),text=['md','tex','txt','json'].includes(ext)?new TextDecoder('utf-8',{fatal:true}).decode(bytes):null;
 if(ext==='png'&&![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw Error('PNG 文件签名无效。');
 if(ext==='pdf'&&(bytes.length<5||![37,80,68,70,45].every((v,i)=>bytes[i]===v)))throw Error('PDF 文件签名无效。');
 if(['docx','odt','ods','odp','epub','xlsx','pptx'].includes(ext)&&!(bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4))throw Error('文档 ZIP 签名无效。');
 return {engine:value.engine,filename:value.filename,scope:value.scope,bytes,text};
}
export async function requestProfessional({origin,token,task,signal,fetcher=fetch}){
 if(!Object.hasOwn(engines,task?.op)||typeof origin!=='string'||!/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/.test(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('需要已配置的同源私有服务令牌。');
 const body=JSON.stringify(task);if(new TextEncoder().encode(body).length>5600000)throw Error('输入超限。');
 const res=await fetcher(origin+'/rhmath-private-native/professional',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body,cache:'no-store',credentials:'omit',redirect:'error',signal});
 if(!res.ok)throw Error('专业工具 HTTP '+res.status+'：核对服务开关、依赖、输入及运行环境。');
 const size=Number(res.headers.get('Content-Length'));if(!Number.isSafeInteger(size)||size<1||size>11300000||!/^application\/json(?:;|$)/i.test(res.headers.get('Content-Type')||'')||!res.body)throw Error('专业工具响应无效。');
 const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let total=0,text='';
 try{for(;;){signal?.throwIfAborted();const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>size)throw Error('响应超限。');text+=decoder.decode(value,{stream:true})}text+=decoder.decode()}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 signal?.throwIfAborted();if(total!==size)throw Error('响应不完整。');
 return decodeProfessionalResult(JSON.parse(text),task);
}
// The automatic math route accepts only bounded data, never arbitrary Sage or Lean programs.
export const PROFESSIONAL_MATH_PROMPT='professional 工具只支持 sage（整数矩阵 Smith 标准形，matrix 为1–8行及1–8列，每项绝对值≤1000000的整数）和 lean（封闭整数等式核验，operator 为 add/subtract/multiply，a、b、c 为绝对值≤1000000的整数）。不支持任意代码、定理源码、文件转换或网络操作。Lean 结果仅验证指定整数等式。';
export function validateProfessionalMathTask(task){
 if(!task||typeof task!=='object'||Array.isArray(task))throw Error('专业计算参数无效。');
 const integer=v=>Number.isSafeInteger(v)&&Math.abs(v)<=1000000;
 const fields=task.op==='sage'?['op','matrix']:task.op==='lean'?['op','operator','a','b','c']:null;
 if(!fields||Object.keys(task).length!==fields.length||!fields.every(k=>Object.hasOwn(task,k)))throw Error('专业计算字段未获授权。');
 if(task.op==='sage'){
  const a=task.matrix;
  if(!Array.isArray(a)||a.length<1||a.length>8||!Array.isArray(a[0])||a[0].length<1||a[0].length>8||!a.every(r=>Array.isArray(r)&&r.length===a[0].length&&r.every(integer)))throw Error('Smith 标准形矩阵无效。');
 }else if(!['add','subtract','multiply'].includes(task.operator)||![task.a,task.b,task.c].every(integer))throw Error('Lean 整数等式参数无效。');
 return task;
}
export async function computeProfessionalMath({task,signal,request=requestProfessional,...config}){
 validateProfessionalMathTask(task);signal?.throwIfAborted();
 const result=await request({...config,task,signal});signal?.throwIfAborted();
 const expected=task.op==='sage'?'smith-form.txt':'lean-proof.txt';
 if(result?.engine!==engines[task.op]||result.filename!==expected||typeof result.text!=='string'||!result.text.trim()||result.text.length>16000||typeof result.scope!=='string'||!result.scope.trim()||result.scope.length>2000)throw Error('专业计算证据无效或超限。');
 return {engine:result.engine,status:'computed',input:task,result:result.text,scope:result.scope};
}
// Explicitly authorized OCR route: only original selected PDF/PNG/JPEG files, never model-generated bytes.
export function professionalOcrRoute(file,mode){
 if(!['mineru','paddleocr','auto'].includes(mode)||!file||typeof file.name!=='string')return null;
 const ext=file.name.split('.').at(-1).toLowerCase().replace(/^jpeg$/,'jpg');
 if(!['pdf','png','jpg'].includes(ext)||mode==='mineru'&&ext!=='pdf')return null;
 return {op:mode==='auto'?(ext==='pdf'?'mineru':'paddleocr'):mode,format:ext};
}
export async function readProfessionalOcr(file,{mode,origin,token,signal,assertCurrent=()=>{},request=requestProfessional}){
 const guard=()=>{signal?.throwIfAborted();assertCurrent()};
 guard();const route=professionalOcrRoute(file,mode);
 if(!route||!Number.isSafeInteger(file.size)||file.size<1||file.size>4*1024*1024)throw Error('专业 OCR 仅支持每份不超过4 MiB的指定扫描资料。');
 const bytes=new Uint8Array(await file.arrayBuffer());guard();
 if(bytes.length!==file.size)throw Error('扫描资料读取不完整。');
 const pdf=bytes.length>=5&&[37,80,68,70,45].every((v,i)=>bytes[i]===v);
 const png=bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 const jpg=bytes.length>=3&&[255,216,255].every((v,i)=>bytes[i]===v);
 if(!(route.format==='pdf'&&pdf||route.format==='png'&&png||route.format==='jpg'&&jpg))throw Error('扫描资料内容与扩展名不匹配。');
 const result=await request({origin,token,task:{...route,data:bytesBase64(bytes)},signal});guard();
 if(result?.engine!==engines[route.op]||result.filename!=='recognized.md'||typeof result.text!=='string'||!result.text.trim()||new TextEncoder().encode(result.text).length>119000)throw Error('专业 OCR 未返回有效转录。');
 return {text:'（'+result.engine+' OCR 转录，未经核验；图形、链接图像未保留，公式须与原件核对）\n'+result.text,images:[],engine:result.engine,needsReview:true};
}
// Companion exports always use the immutable source that actually produced the PDF.
const companionFormats={docx:'docx',odt:'odt',epub:'epub',html:'html',markdown:'md'};
export function companionTarget(prompt,setting='auto'){
 if(setting==='off')return null;
 if(Object.hasOwn(companionFormats,setting))return setting;
 if(setting!=='auto'||typeof prompt!=='string')return null;
 // Only affirmative, explicit export requests; never infer from an input file extension.
 if(/(?:不要|无需|不用|不必|禁止|只要PDF|仅PDF|do not|don't|without)/i.test(prompt))return null;
 const requested=prompt.match(/(?:导出|输出|交付|生成|制作|提供|转成|转换为|export|deliver|generate|convert to)\s*(?:一份|一个|可编辑的?|为|成|格式的?)?\s*(?:Word|DOCX|ODT|EPUB|HTML|Markdown)/gi)||[];
 const targets=new Set(requested.map(s=>/word|docx/i.test(s)?'docx':/odt/i.test(s)?'odt':/epub/i.test(s)?'epub':/html/i.test(s)?'html':'markdown'));
 return targets.size===1?[...targets][0]:null;
}
export function companionSource(identity,target){
 if(!Object.hasOwn(companionFormats,target)||!identity||!(identity.files instanceof Map)||typeof identity.doc!=='string'||!identity.doc.trim())throw Error('缺少有效的实编快照或转换格式。');
 // The existing private Pandoc endpoint accepts a single source, not a project archive.
 if(identity.files.size)throw Error('暂不自动转换多文件工程，避免丢失章节、图表或参考文献。');
 if(/\\(?:input|include|subfile|includegraphics|bibliography|addbibresource|includepdf|lstinputlisting|inputminted|includesvg|import|subimport|verbatiminput)\b/.test(identity.doc))throw Error('主稿含外部依赖命令；暂不自动转换。');
 const bytes=new TextEncoder().encode(identity.doc);
 if(bytes.length>4*1024*1024)throw Error('转换源码超过4 MiB。');
 return bytes;
}
export async function convertCompanion(identity,{target,origin,token,signal,assertCurrent=()=>{},request=requestProfessional}){
 const guard=()=>{signal?.throwIfAborted();assertCurrent()};
 guard();const source=companionSource(identity,target);
 const r=await request({origin,token,task:{op:'pandoc',source:'latex',target,data:bytesBase64(source)},signal});guard();
 const name='document.'+companionFormats[target];
 if(r?.engine!=='Pandoc'||r.filename!=='converted.'+companionFormats[target]||!(r.bytes instanceof Uint8Array)||!r.bytes.length||r.bytes.length>max)throw Error('配套文档响应无效。');
 return {target,name,bytes:r.bytes,requiresReview:true};
}
export function createProfessionalPanel({mount,origin,getToken,busy,getSource,start,finish,download}){
 const panel=document.createElement('details');
 panel.innerHTML='<summary>专业开源工具（私有服务）</summary><p class="muted">须由管理员安装并启用。OCR 仅转录文字与公式，不随结果导出图像；Lean 仅核验系统生成的封闭整数等式；HTML 结果下载后独立打开。</p><label>PDF 配套文档 <select data-field="companion"><option value="auto">按明确导出需求自动判断</option><option value="off">仅 PDF</option><option value="docx">Word（DOCX）</option><option value="odt">ODT</option><option value="epub">EPUB</option><option value="html">HTML</option><option value="markdown">Markdown</option></select></label><p class="muted">须授权私有 Pandoc；仅转换无依赖的单文件实编主稿，转换件需要核对公式和版式。</p><label>自动资料识别 <select data-field="autoOcr"><option value="off">关闭（原有本机/视觉识别）</option><option value="auto">专业 OCR 自动选择</option><option value="mineru">MinerU（PDF）</option><option value="paddleocr">PaddleOCR（PDF/PNG/JPEG）</option></select></label><p class="muted">启用后，本次任务最多2份匹配附件发送私有 OCR；每份≤4 MiB、PDF≤10页。转录文字进入主模型，原件不会再发送主模型；图像及公式仍需核验。</p><label><input data-field="autoMath" type="checkbox"> 允许 AI 自动调用 SageMath / Lean 4（仅限下述有界运算）</label><div class="row"><label>工具 <select data-field="op"><option value="pandoc">Pandoc 文档转换</option><option value="mineru">MinerU PDF 识别</option><option value="paddleocr">PaddleOCR 公式与版面识别</option><option value="sage">SageMath Smith 标准形</option><option value="lean">Lean 4 整数等式核验</option><option value="plotly">Plotly 交互绘图</option></select></label><label>Pandoc 输入 <select data-field="source"><option value="markdown">Markdown</option><option value="latex">LaTeX</option><option value="html">HTML</option><option value="docx">DOCX</option><option value="odt">ODT</option></select></label><label>输出 <select data-field="target"><option value="latex">LaTeX</option><option value="docx">DOCX</option><option value="markdown">Markdown</option><option value="html">HTML</option><option value="odt">ODT</option><option value="epub">EPUB</option></select></label></div><label>资料文件（最大4 MiB）<input data-field="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.docx,.odt,.md,.tex,.html"></label><button data-field="current" type="button">使用当前编辑稿转换</button><label>源文本 / 计算 JSON<textarea data-field="params" style="min-height:100px"></textarea></label><div class="row"><button data-field="run" type="button">运行所选工具</button><button data-field="download" type="button" disabled>下载真实结果</button><label><input data-field="include" type="checkbox" disabled> 将文本结果加入下次 AI 出版</label></div><pre data-field="output" role="status"></pre>';
 const get=k=>panel.querySelector('[data-field="'+k+'"]');
 const fields=['op','source','target','file','params','current','run'];
 const examples={pandoc:'# 标题\n\n数学公式 $x^2$。',mineru:'请上传 PDF。',paddleocr:'请上传 PDF 或 PNG/JPEG。',sage:'{"matrix":[[2,4],[6,8]]}',lean:'{"operator":"multiply","a":2,"b":3,"c":6}',plotly:'{"x":[0,1,2],"y":[0,1,4],"kind":"line"}'};
 let result=null,draft=null,running=false;
 function clear(){result=null;draft=null;get('include').checked=false;get('include').disabled=true;get('download').disabled=true;get('output').textContent=''}
 function locked(value){running=value;for(const k of fields)get(k).disabled=value}
 get('params').value=examples.pandoc;
 for(const k of ['op','source','target','file','params'])get(k).addEventListener('input',clear);
 get('op').addEventListener('change',()=>{clear();get('params').value=examples[get('op').value]});
 get('current').onclick=()=>{if(busy()||running)return;clear();const s=getSource();get('op').value='pandoc';get('source').value=s.mode==='markdown'?'markdown':'latex';get('file').value='';get('params').value=s.source;get('output').textContent='只使用当前编辑稿正文，不发送工程依赖。'};
 get('download').onclick=()=>{if(result)download(result.bytes,result.filename,'application/octet-stream')};
 get('run').onclick=async()=>{
  if(busy()||running)return;clear();
  const token=getToken(),op=get('op').value;
  if(!origin||!token){get('output').textContent='需要私有原生服务及令牌；公开站点不会直接运行这些程序。';return}
  if(!confirm('将本次资料或计算参数发送至同源私有服务 '+origin+'？不会发送模型密钥。请确认有权处理资料。'))return;
  const controller=start();if(!controller)return;
  locked(true);const timer=setTimeout(()=>controller.abort(),185000);
  try{
   let task;
   if(['pandoc','mineru','paddleocr'].includes(op)){
    const file=get('file').files?.[0];let bytes;
    if(file){if(!file.size||file.size>4*1024*1024)throw Error('单份资料最多4 MiB。');bytes=new Uint8Array(await file.arrayBuffer())}
    else if(op==='pandoc'&&['markdown','latex','html'].includes(get('source').value))bytes=new TextEncoder().encode(get('params').value);
    else throw Error('请上传相应格式的文件。');
    if(!bytes.length||bytes.length>4*1024*1024)throw Error('资料为空或超限。');
    task=op==='pandoc'?{op,source:get('source').value,target:get('target').value,data:bytesBase64(bytes)}:{op,format:file.name.split('.').at(-1).toLowerCase().replace(/^jpeg$/,'jpg'),data:bytesBase64(bytes)};
   }else{
    const data=JSON.parse(get('params').value);if(!data||typeof data!=='object'||Array.isArray(data)||Object.hasOwn(data,'op'))throw Error('请输入工具参数 JSON，不包含 op。');
    task={...data,op};
   }
   get('output').textContent='正在执行 '+engines[op]+'…';
   const r=await requestProfessional({origin,token,task,signal:controller.signal});controller.signal.throwIfAborted();
   if(token!==getToken())throw Error('令牌已变化。');
   result=r;get('download').disabled=false;
   if(r.text!==null&&r.bytes.length<=119000){
    draft=new File([r.scope+'\n\n'+r.text],r.filename,{type:'text/plain'});get('include').disabled=false;
   }
   get('output').textContent=r.engine+' · '+r.filename+'\n'+r.scope+(r.text!==null?'\n\n'+r.text.slice(0,12000):'\n二进制或交互式 HTML 成果请下载，不在本页执行。');
  }catch(e){get('output').textContent=controller.signal.aborted?'已停止等待；服务端可能运行至超时。':e.message}
  finally{clearTimeout(timer);locked(false);finish(controller)}
 };
 mount.append(panel);
 return {clear,autoMath:()=>get('autoMath').checked,autoOcr:()=>get('autoOcr').value,companion:()=>get('companion').value,attachment:()=>get('include').checked?draft:null};
}
// Exact upstream classes and their license/provenance are staged with the project.
const classes={custom:'elegantbook',elegantnote:'elegantnote',elegantpaper:'elegantpaper'};
export async function loadElegantAssets(key,fetcher=fetch){
 if(!Object.hasOwn(classes,key))return [];
 const name=classes[key],base='/latex/examples/elegant/'+name+'/';
 const files=[[name+'.cls',name+'.cls'],['License','LICENSE-'+name+'.txt'],['UPSTREAM.txt','UPSTREAM-'+name+'.txt']];
 return Promise.all(files.map(async([path,dest])=>{
  const res=await fetcher(base+path,{cache:'no-cache',credentials:'same-origin',redirect:'error'});if(!res.ok)throw Error('无法加载原版 Elegant 资源：'+path);
  const data=new Uint8Array(await res.arrayBuffer());if(!data.length||data.length>250000)throw Error('Elegant 资源容量无效。');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(data);
  if(path.endsWith('.cls')&&!text.includes('\\ProvidesClass{'+name+'}'))throw Error('Elegant 文档类不匹配。');
  return [dest,data];
 }));
}
