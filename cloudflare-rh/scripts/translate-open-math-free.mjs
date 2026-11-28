// 免费本地批译：Node 22+ + 自托管 LibreTranslate/Argos；不需要付费 API 密钥。
// 输入来自现有公开目录 API；译稿保留版本、哈希和来源许可。API 密钥仅从环境变量读取。
import {createHash} from "node:crypto";
import {appendFile,readFile} from "node:fs/promises";
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
const {values:v}=parseArgs({options:{endpoint:{type:"string",default:process.env.LIBRETRANSLATE_URL||"http://127.0.0.1:5000/translate"},offset:{type:"string",default:"0"},limit:{type:"string",default:"500"},parallel:{type:"string",default:"4"},"max-chars":{type:"string",default:"450000"},out:{type:"string",default:"open-math-free-drafts.jsonl"},execute:{type:"boolean",default:false},store:{type:"boolean",default:false},"self-test":{type:"boolean",default:false}}});
const upstream="https://lefttosolve.com",idRe=/^[A-Za-z0-9._'-]{1,300}$/,shaRe=/^[a-f0-9]{40,64}$/,hash=s=>createHash("sha256").update(s,"utf8").digest("hex");
const count=s=>Array.from(s).length;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function integer(value,name,min,max){const x=Number(value);if(!Number.isSafeInteger(x)||x<min||x>max)throw Error(name+" 超出允许范围");return x}
const offset=integer(v.offset,"offset",0,1e9),limit=integer(v.limit,"limit",1,100000),parallel=integer(v.parallel,"parallel",1,8),budget=integer(v["max-chars"],"max-chars",1,100000000);
if(v.store&&!v.execute)throw Error("--store 必须与 --execute 同时使用");
const key=process.env.LIBRETRANSLATE_API_KEY;
const endpoint=new URL(v.endpoint);
if(!((endpoint.protocol==="http:"&&["127.0.0.1","localhost","::1"].includes(endpoint.hostname))||endpoint.protocol==="https:")||endpoint.username||endpoint.password)throw Error("翻译接口必须是本机 HTTP 或 HTTPS 服务");
const admin=process.env.OM_ADMIN_TOKEN;
const site=new URL(process.env.OM_SITE||"https://rhmath.pages.dev");
if(v.store&&(site.protocol!=="https:"||site.pathname!=="/"||site.search||site.hash||site.username||site.password||!admin))throw Error("入库需要 HTTPS 站点根地址和 OM_ADMIN_TOKEN");
if(v.execute&&endpoint.protocol!=="https:"&&!["127.0.0.1","localhost","::1"].includes(endpoint.hostname))throw Error("远程翻译服务必须使用 HTTPS");
const protectedRe=/\x60{3,}[\s\S]*?\x60{3,}|\x60+[^\x60\n]+\x60+|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?!\$)[^\n$]+?(?<!\\)\$|https?:\/\/[^\s<>"')]+/g;
function protectedParts(s){return [...s.matchAll(protectedRe)].map(m=>m[0])}
function makeParts(s){
 const parts=[];let cursor=0;
 function prose(t){
  // 行分隔、边缘空白保留；翻译服务永远不会收到已识别的数学/代码片段。
  for(const p of t.split(/(\r?\n+)/)){if(!p)continue;const m=p.match(/^(\s*)([\s\S]*?)(\s*)$/);const body=m[2];if(m[1])parts.push({raw:m[1]});
   if(body){if(/[$\x60]|\\[\[\]()]/.test(body))throw Error("可能存在未闭合的公式或代码定界符");if(!/[A-Za-z]/.test(body))parts.push({raw:body});else{if(count(body)>4500)throw Error("单段过长，需拆分后再译");parts.push({text:body})}}
   if(m[3])parts.push({raw:m[3]});
  }
 }
 for(const m of s.matchAll(protectedRe)){prose(s.slice(cursor,m.index));parts.push({raw:m[0]});cursor=m.index+m[0].length}prose(s.slice(cursor));return parts
}
function batches(strings){const out=[];let group=[],n=0;for(const s of strings){const c=count(s);if(c>4500)throw Error("单段超限");if(group.length>=128||n+c>4500){out.push(group);group=[];n=0}group.push(s);n+=c}if(group.length)out.push(group);return out}
function render(parts,cache){return parts.map(p=>Object.hasOwn(p,"raw")?p.raw:cache.get(p.text)).join("")}
function validate(original,translated){if(typeof translated!=="string"||!translated.trim()||translated.length>50000)throw Error("无效译文");if(JSON.stringify(protectedParts(original))!==JSON.stringify(protectedParts(translated)))throw Error("公式、代码或链接不一致");return translated}
async function get(url,options={}){const r=await fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(options.method==="POST"?120000:30000)});if(!r.ok)throw Object.assign(Error("HTTP "+r.status),{status:r.status});return r.json()}
async function mapPool(items,n,fn){let cursor=0;await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(cursor<items.length){const i=cursor++;await fn(items[i],i)}}))}
let sent=0;
async function localTranslate(group){
 const cost=group.reduce((n,s)=>n+count(s),0);
 if(sent+cost>budget)throw Error("字符预算已达上限");sent+=cost;
 const payload={q:group,source:"en",target:"zh",format:"text"};if(key)payload.api_key=key;
 const r=await get(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const values=r.translatedText;if(!Array.isArray(values)||values.length!==group.length)throw Error("LibreTranslate 返回条数不匹配");
 return values.map(x=>{if(typeof x!=="string"||!x.trim())throw Error("空译文");return x})
}
if(v["self-test"]){
 const source="For all $x\\in\\mathbb{R}$, prove \\(x=x\\).\nKeep \x60Nat.Prime\x60 and https://example.org/a";
 const parts=makeParts(source),dict=new Map(parts.filter(p=>p.text).map(p=>[p.text,"中文"]));
 const result=render(parts,dict);assert.equal(validate(source,result),result);assert.equal(protectedParts(source).length,4);
 assert.throws(()=>makeParts("Unclosed $x"));
 assert.throws(()=>validate(source,result.replace("x=x","x=y")));
 assert.equal(batches(Array(129).fill("word")).length,2);
 assert.equal(batches(["x".repeat(3000),"y".repeat(2000)]).length,2);
 assert.equal(count("𐀀"),1);
 assert.equal(makeParts(" \n$$a=b$$ ").map(p=>p.raw).join("")," \n$$a=b$$ ");
 console.log("免费本地批译保护与分批自测通过；未请求任何翻译服务");process.exit(0)
}
const existing=new Map(),cache=new Map();
try{for(const line of (await readFile(v.out,"utf8")).split("\n")){if(!line.trim())continue;const x=JSON.parse(line);if(x.problem_id&&x.source_commit&&x.statement_hash&&x.title_zh&&x.statement_zh)existing.set(x.problem_id+":"+x.source_commit+":"+x.statement_hash,x)}}catch(e){if(e.code!=="ENOENT")throw Error("译稿 JSONL 无法读取；拒绝覆盖")}
let cursor=offset,seen=0,skipped=0,failed=0,written=0,estimated=0,stop=false,revision=null,total=null;
const errors=[];
while(seen<limit&&!stop){
 const page=await get(upstream+"/api/problems?"+new URLSearchParams({limit:String(Math.min(50,limit-seen)),offset:String(cursor),sort:"famous"}));
 if(!Array.isArray(page.items))throw Error("上游目录格式异常");if(!page.items.length)break;
 const rev=page.upstream?.commit;if(!shaRe.test(rev||""))throw Error("目录未提供固定提交");if(revision&&rev!==revision)throw Error("上游目录版本变化，请重启盘点");revision=rev;total=page.total;
 const pending=[];
 await mapPool(page.items,parallel,async row=>{try{
  if(!idRe.test(row.id||"")||row.id==="."||row.id==="..")throw Error("编号无效");
  const p=await get(upstream+"/api/problems/"+encodeURIComponent(row.id));
  if(p.id!==row.id||p.upstreamCommit!==revision||typeof p.title!=="string"||typeof p.statement!=="string"||!p.statement.trim()||p.statement.length>50000)throw Error("原文缺失、版本不符或超限");
  const h=hash(p.statement),k=p.id+":"+revision+":"+h,old=existing.get(k);
  if(old&&(!v.store||old.stored)){skipped++;return}
  pending.push({p,k,h,old,title:makeParts(p.title),statement:makeParts(p.statement)});
 }catch(e){failed++;errors.push({id:row.id,error:e.message})}});
 pending.sort((a,b)=>a.p.id.localeCompare(b.p.id));
 const texts=[...new Set(pending.filter(x=>!x.old).flatMap(x=>[...x.title,...x.statement].filter(p=>p.text).map(p=>p.text)).filter(s=>!cache.has(s)))];
 const cost=texts.reduce((n,s)=>n+count(s),0);estimated+=cost;
 if(v.execute){
  if(sent+cost>budget){stop=true;break}
  for(const group of batches(texts)){const translated=await localTranslate(group);group.forEach((s,i)=>cache.set(s,translated[i]))}
  // 串行追加，保证 JSONL 每一行完整；只有成功译稿可标记完成。
  for(const x of pending){try{
   const title_zh=validate(x.p.title,x.old?.title_zh??render(x.title,cache)),statement_zh=validate(x.p.statement,x.old?.statement_zh??render(x.statement,cache));
   if(!/[\u3400-\u9fff]/.test(title_zh+statement_zh))throw Error("未检测到中文");
   const record={problem_id:x.p.id,source_commit:revision,statement_hash:x.h,source_url:upstream+"/p/"+encodeURIComponent(x.p.id),source_license:x.p.license||"许可未核实；仅限内部草稿",title_zh,statement_zh,state:"draft",provider:"libretranslate-argos-local",stored:false};
   if(v.store){try{await get(new URL("/api/open-math/local/admin/translation",site),{method:"POST",headers:{"Authorization":"Bearer "+admin,"Content-Type":"application/json"},body:JSON.stringify({problem_id:record.problem_id,source_commit:record.source_commit,statement_hash:record.statement_hash,title_zh,statement_zh,state:"draft",source_license:record.source_license})});record.stored=true}catch(e){record.store_note="未入库："+e.message;failed++}}
   await appendFile(v.out,JSON.stringify(record)+"\n","utf8");existing.set(x.k,record);written++;
  }catch(e){failed++;errors.push({id:x.p.id,error:e.message})}}
 }
 seen+=page.items.length;cursor+=page.items.length;console.log(JSON.stringify({cursor,seen,written,skipped,failed,estimated,sent,revision}));
 if(cursor>=page.total)break;
 await pause(150);
}
console.log(JSON.stringify({mode:v.execute?"未审校机器译稿":"仅盘点",offset,nextOffset:cursor,total,seen,written,skipped,failed,estimated,sent,budget,stoppedByBudget:stop,errors,published:0},null,2));if(failed)process.exitCode=1;
