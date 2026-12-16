// Pinned Apache-2.0 MathJax distribution; never executes install scripts.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
export const MATHJAX_VERSION='3.2.1';
const ASSETS=[
 ['es5/tex-svg-full.js','mdnice-mathjax.js',2275113,'87d82f5c3b1fe8c1e0c95379a881204a4c7077fee45602414a11850266728e12'],
 ['LICENSE','mdnice-mathjax.LICENSE',11358,'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30']
];
export async function stageMathJax(out){
 const verified=[];
 for(const [path,name,bytes,digest] of ASSETS){
  let data;
  if(process.env.RHMATH_MATHJAX_DIR){
   const file=join(resolve(process.env.RHMATH_MATHJAX_DIR),path),info=await lstat(file);
   if(!info.isFile()||info.size!==bytes)throw Error('MathJax asset size/type mismatch: '+name);
   data=await readFile(file);
  }
  else{
   const res=await fetch('https://cdn.jsdelivr.net/npm/mathjax-full@'+MATHJAX_VERSION+'/'+path,{redirect:'error',signal:AbortSignal.timeout(60000)});
   if(!res.ok)throw Error('MathJax distribution unavailable: '+res.status);
   const reader=res.body.getReader(),parts=[];let size=0;
   try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>bytes)throw Error('MathJax asset too large');parts.push(Buffer.from(value))}}finally{await reader.cancel()}
   data=Buffer.concat(parts);
  }
  if(data.length!==bytes||createHash('sha256').update(data).digest('hex')!==digest)throw Error('MathJax asset integrity mismatch: '+name);
  verified.push([name,data]);
 }
 // Validate every input before creating or changing output files.
 await mkdir(out,{recursive:true});
 for(const [name,data] of verified)await writeFile(join(out,name),data);
}
