import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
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
 const valid='<script type="module" crossorigin src="/texlyre/rhmath-bridge/assets/index-test.js"></script>';
 await writeFile(join(input,'bridge.html'),valid);
 assert.equal((await stageBridge(input,join(root,'vite'))).files['bridge.html'].bytes,Buffer.byteLength(valid));
 for(const [i,html] of [
  valid+'<script>extra()</script>',
  valid.replace('src=','data-src='),
  valid.replace('index-test.js','index-test.css'),
  valid.replace('index-test.js','missing.js'),
  valid.replace('type="module"','type="text/javascript"'),
  valid.replace('src="','src="https://other.example/" src="'),
  Buffer.from([255,254,253])
 ].entries()){
  const target=join(root,'bad-html-'+i);
  await writeFile(join(input,'bridge.html'),html);
  await assert.rejects(stageBridge(input,target));
  await assert.rejects(readFile(join(target,'installation.json')),/ENOENT/);
 }
 // CI 导出的成品目录本身可以复用；但必须重算并严格比对原安装清单。
 const copied=join(root,'reinstalled'),originalManifest=await readFile(join(out,'installation.json'));
 assert.deepEqual(await stageBridge(out,copied),r);
 assert.deepEqual(await readFile(join(copied,'installation.json')),originalManifest);
 const target=join(out,'assets','index-test.js');
 await writeFile(target,'export { }');
 await assert.rejects(stageBridge(out,join(root,'tampered-asset')),/已有安装清单/);
 await writeFile(target,'export {}');
 await writeFile(join(out,'installation.json'),Buffer.concat([originalManifest,Buffer.from(' ')]));
 await assert.rejects(stageBridge(out,join(root,'tampered-manifest')),/已有安装清单/);
 await rm(join(out,'installation.json'));
 await symlink(join(copied,'installation.json'),join(out,'installation.json'));
 await assert.rejects(stageBridge(out,join(root,'symlink-manifest')),/已有安装清单/);
 for(const name of ['tampered-asset','tampered-manifest','symlink-manifest']){
  await assert.rejects(readFile(join(root,name,'installation.json')),/ENOENT/);
 }
 console.log('PASS: bridge static packaging (synthetic fixtures), strict paths, source required, no overwrite');
}finally{await rm(root,{recursive:true,force:true})}
