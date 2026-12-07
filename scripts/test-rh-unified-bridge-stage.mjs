import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stageBridge} from './stage-rh-unified-bridge.mjs';
const root=await mkdtemp(join(tmpdir(),'rhmath-bridge-'));
try{
 const input=join(root,'in'),out=join(root,'out');await mkdir(join(input,'assets'),{recursive:true});
 for(const p of ['rhmath-quick-source.tar.gz','texlyre-source.tar.gz','texlyre-LICENSE.txt','texlyre-source.txt'])await writeFile(join(input,p),'test fixture only');
 await writeFile(join(input,'assets','index-test.js'),'export {}');
 await writeFile(join(input,'bridge.html'),'<script type="module" src="/texlyre/rhmath-bridge/assets/index-test.js"></script>');
 const r=await stageBridge(input,out);assert.equal(Object.keys(r.files).length,6);
 assert.equal(JSON.parse(await readFile(join(out,'installation.json'))).scope,'static-bridge-only-not-resource-readiness');
 await assert.rejects(stageBridge(input,out));
 await writeFile(join(input,'unexpected.wasm'),'not allowed');await assert.rejects(stageBridge(input,join(root,'bad')),/不允许/);
 await rm(join(input,'unexpected.wasm'));await writeFile(join(input,'bridge.html'),'<script src="https://evil.example/a.js"></script>');await assert.rejects(stageBridge(input,join(root,'bad2')),/固定目录/);
 console.log('PASS: bridge static packaging (synthetic fixtures), strict paths, source required, no overwrite');
}finally{await rm(root,{recursive:true,force:true})}
