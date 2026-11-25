import {cp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const source=resolve('rh-observatory'),out=resolve('dist-rh');
const html=await readFile(source+'/index.html','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if(scripts.length!==1)throw Error('Unexpected script count');
new Script(scripts[0][1]);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
if(new Set(ids).size!==ids.length)throw Error('Duplicate ID');
for(const m of scripts[0][1].matchAll(/\$\("([^"]+)"\)/g))if(!ids.includes(m[1]))throw Error('Missing ID '+m[1]);
const validHistory=d=>Array.isArray(d?.commits)&&d.commits.length>=2&&d.commits.every(c=>/^[a-f0-9]{7,40}$/.test(c.sha)&&Number.isFinite(c.code)&&c.code>=0&&Number.isFinite(Date.parse(c.date)));
const baseline=JSON.parse(await readFile(source+'/data-snapshot.json','utf8'));
if(!validHistory(baseline))throw Error('Invalid bundled data snapshot');
await rm(out,{recursive:true,force:true});await mkdir(out+'/upstream',{recursive:true});
await cp(source+'/index.html',out+'/index.html');await cp(source+'/data-snapshot.json',out+'/data-snapshot.json');
const jobs=[
['data-snapshot.json',['https://rh-shrink.github.io/data.json','https://raw.githubusercontent.com/rh-shrink/rh-shrink.github.io/main/site/data.json'],d=>validHistory(d)&&Date.parse(d.commits.at(-1).date)>=Date.parse(baseline.commits.at(-1).date)],
['upstream/graph.json',['https://rh-shrink.github.io/graph.json'],d=>d?.original?.matrix&&d?.now?.matrix],
['upstream/mathlib.json',['https://rh-shrink.github.io/mathlib.json','https://raw.githubusercontent.com/rh-shrink/rh-shrink.github.io/main/site/mathlib.json'],d=>d?.now?.matrix&&d?.now?.text],
['upstream/clusters.json',['https://riemannhypothesissolved.com/api/clusters.json'],d=>Array.isArray(d?.clusters)||Array.isArray(d)],
['upstream/themes.json',['https://riemannhypothesissolved.com/api/themes.json'],d=>Array.isArray(d?.themes)||Array.isArray(d)],
['upstream/proof-index.json',['https://aavishkar331.github.io/riemann-hypothesis-explorer/data.json','https://raw.githubusercontent.com/aavishkar331/riemann-hypothesis-explorer/main/docs/data.json'],d=>Array.isArray(d?.nodes)&&Array.isArray(d?.roots)]
];
async function sync([path,urls,validate]){
 for(const url of urls){try{const r=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{Accept:'application/json'}});if(!r.ok)continue;const b=Buffer.from(await r.arrayBuffer());if(b.length>24*1024*1024)throw Error('File too large');const d=JSON.parse(b.toString('utf8'));if(!validate(d))throw Error('Unexpected schema or stale data');await writeFile(out+'/'+path,b);return {path,source:url,sha256:createHash('sha256').update(b).digest('hex'),bytes:b.length,status:'downloaded',retrievedAt:new Date().toISOString()};}catch(e){console.warn(path,url,e.message)}}
 if(path==='data-snapshot.json'){const b=await readFile(out+'/'+path);return {path,source:'repository snapshot',sha256:createHash('sha256').update(b).digest('hex'),bytes:b.length,status:'bundled fallback'};}return {path,status:'upstream unavailable'};
}
const records=process.argv.includes('--offline')?[{path:'data-snapshot.json',status:'bundled fallback'}]:await Promise.all(jobs.map(sync));
await writeFile(out+'/manifest.json',JSON.stringify({builtAt:new Date().toISOString(),records},null,2)+'\n');
await writeFile(out+'/_headers','/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n/index.html\n  Cache-Control: no-cache\n/data-snapshot.json\n  Cache-Control: public, max-age=300\n/upstream/*\n  Cache-Control: public, max-age=3600\n');
console.log('Ready: '+out);console.log(records.map(x=>x.path+': '+x.status).join('\n'));
