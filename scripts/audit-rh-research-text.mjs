// Build a searchable title index and conservative duplicate-review queue from licensed excerpts.
// Exact text equality and normalized title equality are NOT mathematical equivalence.
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const dir="cloudflare-rh/public/open-math-text";
const rev="8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93";
const sha=x=>createHash("sha256").update(x).digest("hex");
const norm=x=>x.normalize("NFKC").toLowerCase().replace(/\s+/gu," ").trim();
const key=r=>r.kind+":"+r.id;
function derive(records){
 const rows=[],seen=new Set(),bodies=new Map(),titles=new Map();
 const group=(m,k,id)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(id)};
 for(const r of records){
  assert.ok(r.kind==="mo"&&/^[1-9]\d*$/.test(r.id)||r.kind==="oeis"&&/^A\d{6}$/.test(r.id));
  assert.ok(typeof r.title==="string"&&r.title.trim()&&r.title.length<=1000&&typeof r.body==="string"&&r.body.trim());
  assert.equal(r.sourceHash,sha(r.body));assert.equal(r.license,"CC BY-SA 4.0");
  const k=key(r);assert.ok(!seen.has(k),k);seen.add(k);
  rows.push([r.kind,r.id,r.title,r.sourceHash]);
  group(bodies,r.sourceHash,k);
  // Keep mathematical punctuation and signs; do not strip or reorder formula tokens.
  if(norm(r.title).length>=12)group(titles,norm(r.title),k);
 }
 const groups=(m,reason)=>[...m.entries()].filter(([,ids])=>ids.length>1).map(([k,ids])=>({id:sha(reason+"\0"+k).slice(0,24),reason,records:ids.sort(),status:"review-required"})).sort((a,b)=>a.id.localeCompare(b.id));
 const candidates=[...groups(bodies,"identical-excerpt"),...groups(titles,"normalized-title")];
 rows.sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1]));
 return {schema:1,revision:rev,total:rows.length,rows,candidates,notes:"No records merged. Equal excerpts may be truncated; equal titles do not establish mathematical equivalence. Chinese translation and review remain outstanding."};
}
if(process.argv.includes("--self-test")){
 const make=(id,title,body)=>({kind:"mo",id,title,body,sourceHash:sha(body),license:"CC BY-SA 4.0"});
 const d=derive([make("1","A research title","same"),make("2","A research title","same"),make("3","A different title","x < y"),make("4","A different title","x > y")]);
 assert.equal(d.total,4);assert.equal(d.candidates.filter(x=>x.reason==="identical-excerpt").length,1);assert.equal(d.candidates.filter(x=>x.reason==="normalized-title").length,2);assert.ok(d.candidates.every(x=>x.status==="review-required"));console.log("Text audit fixtures passed");process.exit(0);
}
const manifest=JSON.parse(await readFile(join(dir,"manifest.json"),"utf8"));
assert.equal(manifest.revision,rev);
const files=(await readdir(dir)).filter(x=>/^(mo|oeis)-\d{2}\.json$/.test(x)).sort();
assert.equal(files.length,manifest.shards);
const records=[];for(const file of files){const data=JSON.parse(await readFile(join(dir,file),"utf8"));records.push(...data)}
assert.equal(records.length,manifest.total);
const data=derive(records);
const out=process.argv[2]||"dist-rh";
await writeFile(join(out,"open-math-text-search.json"),JSON.stringify({schema:1,revision:rev,total:data.total,rows:data.rows.map(([kind,id,title])=>[kind,id,title])}));
const audit={schema:1,revision:rev,total:data.total,exactGroups:data.candidates.filter(x=>x.reason==="identical-excerpt").length,titleGroups:data.candidates.filter(x=>x.reason==="normalized-title").length,candidates:data.candidates,notes:data.notes};
await writeFile(join(out,"open-math-text-audit.json"),JSON.stringify(audit));
await writeFile(join(out,"open-math-translation-queue.json"),JSON.stringify({schema:1,revision:rev,total:data.total,rows:data.rows.map(([kind,id,title,sourceHash])=>({kind,id,sourceHash,status:"not-translated"})),note:"Queue only; no translation claimed."}));
console.log("TEXT_AUDIT "+JSON.stringify({total:data.total,exactGroups:audit.exactGroups,titleGroups:audit.titleGroups,translationPending:data.total}));
