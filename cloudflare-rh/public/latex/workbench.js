const form=document.getElementById("latexSelfForm"),input=document.getElementById("latexSelfUrl"),status=document.getElementById("latexSelfStatus");
form.addEventListener("submit",event=>{event.preventDefault();try{const u=new URL(input.value.trim());const local=["localhost","127.0.0.1","[::1]"].includes(u.hostname);if(!(u.protocol==="https:"||(local&&u.protocol==="http:"))||u.username||u.password||u.search||u.hash)throw Error("请输入独立编辑器的 HTTPS 地址，不要在链接中嵌入令牌。");if(u.origin===location.origin)throw Error("编译器须使用独立域名，避免与 RHMath 的存储和 Service Worker 混用。");const link=document.createElement("a");link.href=u.href;link.target="_blank";link.rel="noopener noreferrer";link.click();status.textContent="已请求打开独立编辑器；请在新标签页确认服务状态。";}catch(e){status.textContent=e.message;}});

function crc32(bytes){
  let c=0xffffffff;
  for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}
  return (c^0xffffffff)>>>0;
}
function zipStored(entries){
  const parts=[],central=[];
  let offset=0,centralSize=0;
  const seen=new Set();
  if(!entries.length||entries.length>65535)throw Error("ZIP 文件数量无效");
  for(const {name,bytes} of entries){
    if(!/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(name)||name.split("/").some(p=>p==="."||p==="..")||seen.has(name))throw Error("ZIP 路径无效或重复");
    seen.add(name);
    if(!(bytes instanceof Uint8Array)||bytes.length>1048576)throw Error("样例文件超出大小限制");
    const n=Uint8Array.from(name,c=>c.charCodeAt(0)),crc=crc32(bytes);
    const local=new Uint8Array(30+n.length),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,bytes.length,true);l.setUint32(22,bytes.length,true);l.setUint16(26,n.length,true);local.set(n,30);
    const dir=new Uint8Array(46+n.length),d=new DataView(dir.buffer);
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,bytes.length,true);d.setUint32(24,bytes.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);dir.set(n,46);
    parts.push(local,bytes);central.push(dir);offset+=local.length+bytes.length;centralSize+=dir.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  const out=new Uint8Array(offset+centralSize+end.length);let pos=0;for(const p of [...parts,...central,end]){out.set(p,pos);pos+=p.length;}return out;
}

const SAMPLE_LIMIT=1048576;
async function readSample(response,name){
  const advertised=response.headers.get("content-length");
  if(advertised!==null&&advertised!==undefined&&/^\d+$/.test(advertised)&&Number(advertised)>SAMPLE_LIMIT)throw Error("样例文件大小异常："+name);
  if(!response.body?.getReader){
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(!bytes.length||bytes.length>SAMPLE_LIMIT)throw Error("样例文件大小异常："+name);
    return bytes;
  }
  const reader=response.body.getReader(),chunks=[];
  let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>SAMPLE_LIMIT){try{await reader.cancel();}catch{}throw Error("样例文件大小异常："+name);}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  if(!total)throw Error("样例文件大小异常："+name);
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return bytes;
}

/* 三文件验收工程：浏览器同源打包，不上传用户数据、不依赖 CDN。 */
const zipFiles = ["main.tex","sections/proof.tex","references.bib"];
const sampleList = document.querySelector('a[href="/latex/examples/main.tex"]')?.closest("ul");
if(sampleList){
  const download=document.createElement("button");
  download.type="button";download.textContent="下载完整中文验收工程（ZIP）";
  const zipStatus=document.createElement("p");zipStatus.setAttribute("role","status");zipStatus.setAttribute("aria-live","polite");
  sampleList.before(download,zipStatus);
  download.addEventListener("click",async()=>{
    download.disabled=true;zipStatus.textContent="正在打包公开验收样例……";
    let objectUrl;
    try{
      const entries=await Promise.all(zipFiles.map(async name=>{
        const response=await fetch("/latex/examples/"+name,{credentials:"same-origin",redirect:"error",cache:"no-cache",signal:AbortSignal.timeout(15000)});
        if(!response.ok||(response.headers.get("content-type")||"").toLowerCase().includes("text/html"))throw Error("无法读取样例："+name);
        const bytes=await readSample(response,name);
        const source=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
        if(["<!doctype html","<html"].some(prefix=>source.trimStart().toLowerCase().startsWith(prefix)))throw Error("样例返回了网页："+name);
        return {name,bytes};
      }));
      objectUrl=URL.createObjectURL(new Blob([zipStored(entries)],{type:"application/zip"}));
      const link=document.createElement("a");link.href=objectUrl;link.download="rhmath-latex-acceptance.zip";document.body.append(link);link.click();link.remove();
      zipStatus.textContent="已请求下载 ZIP。导入编辑器后选择 main.tex，使用 XeLaTeX 或 LuaLaTeX，并按需运行 Biber 与再次编译。";
    }catch(e){zipStatus.textContent="ZIP 打包失败："+(e?.message||"未知错误")+"。仍可逐个下载下方文件。";}
    finally{if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);download.disabled=false;}
  });
}
