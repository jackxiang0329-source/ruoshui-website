import {cp,rm,mkdir,writeFile} from 'node:fs/promises';
await rm('dist-pages',{recursive:true,force:true});await mkdir('dist-pages');await cp('public','dist-pages',{recursive:true});await cp('src/worker.js','dist-pages/_worker.js');await writeFile('dist-pages/_routes.json',JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
