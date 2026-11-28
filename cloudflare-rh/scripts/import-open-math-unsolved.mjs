// UnsolvedMath: only original metadata/identifiers, not third-party prose or solution claims.
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import assert from "node:assert/strict";
const revision="d371ee917ac9647fbb06cd6fc529deec6f3dda82";
const origin="https://huggingface.co/datasets/ulamai/UnsolvedMath";
const license="CC-BY-4.0 (curation and original metadata only)";
const dataset=origin+"/blob/"+revision+"/problems.json";
const sets=[
 ["EP-","Erdős Problems","埃尔德什问题"],["KOU-","Kourovka Notebook","库罗夫卡群论问题"],["GREEN-","Green's 100 Open Problems","Ben Green 开放问题"],["OPG-","Open Problem Garden","开放问题园地"],["AIM-","AIM Workshop Problems","AIM 研讨会问题"],["OWR-","Oberwolfach Reports","Oberwolfach 研究问题"],["AMR-","AMR and arXiv Problems","数学文献开放问题"],["GUY-","Guy Problems","Guy 问题集"],["SMALE-","Smale Problems","Smale 问题"],["DARPA-","DARPA Challenges","DARPA 数学挑战"],["KIRBY-","Kirby Problems","Kirby 低维拓扑问题"],["HILBERT-","Hilbert's Problems","希尔伯特问题"],["MILLENNIUM-","Millennium Prize","千禧年数学问题"]];
const safeText=(x,max)=>typeof x==="string"&&x.length<=max?x.trim():"";
function url(x){try{const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null}catch{return null}}
export function convert(raw,{strict=true}={}){
 const data=Array.isArray(raw)?raw:raw?.problems;if(!Array.isArray(data))throw Error("Unexpected data shape");
 const rows=[],aliases=[],seen=new Set(),counts=new Map();let archived=0;
 for(const x of data){
  const num=safeText(x.problem_number,160);if(!num||seen.has(num))throw Error("Missing or repeated source number: "+num);seen.add(num);
  if(x.published===false){archived++;continue}if(x.published!==true)throw Error("Missing published flag: "+num);
  const hit=sets.find(([prefix])=>num.toUpperCase().startsWith(prefix));
  const source=hit?.[1]||"UnsolvedMath",label=hit?.[2]||"全球数学研究问题";
  const category=safeText(x.category?.name||x.category?.display_name,100);
  const field=category==="Topology"?"General Topology":category;
  const sourceUrl=url(x.source_url)||dataset;
  const entry={id:"source-unsolved-"+String(x.id),title:safeText(x.title,220)||num,titleZh:label+" "+num,source,fields:field?[field]:[],url:sourceUrl,locator:num,license,attribution:"UnsolvedMath Contributors · "+origin,metadataUrl:dataset,sourceNumber:num};
  if(!Number.isSafeInteger(x.id)||x.id<1)throw Error("Invalid numeric ID: "+num);
  const e=num.match(/^EP-(\d+)$/),g=num.match(/^GREEN-(\d+)$/i);
  if(e&&Number(e[1])>=1&&Number(e[1])<=1221)aliases.push({canonicalId:"source-erdos-"+Number(e[1]),...entry});
  else if(g&&Number(g[1])>=1&&Number(g[1])<=100)aliases.push({canonicalId:"source-green-"+Number(g[1]),...entry});
  else rows.push(entry);
  counts.set(source,(counts.get(source)||0)+1);
 }
 const all=[...rows,...aliases];if(new Set(all.map(x=>x.id)).size!==all.length)throw Error("Repeated numeric ID");
 if(strict&&(data.length!==19031||all.length!==17614||archived!==1417||counts.get("Erdős Problems")!==1221||counts.get("Kourovka Notebook")!==1934))throw Error("Pinned snapshot count mismatch "+JSON.stringify({total:data.length,published:all.length,archived,counts:Object.fromEntries(counts)}));
 const collections=[...counts].map(([title,count])=>({title,name:sets.find(x=>x[1]===title)?.[2]||title,url:origin,mode:"固定版本元数据",note:count+" 条公开来源记录；第三方正文不随索引转载，解题状态未由本站核验。"}));
 return {schema:1,source:"ulamai/UnsolvedMath",revision,sourceUrl:dataset,license,attribution:"UnsolvedMath Contributors",changes:"只选取公开记录的原始目录元数据、题名和出处，合并明确相同编号，不转载正文、背景或证明声明。",published:all.length,archived,rows,aliases,collections};
}
if(process.argv.includes("--self-test")){
 const sample=[{id:1,problem_number:"EP-1",published:true,title:"A",category:{name:"Number Theory"},source_url:"https://www.erdosproblems.com/1",statement:"PRIVATE SOURCE TEXT",status:"solved"},{id:2,problem_number:"KOU-1.1",published:true,title:"B",category:{name:"Group Theory"}},{id:3,problem_number:"GREEN-10",published:false}];
 const out=convert(sample,{strict:false});assert.equal(out.published,2);assert.equal(out.archived,1);assert.equal(out.aliases[0].canonicalId,"source-erdos-1");assert.equal(out.rows[0].source,"Kourovka Notebook");assert.ok(!JSON.stringify(out).includes("PRIVATE SOURCE TEXT"));assert.ok(!Object.hasOwn(out.aliases[0],"status"));assert.throws(()=>convert([...sample,sample[0]],{strict:false}));console.log("UnsolvedMath metadata checks passed");
}else{
 const file=process.env.OM_UNSOLVED_SOURCE_JSON;if(!file){console.log("UnsolvedMath snapshot not supplied; retaining bundled sources");process.exit(0)}
 const out=convert(JSON.parse(await readFile(file,"utf8")));const dest=process.argv[2]||"dist-rh";await writeFile(join(dest,"open-math-unsolved-index.json"),JSON.stringify(out));await writeFile(join(dest,"open-math-unsolved-attribution.txt"),"UnsolvedMath Contributors (2026). UnsolvedMath: A Curated Collection of Open Mathematics Problems.\n"+dataset+"\nCC BY 4.0: https://creativecommons.org/licenses/by/4.0/\n"+out.changes+"\nThird-party materials retain their own terms.\n");console.log(JSON.stringify({published:out.published,additional:out.rows.length,aliases:out.aliases.length,collections:out.collections.length,revision}));
}
