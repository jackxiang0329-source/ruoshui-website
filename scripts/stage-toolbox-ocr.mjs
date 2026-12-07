// Version-exact npm archives, no install lifecycle scripts, extract only fixed members.
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseIp,scanCountryCsv} from '../cloudflare-rh/public/toolbox/toolbox-geo-ip.js';
const packages=[
 ['tesseract.js','6.0.1',[['dist/tesseract.esm.min.js','tesseract.esm.min.js'],['dist/worker.min.js','worker.min.js'],['dist/worker.min.js.LICENSE.txt','worker.LICENSE.txt'],['dist/tesseract.min.js.LICENSE.txt','tesseract.LICENSE.txt'],['LICENSE.md','tesseract-package.LICENSE.md']]],
 ['tesseract.js-core','6.0.0',[['tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],['LICENSE','core.LICENSE']]],
 ['@tesseract.js-data/eng','1.0.0',[['4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],['README.md','eng.README.md']]],
 ['@tesseract.js-data/chi_sim','1.0.0',[['4.0.0_best_int/chi_sim.traineddata.gz','chi_sim.traineddata.gz'],['README.md','chi_sim.README.md']]],
 ['opencc-js','1.0.5',[['dist/esm/full.js','opencc.mjs'],['LICENSE','opencc.LICENSE']]],
 ['pinyin-pro','3.26.0',[['dist/index.mjs','pinyin.mjs'],['LICENSE','pinyin.LICENSE']]],
 ['js-yaml','5.5.0',[['dist/js-yaml.mjs','yaml.mjs'],['LICENSE','yaml.LICENSE']]]
];
function run(cmd,args,cwd){
 const r=spawnSync(cmd,args,{cwd,maxBuffer:64*1024*1024,timeout:180000,encoding:null});
 if(r.error||r.status!==0)throw Error('OCR资源构建失败：'+cmd+' '+args[0]+' '+String(r.stderr||'').slice(0,300));return r.stdout;
}
export async function stageToolboxOcr(dest){
 const temp=await mkdtemp(join(tmpdir(),'rh-ocr-'));await mkdir(dest,{recursive:true});
 try{
  const manifest={schema:1,packages:{},assets:{}};
  for(const [name,version,files] of packages){
   const [meta]=JSON.parse(run('npm',['pack',name+'@'+version,'--ignore-scripts','--json','--registry=https://registry.npmjs.org'],temp).toString('utf8'));
   const filename=name.replace(/^@/,'').replace('/','-')+'-'+version+'.tgz';
   if(meta.name!==name||meta.version!==version||meta.filename!==filename)throw Error('npm归档身份不一致：'+name+'@'+version+' / '+JSON.stringify({name:meta.name,version:meta.version,filename:meta.filename}));
   const published=JSON.parse(run('npm',['view',name+'@'+version,'dist.integrity','--json','--registry=https://registry.npmjs.org'],temp).toString('utf8'));
   if(typeof published!=='string'||!/^sha512-[A-Za-z0-9+/=]+$/.test(published)||meta.integrity!==published)throw Error('npm归档摘要不一致：'+name+'@'+version);
   const tar=join(temp,meta.filename),bytes=await readFile(tar),integrity='sha512-'+createHash('sha512').update(bytes).digest('base64');
   if(integrity!==meta.integrity)throw Error('OCR npm归档完整性不一致');
   manifest.packages[name]={version,integrity};
   const members=new Set(run('tar',['-tzf',tar],temp).toString('utf8').split('\n'));
   const pkg=JSON.parse(run('tar',['-xOzf',tar,'package/package.json'],temp).toString('utf8'));if(pkg.name!==name||pkg.version!==version)throw Error('归档内package.json身份不一致：'+name);
   for(let [member,target] of files){
    // npm packages vary the license filename; accept only the exact known alternatives.
    if(!members.has('package/'+member)&&member==='LICENSE.md'&&members.has('package/LICENSE'))member='LICENSE';
    if(!members.has('package/'+member)&&member==='LICENSE'&&members.has('package/LICENSE.md'))member='LICENSE.md';
    if(!members.has('package/'+member))throw Error('OCR资源缺失：'+name+'/'+member);
    const data=run('tar',['-xOzf',tar,'package/'+member],temp);
    if(!data.length||data.length>25*1024*1024)throw Error('OCR资源超限');
    await writeFile(join(dest,target),data);manifest.assets[target]={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
   }
  }
  // DB-IP numeric range snapshots: fixed Git commit, byte count and Git blob SHA-1.
  // Record a SHA-256 in the existing distribution integrity manifest as well.
  const ipCommit='d407cb626da80c017543fced8630e1747ed30afa';
  for(const [name,size,blob] of [['dbip-country-ipv4-num.csv',6853837,'0adc3e99e621a1648594fda618c1463214d36d7b'],['dbip-country-ipv6-num.csv',12226464,'fe7b0af0b2f24073c6a865bb5bd71cd9a04e4dd4'],['DBIP-LICENSE',511,'8b9a5a16a1b6689fc241897a4b1d1af5f3a78928']]){
   const data=run('curl',['--fail','--silent','--show-error','--max-time','120','--max-filesize',String(size),'--proto','=https','https://raw.githubusercontent.com/ip-location-db/dbip-country/'+ipCommit+'/'+name],temp);
   if(data.length!==size||createHash('sha1').update('blob '+size+'\0').update(data).digest('hex')!==blob)throw Error('DB-IP 固定快照完整性不一致：'+name);
   // Validate the same pinned bytes and lookup implementation before publishing assets.
   if(name.endsWith('.csv')){
    const ipv4=name.includes('ipv4'),probe=parseIp(ipv4?'1.0.0.1':'2001:4860:4860::8888');
    const audit=scanCountryCsv(data.toString('utf8'),probe,{conflictPolicy:'query'});
    if(!audit.hit||audit.ambiguousCodes.length||(ipv4&&audit.hit.countryCode!=='AU')||audit.count<(ipv4?100000:10000))throw Error('DB-IP 固定快照唯一匹配验收失败：'+name);
    console.log('DB-IP 固定快照验收：'+JSON.stringify({name,count:audit.count,normalized:audit.normalizedCount,conflictingRanges:audit.conflictingRanges,firstConflict:audit.firstConflict,probeCountry:audit.hit.countryCode}));
   }
   await writeFile(join(dest,name),data);manifest.assets[name]={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
  }
  manifest.packages['dbip-country']={commit:ipCommit,license:'CC-BY-4.0'};
  await writeFile(join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 }finally{await rm(temp,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href&&process.argv[2])await stageToolboxOcr(resolve(process.argv[2]));
