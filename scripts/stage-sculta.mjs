// Isolated, pinned upstream distribution. Do not modify the app dependency lockfile.
import {mkdtemp,readFile,writeFile,copyFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {build as bundle} from 'esbuild';
import {SCULTA_RELEASE,verifyReleasePack} from './sculta-release-identity.mjs';
import {build,validate} from '../cloudflare-rh/public/sculta/model-core.mjs';
import {templateScript} from '../cloudflare-rh/public/sculta/templates.mjs';
import {materialStatement,unchangedGeometry} from '../cloudflare-rh/public/sculta/material-core.mjs';
import {transformPlan,checkTransform} from '../cloudflare-rh/public/sculta/transform-core.mjs';
const version=SCULTA_RELEASE.version,name=SCULTA_RELEASE.name+'@'+version;
const tmp=await mkdtemp(join(tmpdir(),'ruoshui-sculta-'));
const target=resolve(process.argv[2]||'dist-rh','sculta/vendor');
function run(command,args){
 const result=spawnSync(command,args,{cwd:tmp,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024,shell:process.platform==='win32'&&command==='npm'});
 if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||command+' failed');
 return result.stdout;
}
try{
 for(const path of ['scripts/test-sculta-release-identity.mjs','scripts/test-sculta-ai.mjs','scripts/test-sculta-project.mjs','scripts/test-sculta-templates.mjs','scripts/test-sculta-measurement.mjs','scripts/test-sculta-view.mjs','scripts/test-sculta-query.mjs','scripts/test-sculta-history.mjs','scripts/test-sculta-material.mjs','scripts/test-sculta-transform.mjs']){const tests=spawnSync(process.execPath,[path],{stdio:'inherit'});assert.equal(tests.status,0,path)}
 const pack=JSON.parse(run('npm',['pack',name,'--ignore-scripts','--json']))[0];
 assert.equal(pack?.filename,'sculta-3d-'+version+'.tgz');
 const {gitHead,shasum,integrity}=verifyReleasePack(pack,await readFile(join(tmp,pack.filename)));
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
 for(const kind of ['sphere','ellipsoid','torus','cone','water','sc','bcc','fcc']){const code=templateScript(kind,{a:20,b:8,c:12});const result=build(engine,{code,mode:'export',format:'glb'});assert.equal(Buffer.from(result.bytes.slice(0,4)).toString(),'glTF',kind);assert.ok(result.report.every(p=>p.watertight),kind)}
 const measured=build(engine,{code:'units("mm")\npart = box(10,20,30)',mode:'measure',part:'part'}).measurement;
 assert.equal(measured.unit,'mm');assert.ok(measured.size.every((v,i)=>Math.abs(v-[10,20,30][i])<1e-6));assert.ok(Math.abs(measured.surfaceArea-2200)<1e-5);
 const cross=build(engine,{code:'units("mm")\npart = box(10,20,30)',mode:'query',query:'section',part:'part',z:5}).queryReport;
 assert.equal(cross.loops,1);assert.ok(Math.abs(cross.area-200)<1e-3);assert.ok(Math.abs(cross.perimeter-60)<1e-3);
 const gap=build(engine,{code:'units("mm")\na = box(10,10,10)\nb = box(10,10,10) | move(15,0,0)',mode:'query',query:'clearance',part:'a',other:'b'}).queryReport;
 assert.equal(gap.state,'CLEAR');assert.ok(Math.abs(gap.minDistance-5)<1e-3);
 const materialBase='units("mm")\na = box(10,20,30)\nb = box(10,20,30) | move(15,0,0)';
 const materialCode=materialBase+'\n'+materialStatement('a',{color:'#ff0000',metallic:.7,roughness:.2},['a','b']);
 const beforeMat=build(engine,{code:materialBase,mode:'export',format:'glb'}),afterMat=build(engine,{code:materialCode,mode:'export',format:'glb'});
 assert.ok(unchangedGeometry(beforeMat.report,afterMat.report));
 const matGlb=Buffer.from(afterMat.bytes),jsonLength=matGlb.readUInt32LE(12);assert.equal(matGlb.toString('ascii',16,20),'JSON');
 const gltf=JSON.parse(matGlb.toString('utf8',20,20+jsonLength));
 const pbr=gltf.materials.find(m=>m.name==='ruoshui_a')?.pbrMetallicRoughness;
 assert.ok(pbr);assert.ok(Math.abs(pbr.metallicFactor-.7)<1e-5);assert.ok(Math.abs(pbr.roughnessFactor-.2)<1e-5);assert.deepEqual(pbr.baseColorFactor,[1,0,0,1]);
 for(const [kind,values] of [['move',[3,-2,5]],['scale',[2,.5,1.5]]]){
  const plan=transformPlan('a',kind,values,beforeMat.report);
  const result=build(engine,{code:materialBase+'\n'+plan.statement,mode:'export',format:'glb'});
  assert.ok(checkTransform(beforeMat.report,result.report,plan),kind);
 }
 const imported=build(engine,{code:'units("mm")\npart = load("reference.glb")',asset:{name:'reference.glb',bytes:glb.bytes},mode:'preview'});assert.equal(imported.report[0].watertight,true);
 for(const format of ['stl','step','obj','3mf','svg'])assert.ok(build(engine,{code,format,mode:'export'}).bytes.length>0,format);
 assert.throws(()=>build(engine,{code:'invalid = unknown_operation()',mode:'preview'}));
 assert.throws(()=>validate('x'.repeat(16385),'quad','glb'));
 assert.throws(()=>validate(code,'invalid','glb'));
 await mkdir(target,{recursive:true});
 for(const [src,dst] of [['lib/edge.mjs','edge.mjs'],['wasm/sculta.wasm','sculta.wasm'],['LICENSE','LICENSE']])await copyFile(join(tmp,'package',src),join(target,dst));
 const threeVersion='0.180.0';
 const threePack=JSON.parse(run('npm',['pack','three@'+threeVersion,'--ignore-scripts','--json']))[0];
 assert.equal(threePack.version,threeVersion);assert.equal(threePack.name,'three');assert.equal(threePack.filename,'three-'+threeVersion+'.tgz');
 const threeDir=join(tmp,'node_modules/three');await mkdir(threeDir,{recursive:true});
 run('tar',['-xzf',threePack.filename,'-C',threeDir,'--strip-components=1']);
 await copyFile(join(threeDir,'LICENSE'),join(target,'THREE-LICENSE'));
 await bundle({entryPoints:['cloudflare-rh/src/sculta-viewer.js'],outfile:join(target,'viewer.mjs'),bundle:true,format:'esm',platform:'browser',target:'es2022',nodePaths:[join(tmp,'node_modules')],legalComments:'inline',minify:true});
 await bundle({entryPoints:['cloudflare-rh/src/sculta-ai.js'],outfile:join(target,'ai.mjs'),bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'});
 const source='https://github.com/wrong-nebula/sculta/archive/'+gitHead+'.tar.gz';
 await writeFile(join(target,'version.json'),JSON.stringify({version,gitHead,shasum,integrity,sourceEvidence:'https://github.com/wrong-nebula/sculta/actions/runs/49248541434/job/151512495236',license:pkg.license,source,threeVersion,threeIntegrity:threePack.integrity})+'\n');
 console.log('Sculta '+version+': real WASM preview, strict validation and 6 model exports passed; source '+gitHead);
}finally{await rm(tmp,{recursive:true,force:true})}
