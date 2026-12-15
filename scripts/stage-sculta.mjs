// Isolated, pinned upstream distribution. Do not modify the app dependency lockfile.
import {mkdtemp,readFile,writeFile,copyFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {build,validate} from '../cloudflare-rh/public/sculta/model-core.mjs';
const version='0.4.7',name='sculta-3d@'+version;
const tmp=await mkdtemp(join(tmpdir(),'ruoshui-sculta-'));
const target=resolve(process.argv[2]||'dist-rh','sculta/vendor');
function run(command,args){
 const result=spawnSync(command,args,{cwd:tmp,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024,shell:process.platform==='win32'&&command==='npm'});
 if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||command+' failed');
 return result.stdout;
}
try{
 const gitHead=JSON.parse(run('npm',['view',name,'gitHead','--json'])).trim();
 assert.match(gitHead,/^[a-f0-9]{40}$/,'Missing exact npm source revision');
 const pack=JSON.parse(run('npm',['pack',name,'--ignore-scripts','--json']))[0];
 assert.equal(pack.name,'sculta-3d');assert.equal(pack.version,version);assert.match(pack.integrity,/^sha512-/);
 assert.equal(pack.filename,'sculta-3d-'+version+'.tgz');
 run('tar',['-xzf',pack.filename]);
 const pkg=JSON.parse(await readFile(join(tmp,'package/package.json'),'utf8'));
 assert.equal(pkg.version,version);assert.equal(pkg.license,'GPL-3.0-or-later');
 const wasm=await readFile(join(tmp,'package/wasm/sculta.wasm'));
 assert.ok(WebAssembly.validate(wasm),'Invalid Sculta WASM');
 const {loadSculta}=await import(pathToFileURL(join(tmp,'package/lib/edge.mjs')).href);
 const engine=await loadSculta(wasm,{fresh:true});
 const code='units("mm")\nflange = box(80, 40, 8) | cut(cyl(10, 20))';
 const preview=build(engine,{code,view:'quad',format:'png',mode:'preview'});
 assert.deepEqual([...preview.bytes.slice(0,8)],[137,80,78,71,13,10,26,10]);assert.equal(preview.report[0].watertight,true);
 const glb=build(engine,{code,view:'iso',format:'glb',mode:'export'});
 assert.equal(Buffer.from(glb.bytes.slice(0,4)).toString(),'glTF');
 for(const format of ['stl','step','obj','3mf','svg'])assert.ok(build(engine,{code,format,mode:'export'}).bytes.length>0,format);
 assert.throws(()=>build(engine,{code:'invalid = unknown_operation()',mode:'preview'}));
 assert.throws(()=>validate('x'.repeat(16385),'quad','glb'));
 assert.throws(()=>validate(code,'invalid','glb'));
 await mkdir(target,{recursive:true});
 for(const [src,dst] of [['lib/edge.mjs','edge.mjs'],['wasm/sculta.wasm','sculta.wasm'],['LICENSE','LICENSE']])await copyFile(join(tmp,'package',src),join(target,dst));
 const source='https://github.com/wrong-nebula/sculta/archive/'+gitHead+'.tar.gz';
 await writeFile(join(target,'version.json'),JSON.stringify({version,gitHead,integrity:pack.integrity,license:pkg.license,source})+'\n');
 console.log('Sculta '+version+': real WASM preview, strict validation and 6 model exports passed; source '+gitHead);
}finally{await rm(tmp,{recursive:true,force:true})}
