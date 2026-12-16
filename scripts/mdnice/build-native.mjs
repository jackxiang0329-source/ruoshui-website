// Small reproducible build for browser acceptance, without TeX or external services.
import {cp,mkdir} from 'node:fs/promises';
import {stageMdnice} from './stage-native.mjs';
const out=process.argv[2]||'.mdnice-browser-dist';
await mkdir(out+'/toolbox',{recursive:true});
for(const file of ['mdnice.html','mdnice.js','mdnice-core.js','mdnice-library.js','mdnice-config.json','mdnice-formula.js'])await cp('cloudflare-rh/public/toolbox/'+file,out+'/toolbox/'+file);
await cp('cloudflare-rh/public/_headers',out+'/_headers');
await cp('cloudflare-rh/public/research-hub.html',out+'/research-hub.html');
await cp('cloudflare-rh/public/toolbox/index.html',out+'/toolbox/index.html');
await stageMdnice(out);

for(const file of ['research-project-core.mjs','research-project-store.mjs'])await cp('cloudflare-rh/public/'+file,out+'/'+file);
