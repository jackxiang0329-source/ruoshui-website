// Small reproducible build for browser acceptance, without TeX or external services.
import {cp,mkdir} from 'node:fs/promises';
import {build} from 'esbuild';
const out=process.argv[2]||'.mdnice-browser-dist';
await mkdir(out+'/toolbox',{recursive:true});
for(const file of ['mdnice.html','mdnice.js','mdnice-core.js','mdnice-library.js','mdnice-config.json','mdnice-formula.js'])await cp('cloudflare-rh/public/toolbox/'+file,out+'/toolbox/'+file);
await cp('cloudflare-rh/public/_headers',out+'/_headers');
await cp('cloudflare-rh/public/research-hub.html',out+'/research-hub.html');
await cp('cloudflare-rh/public/toolbox/index.html',out+'/toolbox/index.html');
await build({entryPoints:['cloudflare-rh/src/mdnice-renderer.js'],outfile:out+'/toolbox/markdown-pro.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'});

await build({entryPoints:['cloudflare-rh/src/mdnice-diagram.js'],outfile:out+'/toolbox/mdnice-diagram.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'});
const {stageMathJax}=await import('./stage-mathjax.mjs');await stageMathJax(out+'/toolbox');

for(const file of ['research-project-core.mjs','research-project-store.mjs'])await cp('cloudflare-rh/public/'+file,out+'/'+file);
