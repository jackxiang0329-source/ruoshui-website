// Version-exact npm archives, no install lifecycle scripts, extract only fixed members.
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const packages=[
 ['tesseract.js','6.0.1',[['dist/tesseract.esm.min.js','tesseract.esm.min.js'],['dist/worker.min.js','worker.min.js'],['dist/worker.min.js.LICENSE.txt','worker.LICENSE.txt'],['dist/tesseract.min.js.LICENSE.txt','tesseract.LICENSE.txt'],['LICENSE.md','tesseract-package.LICENSE.md']]],
 ['tesseract.js-core','6.0.0',[['tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],['LICENSE','core.LICENSE']]],
 ['@tesseract.js-data/eng','1.0.0',[['4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],['README.md','eng.README.md']]],
 ['@tesseract.js-data/chi_sim','1.0.0',[['4.0.0_best_int/chi_sim.traineddata.gz','chi_sim.traineddata.gz'],['README.md','chi_sim.README.md']]]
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
   if(meta.name!==name||meta.version!==version||typeof meta.filename!=='string'||!/^[-a-z0-9.]+\.tgz$/.test(meta.filename)||!/^sha512-[A-Za-z0-9+/=]+$/.test(meta.integrity||''))throw Error('OCR npm归档身份不一致');
   const tar=join(temp,meta.filename),bytes=await readFile(tar),integrity='sha512-'+createHash('sha512').update(bytes).digest('base64');
   if(integrity!==meta.integrity)throw Error('OCR npm归档完整性不一致');
   manifest.packages[name]={version,integrity};
   const members=new Set(run('tar',['-tzf',tar],temp).toString('utf8').split('\n'));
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
  await writeFile(join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 }finally{await rm(temp,{recursive:true,force:true})}
}
if(process.argv[2])await stageToolboxOcr(resolve(process.argv[2]));
