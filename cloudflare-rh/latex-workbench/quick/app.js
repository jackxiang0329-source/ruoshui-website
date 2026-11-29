import {BusyTexRunner,XeLatex,PdfLatex,LuaLatex} from "texlyre-busytex";
import {pathOf,validate,pdfOK,LIMIT} from "./policy.mjs";
import "./style.css";
const $=id=>document.getElementById(id),enc=new TextEncoder(),dec=new TextDecoder();
const sample="\\documentclass{article}\n\\usepackage{amsmath}\n\\begin{document}\n\\[\\sum_{k=1}^n k=\\frac{n(n+1)}2.\\]\n\\end{document}\n";
let files=new Map(),selected="",job=null,urls=[],loading=false;
function status(s){$("status").textContent=s}
function clearOutput(){for(const u of urls)URL.revokeObjectURL(u);urls=[];$("preview").removeAttribute("src");for(const k of ["download","synctex","logDownload"]){$(k).hidden=true;$(k).removeAttribute("href")}$("log").textContent=""}
function save(){if(selected&&files.has(selected))files.set(selected,enc.encode($("source").value))}
function show(main){selected=main;$("main").replaceChildren(...[...files.keys()].filter(x=>/\.tex$/i.test(x)).map(x=>new Option(x,x)));$("main").value=main;$("source").value=dec.decode(files.get(main));$("tree").textContent=[...files.keys()].sort().join("\n")}
function reset(){files=new Map([["main.tex",enc.encode(sample)]]);show("main.tex");clearOutput();status("样例就绪")}
function busy(on){for(const k of ["folder","files","main","engine","collection","biber","bibtex","index","compile","reset","source"])$(k).disabled=on;$("cancel").disabled=!on||!job}
async function load(list,folder){if(job||loading)return;loading=true;busy(true);try{save();const next=folder?new Map():new Map(files),incoming=[...list];if(incoming.length>512||incoming.reduce((s,f)=>s+f.size,0)>LIMIT)throw Error("导入超过上限");for(const f of incoming){const name=pathOf(folder?f.webkitRelativePath.split("/").slice(1).join("/"):f.name);if(next.has(name)&&!(next.size===1&&name==="main.tex"&&dec.decode(next.get(name))===sample))throw Error("文件已存在："+name);next.set(name,new Uint8Array(await f.arrayBuffer()))}const root=next.has("main.tex")?"main.tex":[...next.keys()].find(x=>/\.tex$/i.test(x));validate([...next].map(([path,content])=>({path,content})),root);files=next;show(root);clearOutput();status("已导入 "+files.size+" 个文件")}finally{loading=false;busy(false)}}
for(const key of ["folder","files"])$(key).addEventListener("change",async e=>{try{await load(e.target.files,key==="folder")}catch(err){status(err.message)}finally{e.target.value=""}});
$("main").addEventListener("change",()=>{save();show($("main").value)});$("reset").onclick=reset;
function blobLink(id,bytes,mime){const url=URL.createObjectURL(new Blob([bytes],{type:mime}));urls.push(url);$(id).href=url;$(id).hidden=false;return url}
$("cancel").onclick=()=>{if(job){job.cancelled=true;job.runner.terminate();job.reject(Error("已停止编译"))}};
$("compile").onclick=async()=>{if(job||loading)return;save();clearOutput();let timer;try{
 const all=[...files].map(([path,content])=>({path,content}));validate(all,selected);
 if($("biber").checked&&$("bibtex").checked)throw Error("Biber 与 BibTeX 请选择其一");
 const engine=$("engine").value,classes={xe:XeLatex,pdf:PdfLatex,lua:LuaLatex},modes={xe:"xetex",pdf:"pdftex",lua:"luahbtex"};
 const base="/texlyre/core/busytex",runner=new BusyTexRunner({busytexBasePath:base,engineMode:modes[engine],preloadDataPackages:[base+"/texlive-"+$("collection").value+".js"]});
 let reject;const cancellation=new Promise((_,r)=>{reject=r});const current={runner,reject,cancelled:false};job=current;busy(true);status("加载真实 WebAssembly 引擎…");
 timer=setTimeout(()=>{current.cancelled=true;runner.terminate();reject(Error("编译或加载超时（5分钟）"))},300000);
 const result=await Promise.race([(async()=>{await runner.initialize(true);if(current.cancelled)throw Error("已停止");status("正在编译…");return new classes[engine](runner).compile({input:dec.decode(files.get(selected)),mainTexPath:selected,additionalFiles:all.filter(x=>x.path!==selected),biber:$("biber").checked,bibtex:$("bibtex").checked,makeindex:$("index").checked,rerun:true,shellEscape:false,verbose:"info"})})(),cancellation]);
 const log=String(result.log||"");$("log").textContent=log.slice(-150000);blobLink("logDownload",log,"text/plain;charset=utf-8");
 if(!pdfOK(result))throw Error("编译失败，退出码："+result.exitCode+"；请检查日志");
 $("preview").src=blobLink("download",result.pdf,"application/pdf");if(result.synctex?.byteLength)blobLink("synctex",result.synctex,"application/gzip");status("真实 PDF 已生成："+result.pdf.byteLength+" 字节");
 }catch(e){status(e.message)}finally{clearTimeout(timer);job?.runner.terminate();job=null;busy(false)}};
addEventListener("pagehide",()=>{job?.runner.terminate();clearOutput()});reset();
