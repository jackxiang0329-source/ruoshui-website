import {readFile,stat} from 'node:fs/promises';
import {planCatalogImport} from './catalog-import-plan.mjs';
try{
 if(process.argv.length!==3)throw Error('input');
 const path=process.argv[2],info=await stat(path);
 if(!info.isFile()||info.size>8*1024*1024)throw Error('input');
 const bytes=await readFile(path);
 if(bytes.length>8*1024*1024)throw Error('input');
 const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 console.log(JSON.stringify(planCatalogImport(manifest),null,2));
}catch{console.error('Catalog preview rejected: invalid input or approval manifest');process.exitCode=1}
