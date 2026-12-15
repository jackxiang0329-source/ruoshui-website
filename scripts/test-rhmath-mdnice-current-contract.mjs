import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root='cloudflare-rh/public/toolbox/';
const js=readFileSync(root+'mdnice.js','utf8'),html=readFileSync(root+'mdnice.html','utf8');
assert.deepEqual(JSON.parse(readFileSync(root+'mdnice-config.json','utf8')),{enabled:false,origin:null});
for(const id of ['projectRefresh','projectSelect','projectRegister','projectSnapshot','assetSelect','assetInsert','assetDelete','syncCheck','syncToken','syncRead','syncPush','syncClear'])assert.ok(html.includes('id="'+id+'"'),id);
for(const marker of ["core.fileReference(file)","store.commitProject(db,project.id,project.revision,command)","mergeBackup(library,JSON.stringify(remote),id)","readSyncJson(r,signal,4096)","method:'POST'","ack?.ok!==true","if(r.status===412)"])assert.ok(js.includes(marker),marker);
console.log('Markdown Nice current registration, cloud acknowledgement and default-off source contract passed');
