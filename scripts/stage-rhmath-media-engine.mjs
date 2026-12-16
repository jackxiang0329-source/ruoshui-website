// 仅用于独立本地验收/经审核的资源主机；不自动纳入 Pages 构建。
import {cp,mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const [deps,output]=process.argv.slice(2);if(!deps||!output)throw Error('用法: node scripts/stage-rhmath-media-engine.mjs <独立 npm 目录> <新资源目录>');
const target=resolve(output);await mkdir(target,{recursive:false});
for(const [pkg,version,folder] of [['ffmpeg','0.12.15','wrapper'],['core','0.12.10','core']]){
 const root=resolve(deps,'node_modules','@ffmpeg',pkg),meta=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
 if(meta.version!==version)throw Error('版本不匹配 '+pkg);
 await cp(join(root,'dist','esm'),join(target,folder),{recursive:true});
}
for(const f of ['wrapper/index.js','wrapper/worker.js','core/ffmpeg-core.js','core/ffmpeg-core.wasm'])if(!(await stat(join(target,f))).size)throw Error('资源为空 '+f);
const size=(await stat(join(target,'core/ffmpeg-core.wasm'))).size;
await writeFile(join(target,'manifest.json'),JSON.stringify({enabled:true,wrapper:'0.12.15',core:'0.12.10',wasmBytes:size}));
console.log('独立测试资源已准备；WASM '+size+' 字节。不得直接发布未经许可审核的资源。');
