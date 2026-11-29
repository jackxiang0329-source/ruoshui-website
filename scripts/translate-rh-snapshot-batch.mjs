// Independent snapshot translation: deterministic export and validated, resumable merge.
import {readFile,readdir,writeFile,rename} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
const {values:o}=parseArgs({options:{limit:{type:"string",default:"500"},out:{type:"string",default:"rhmath-translation-batch.json"},import:{type:"string"},apply:{type:"boolean",default:false},"self-test":{type:"boolean",default:false}}});
const root="cloudflare-rh/public/open-math-text",sha=s=>createHash("sha256").update(s,"utf8").digest("hex"),key=x=>x.kind+":"+x.id;
const protectedParts=s=>[...s.matchAll(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?!\$)[^\n$]+?(?<!\\)\$|https?:\/\/[^\s<>"')]+|\x60[^\x60\n]+\x60/g)].map(m=>m[0]);
function validate(x,y){
 assert.equal(key(x),key(y));assert.equal(x.sourceHash,y.sourceHash);
 for(const field of ["titleZh","bodyZh"])assert.ok(typeof y[field]==="string"&&/\p{Script=Han}/u.test(y[field])&&y[field].length<=50000);
 const fragments=protectedParts(x.body);assert.deepEqual(protectedParts(y.bodyZh),fragments);
 assert.deepEqual(protectedParts(y.titleZh),protectedParts(x.title));
 return {kind:x.kind,id:x.id,sourceHash:x.sourceHash,titleZh:y.titleZh,bodyZh:y.bodyZh,protectedFragments:fragments,status:"draft-zh",license:x.license,source:x.source,attribution:x.authors};
}
if(o["self-test"]){const x={kind:"oeis",id:"A000001",sourceHash:sha("Prove $x=x$"),title:"Test",body:"Prove $x=x$",license:"CC BY-SA 4.0",source:"https://oeis.org/A000001",authors:["test"]};const y={kind:x.kind,id:x.id,sourceHash:x.sourceHash,titleZh:"测试",bodyZh:"证明 $x=x$"};assert.equal(validate(x,y).status,"draft-zh");assert.throws(()=>validate(x,{...y,bodyZh:"证明 $x=y$"}));assert.throws(()=>validate(x,{...y,sourceHash:"bad"}));console.log("Snapshot batch fixtures passed");process.exit(0)}
const manifest=JSON.parse(await readFile(join(root,"manifest.json"),"utf8")),p=join(root,"zh-drafts.json"),drafts=JSON.parse(await readFile(p,"utf8"));
assert.equal(manifest.revision,drafts.revision);
const names=(await readdir(root)).filter(n=>/^(mo|oeis)-\d{2}\.json$/.test(n)).sort();
assert.equal(names.length,manifest.shards);
const source=new Map();for(const name of names)for(const x of JSON.parse(await readFile(join(root,name),"utf8"))){assert.equal(x.sourceHash,sha(x.body));assert.ok(!source.has(key(x)));source.set(key(x),x)}
assert.equal(source.size,manifest.total);
const done=new Set(drafts.rows.map(key));assert.equal(done.size,drafts.rows.length);
for(const x of drafts.rows)assert.equal(source.get(key(x)).sourceHash,x.sourceHash);
if(o.import){
 const d=JSON.parse(await readFile(o.import,"utf8"));assert.equal(d.schema,1);assert.equal(d.revision,manifest.revision);assert.ok(Array.isArray(d.rows));
 const additions=[];for(const y of d.rows){const x=source.get(key(y));assert.ok(x);const z=validate(x,y);if(done.has(key(y)))continue;done.add(key(y));additions.push(z)}
 if(o.apply){drafts.rows.push(...additions);drafts.total=drafts.rows.length;await writeFile(p+".tmp",JSON.stringify(drafts,null,2)+"\n");await rename(p+".tmp",p)}
 console.log(JSON.stringify({validated:additions.length,applied:!!o.apply,pending:source.size-done.size}));process.exit(0)
}
assert.ok(!o.apply,"--apply requires --import");
const limit=Number(o.limit);assert.ok(Number.isSafeInteger(limit)&&limit>0&&limit<=5000);
const rows=[...source.values()].filter(x=>!done.has(key(x))).slice(0,limit).map(({kind,id,sourceHash,title,body})=>({kind,id,sourceHash,title,body}));
await writeFile(o.out,JSON.stringify({schema:1,revision:manifest.revision,remaining:source.size-done.size,rows},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({exported:rows.length,remaining:source.size-done.size,scope:"固定来源待翻译任务包；不是完成的译稿"}));
