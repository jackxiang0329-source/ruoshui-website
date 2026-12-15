import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink,access} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {stageMathJax,MATHJAX_VERSION} from './mdnice/stage-mathjax.mjs';
const root=await mkdtemp(join(tmpdir(),'rh-mdnice-stage-')),src=join(root,'src'),out=join(root,'out'),file=join(src,'es5','tex-svg-full.js');
const previous=process.env.RHMATH_MATHJAX_DIR,originalFetch=globalThis.fetch;
try{
 assert.equal(MATHJAX_VERSION,'3.2.1');
 await mkdir(join(src,'es5'),{recursive:true});process.env.RHMATH_MATHJAX_DIR=src;
 await assert.rejects(stageMathJax(out),/ENOENT/);await assert.rejects(access(out),/ENOENT/);
 await writeFile(file,'wrong size');await assert.rejects(stageMathJax(out),/size\/type mismatch/);await assert.rejects(access(out),/ENOENT/);
 await writeFile(file,Buffer.alloc(2275113));await assert.rejects(stageMathJax(out),/integrity mismatch/);await assert.rejects(access(out),/ENOENT/);
 await mkdir(out);await writeFile(join(out,'mdnice-mathjax.js'),'existing');await assert.rejects(stageMathJax(out),/integrity mismatch/);assert.equal(await readFile(join(out,'mdnice-mathjax.js'),'utf8'),'existing');
 await rm(file);await mkdir(file);await assert.rejects(stageMathJax(out),/size\/type mismatch/);await rm(file,{recursive:true});
 await writeFile(join(src,'fake'),Buffer.alloc(2275113));await symlink(join(src,'fake'),file);await assert.rejects(stageMathJax(out),/size\/type mismatch/);
 delete process.env.RHMATH_MATHJAX_DIR;let calls=0;
 globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,'https://cdn.jsdelivr.net/npm/mathjax-full@3.2.1/es5/tex-svg-full.js');assert.equal(options.redirect,'error');return new Response(null,{status:503})};
 await assert.rejects(stageMathJax(out),/unavailable: 503/);assert.equal(calls,1);
 globalThis.fetch=async()=>new Response(new Uint8Array(2275114));await assert.rejects(stageMathJax(out),/asset too large/);
 globalThis.fetch=async()=>new Response(new Uint8Array(2275113));await assert.rejects(stageMathJax(out),/integrity mismatch/);
 assert.equal(await readFile(join(out,'mdnice-mathjax.js'),'utf8'),'existing');await assert.rejects(access(join(out,'mdnice-mathjax.LICENSE')),/ENOENT/);
 console.log('MathJax 固定资源：19 项断言通过（实际文件系统与模拟 HTTP，未取得真实发行包）');
}finally{globalThis.fetch=originalFetch;if(previous===undefined)delete process.env.RHMATH_MATHJAX_DIR;else process.env.RHMATH_MATHJAX_DIR=previous;await rm(root,{recursive:true,force:true})}
