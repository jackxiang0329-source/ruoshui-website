import {readFile,stat} from 'node:fs/promises';
import {planCatalogImport} from './catalog-import-plan.mjs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
async function readManifest(path){
 const info=await stat(path);
 if(!info.isFile()||info.size>8*1024*1024)throw Error('input');
 const bytes=await readFile(path);
 if(bytes.length>8*1024*1024)throw Error('input');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
try{
 const args=process.argv.slice(2);
 let plan;
 if(args.length===2&&args[0]==='--check'){planCatalogImport(await readManifest(args[1]));console.log('Catalog approval manifest valid');}
 else if(args.length===1&&!args[0].startsWith('--'))plan=planCatalogImport(await readManifest(args[0]));
 else if(args.length===3&&args[0]==='--compare')plan=compareCatalogReleases(await readManifest(args[1]),await readManifest(args[2]));
 else throw Error('input');
 if(plan!==undefined)console.log(JSON.stringify(plan,null,2));
}catch{console.error('Catalog preview rejected: invalid input or approval manifest');process.exitCode=1}
