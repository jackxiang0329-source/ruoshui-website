import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
function generateCompute(latex){
 const start=latex.indexOf('<section id="rhResearchConsole"'),end=latex.indexOf('</section>',start);
 if(start<0||end<0||latex.indexOf('<section',start+8)<end&&latex.indexOf('<section',start+8)>=0)throw Error('科研工作台共享区结构已改变');
 const section=latex.slice(start,end+10).replace('<p><a href="/research-compute.html">独立科研计算页（不加载出版引擎）</a></p>','');
 const css=`:root{color-scheme:light dark;--bg:#f7faf8;--panel:#fff;--ink:#20352d;--muted:#52645a;--line:#dce7df;--accent:#285548}*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,"Microsoft YaHei",sans-serif;background:var(--bg);color:var(--ink);overflow-wrap:anywhere}nav,main{max-width:1200px;margin:auto;padding:16px 24px}nav,.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}nav strong{margin-right:auto}a{color:var(--accent);text-underline-offset:4px}h1{font-size:clamp(25px,4vw,38px);margin:8px 0}h2{font-size:20px}p{margin:8px 0}.muted,small{color:var(--muted)}.panel,details{min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px;margin:10px 0}label{display:block;margin:5px 0;min-width:0}.row>*{min-width:0;max-width:100%}.row label{display:flex;flex-wrap:wrap;gap:6px;align-items:center}button,select,input,textarea{font:inherit;max-width:100%;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:7px;padding:8px}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}textarea{display:block;width:100%;resize:vertical;min-height:72px;font:14px/1.5 ui-monospace,Consolas,monospace}input[type=file]{width:100%}input:not([type=checkbox]):not([type=file]):not([type=number]){width:min(100%,420px)}select{width:min(100%,420px)}.primary{background:var(--accent);color:var(--bg);font-weight:650}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:45vh;overflow:auto;background:var(--bg);padding:12px;border-radius:7px}summary{cursor:pointer;font-weight:600}img,svg,canvas,table{max-width:100%}table{overflow-wrap:anywhere}dd{margin:0 0 8px}[hidden]{display:none!important}@media(prefers-color-scheme:dark){:root{--bg:#14201d;--panel:#1b2b26;--ink:#eef6f0;--muted:#b0c2ba;--line:#3c5148;--accent:#80d4b2}}@media(max-width:560px){nav,main{padding:12px}.panel,details{padding:10px}textarea{font-size:16px}}`;
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RHMath 独立科研计算</title><style>${css}</style></head><body><header><nav><strong>RHMath · 科研计算</strong><a href="/research-hub.html">RHMath 全功能平台</a><a href="/research-review.html">文献综述</a><a href="/research-measurement.html">测量与量纲</a><a href="/latex.html">数学与出版</a></nav></header><main><h1>全学科科研计算</h1><p>独立运行科研工作线程，不加载 TeX、PDF 或 Office 工作台。专业引擎需在本机实验室运行；模型 API 仅在主动请求 AI 规划时使用。</p><details><summary>可选模型配置（本页内存，不保存密钥）</summary><p class="muted">离线规划无需填写。仅在明确确认时向你配置的 HTTPS 模型接口发送研究目标和字段元数据。请勿把敏感数据写入目标文字。</p><label>接口协议<select id="aiProtocol"><option value="openai">Chat Completions</option><option value="responses">Responses</option><option value="anthropic">Claude Messages</option><option value="gemini">Gemini GenerateContent</option></select></label><label>HTTPS 接口地址<input id="aiEndpoint" type="url" autocomplete="off" placeholder="https://api.example.com/v1/chat/completions"></label><label>模型 ID<input id="aiModel" autocomplete="off"></label><label>API 密钥<input id="aiKey" type="password" autocomplete="off"></label></details>${section}</main><script type="module" src="/static/latex/research-console.js"></script></body></html>`;
}
// 统一生成器：独立工具为唯一可编辑界面来源，综合页只生成带前缀的副本。
export const INTEGRATED_TOOLS=Object.freeze([
 Object.freeze({kind:'review',root:'rhEvidence',prefix:'rhEvidence-',title:'文献综述与证据工作台'}),
 Object.freeze({kind:'measurement',root:'rhMeasurement',prefix:'rhMeasurement-',title:'科研测量与量纲'})
]);
export function generateUnifiedWorkbench(latex,standalone){
 const begin='<!-- RHMath integrated modules: begin -->',end='<!-- RHMath integrated modules: end -->';
 const a=latex.indexOf(begin),b=latex.indexOf(end);
 if(a<0||b<=a||latex.split(begin).length!==2||latex.split(end).length!==2)throw Error('一体化模块边界异常');
 const chunks=INTEGRATED_TOOLS.map(({kind,root,prefix,title})=>{
  const source=standalone[kind],start=source.indexOf('<section>'),stop=source.indexOf('<script ',start);
  if(start<0||stop<=start)throw Error('独立工具结构异常：'+kind);
  const body=source.slice(start,stop).replace(/\b(id|for)="([^"]+)"/g,(_,attr,id)=>attr+'="'+prefix+id+'"').replaceAll('<section>','<section class="panel" style="margin-top:12px">');
  return '<section id="'+root+'" class="panel" style="margin-top:16px" aria-label="'+title+'"><h2>'+title+'</h2><p class="muted">在本页直接运行原有工具。项目请主动保存或导出，不自动上传。</p>'+body+'</section>';
 });
 return latex.slice(0,a+begin.length)+'\n'+chunks.join('\n')+'\n'+latex.slice(b);
}
export {generateCompute};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const path=name=>new URL('../cloudflare-rh/public/'+name,import.meta.url);
 const read=name=>readFileSync(path(name),'utf8');
 const original=read('latex.html');
 const workbench=generateUnifiedWorkbench(original,Object.fromEntries(INTEGRATED_TOOLS.map(({kind})=>[kind,read('research-'+kind+'.html')])));
 const compute=generateCompute(workbench);
 for(const [name,content] of [['latex.html',workbench],['research-compute.html',compute]]){
  if(process.argv.includes('--write'))writeFileSync(path(name),content);
  else if(read(name)!==content)throw Error(name+' 生成内容过期，请执行 node scripts/rhmath-research-compute.mjs --write');
 }
 console.log('一体化工作台及独立计算页一致性通过');
}
