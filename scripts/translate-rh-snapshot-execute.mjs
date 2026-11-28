// Translate a fixed snapshot task pack using explicitly configured LibreTranslate.
// No upstream catalog access; checkpoint after each row, no automatic publication.
import {readFile,appendFile,writeFile} from "node:fs/promises";
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
const {values:o}=parseArgs({options:{input:{type:"string"},out:{type:"string",default:"rhmath-translated.json"},ledger:{type:"string",default:"rhmath-translated.jsonl"},parallel:{type:"string",default:"4"},"max-chars":{type:"string",default:"450000"},"execute":{type:"boolean",default:false},"self-test":{type:"boolean",default:false}}});
const key=x=>x.kind+":"+x.id+":"+x.sourceHash;
const protectedRe=/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?!\$)[^\n$]+?(?<!\\)\$|https?:\/\/[^\s<>"')]+|\x60{3,}[\s\S]*?\x60{3,}|\x60[^\x60\n]+\x60/g;
const protectedParts=s=>[...s.matchAll(protectedRe)].map(m=>m[0]);
function split(s){
 const parts=[];let i=0;
 function prose(t){for(const line of t.split(/(\r?\n)/)){if(!line)continue;const m=line.match(/^(\s*)([\s\S]*?)(\s*)$/);if(m[1])parts.push({raw:m[1]});if(m[2]){if(/[$\x60]|\\[\[\]()]/.test(m[2]))throw Error("Unclosed formula delimiter");if(/[A-Za-z]/.test(m[2])){if(m[2].length>4500)throw Error("Segment too long for safe translation");parts.push({text:m[2]})}else parts.push({raw:m[2]})}if(m[3])parts.push({raw:m[3]})}}
 for(const m of s.matchAll(protectedRe)){prose(s.slice(i,m.index));parts.push({raw:m[0]});i=m.index+m[0].length}prose(s.slice(i));return parts;
}
function validate(src,zh){assert.ok(typeof zh==="string"&&zh.length<=50000&&/\p{Script=Han}/u.test(zh));assert.deepEqual(protectedParts(zh),protectedParts(src));return zh}
async function translateRow(row,translate){
 const parts=[split(row.title),split(row.body)],unique=[...new Set(parts.flat().filter(x=>x.text!==undefined).map(x=>x.text))],cache=new Map();
 let group=[],length=0;
 async function flush(){if(!group.length)return;const values=await translate(group);assert.equal(values.length,group.length);group.forEach((s,i)=>{assert.ok(typeof values[i]==="string"&&values[i].trim());cache.set(s,values[i])});group=[];length=0}
 for(const s of unique){if(group.length>=128||length+s.length>4500)await flush();group.push(s);length+=s.length}await flush();
 const render=a=>a.map(x=>Object.hasOwn(x,"raw")?x.raw:cache.get(x.text)).join("");
 return {kind:row.kind,id:row.id,sourceHash:row.sourceHash,titleZh:validate(row.title,render(parts[0])),bodyZh:validate(row.body,render(parts[1]))};
}
if(o["self-test"]){
 const row={kind:"oeis",id:"A000001",sourceHash:"a".repeat(64),title:"A conjecture",body:"Prove $x=x$ and see https://example.org/a"};
 const result=await translateRow(row,async group=>group.map(()=>"中文"));
 assert.deepEqual(protectedParts(result.bodyZh),protectedParts(row.body));assert.equal(result.sourceHash,row.sourceHash);
 assert.throws(()=>split("Broken $x"));assert.throws(()=>validate("Prove $x=x$","证明 $x=y$"));
 console.log("Snapshot executor fixtures passed; no external requests");process.exit(0)
}
assert.ok(o.input,"--input required");const pack=JSON.parse(await readFile(o.input,"utf8"));
assert.equal(pack.schema,1);assert.match(pack.revision,/^[a-f0-9]{40}$/);assert.ok(Array.isArray(pack.rows)&&pack.rows.length<=5000);
const source=new Map();for(const row of pack.rows){assert.ok(["mo","oeis"].includes(row.kind)&&typeof row.id==="string");assert.match(row.sourceHash,/^[a-f0-9]{64}$/);assert.ok(typeof row.title==="string"&&typeof row.body==="string");assert.ok(!source.has(key(row)));source.set(key(row),row)}
const parallel=Number(o.parallel),max=Number(o["max-chars"]);assert.ok(Number.isSafeInteger(parallel)&&parallel>=1&&parallel<=8&&Number.isSafeInteger(max)&&max>0&&max<=100000000);
const done=new Map();try{for(const line of (await readFile(o.ledger,"utf8")).split("\n").filter(Boolean)){const x=JSON.parse(line);if(x.revision!==pack.revision||!source.has(key(x)))continue;const row=source.get(key(x));validate(row.title,x.titleZh);validate(row.body,x.bodyZh);done.set(key(x),x)}}catch(e){if(e.code!=="ENOENT")throw e}
if(!o.execute){console.log(JSON.stringify({scope:"预检，不请求翻译服务",rows:source.size,resumable:done.size,pending:source.size-done.size,maxChars:max}));process.exit(0)}
const raw=process.env.LIBRETRANSLATE_URL;assert.ok(raw,"Set LIBRETRANSLATE_URL to an explicitly authorized service");
const endpoint=new URL(raw);assert.ok(endpoint.protocol==="https:"||endpoint.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(endpoint.hostname));assert.ok(!endpoint.username&&!endpoint.password&&!endpoint.hash);
let sent=0,failed=0,cursor=0,ledgerWrites=Promise.resolve();const pending=pack.rows.filter(x=>!done.has(key(x)));
async function translate(group){
 const n=group.reduce((a,s)=>a+s.length,0);if(sent+n>max)throw Error("Character budget exhausted");sent+=n;
 const payload={q:group,source:"en",target:"zh",format:"text"};if(process.env.LIBRETRANSLATE_API_KEY)payload.api_key=process.env.LIBRETRANSLATE_API_KEY;
 const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error("Translation HTTP "+response.status);
 const data=await response.json();assert.ok(Array.isArray(data.translatedText));return data.translatedText
}
async function worker(){while(cursor<pending.length){const row=pending[cursor++];try{const x={...await translateRow(row,translate),revision:pack.revision};ledgerWrites=ledgerWrites.then(()=>appendFile(o.ledger,JSON.stringify(x)+"\n","utf8"));await ledgerWrites;done.set(key(x),x)}catch(e){failed++;console.error(JSON.stringify({id:row.kind+":"+row.id,error:String(e.message).slice(0,300)}))}}}
await Promise.all(Array.from({length:parallel},worker));await ledgerWrites;
const rows=pack.rows.filter(x=>done.has(key(x))).map(x=>{const {revision,...y}=done.get(key(x));return y});
await writeFile(o.out,JSON.stringify({schema:1,revision:pack.revision,rows},null,2)+"\n");
console.log(JSON.stringify({completed:rows.length,pending:source.size-rows.length,failed,charactersSent:sent,scope:"待审译稿，不是已审译文"}));
if(failed)process.exitCode=1;
