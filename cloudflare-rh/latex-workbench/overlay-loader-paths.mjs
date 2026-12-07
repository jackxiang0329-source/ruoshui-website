// Read metadata, never execute upstream loader code.
import {readFile,lstat} from 'node:fs/promises';
import {auditPackageLoader,MAX_LOADER_BYTES} from './package-inventory.mjs';
const [path]=process.argv.slice(2);
if(!path||process.argv.length!==3)throw Error('Expected one loader file');
const stat=await lstat(path);
if(!stat.isFile()||stat.size<1||stat.size>MAX_LOADER_BYTES)throw Error('Invalid loader size');
const paths=[];
const audit=auditPackageLoader(await readFile(path,'utf8'),(name,bytes)=>paths.push({name,bytes}));
if(audit.status!=='listed')throw Error('Unverifiable loader metadata: '+audit.reason);
process.stdout.write(JSON.stringify(paths)+'\n');
