// Shared production/isolated browser bundling. Fixed dependencies and pinned MathJax.
import {mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {build} from 'esbuild';
import {stageMathJax} from '../stage-mdnice-mathjax.mjs';
export async function stageMdnice(destination){
 const out=resolve(destination,'toolbox');
 await mkdir(out,{recursive:true});
 for(const [source,name] of [['mdnice-renderer.js','markdown-pro.mjs'],['mdnice-diagram.js','mdnice-diagram.mjs']]){
  await build({entryPoints:[join('cloudflare-rh','src',source)],outfile:join(out,name),bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'});
 }
 await stageMathJax(out);
}
