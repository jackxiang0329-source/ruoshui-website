// 原生 TeX Live 验收：仅编译仓库自带的公开样例，不接收用户上传的 TeX。
// 本测试不能替代浏览器 WASM、SyncTeX UI 或生产环境验收。
import {mkdtemp, mkdir, copyFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const source=fileURLToPath(new URL('../cloudflare-rh/public/latex/examples/',import.meta.url));
const root=await mkdtemp(join(tmpdir(),'rhmath-tex-'));
const files=['minimal.tex','main.tex','sections/proof.tex','references.bib'];
const results=[];
function run(command,args,cwd){
  const r=spawnSync(command,args,{cwd,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  if(r.error||r.status!==0)throw Error(command+': '+(r.error?.message||'退出码 '+r.status)+'\n'+(r.stdout||'').slice(-2500)+'\n'+(r.stderr||'').slice(-1500));
  return r.stdout;
}
async function verify(engine,main){
  const cwd=join(root,engine+'-'+main);await mkdir(join(cwd,'sections'),{recursive:true});
  for(const file of files)await copyFile(join(source,file),join(cwd,file));
  const args=['-no-shell-escape','-halt-on-error','-file-line-error','-interaction=nonstopmode','-synctex=1',main+'.tex'];
  const version=run(engine,['--version'],cwd).split('\n')[0];
  run(engine,args,cwd);
  if(main==='main'){run('biber',[main],cwd);run(engine,args,cwd);run(engine,args,cwd);}
  const pdf=await readFile(join(cwd,main+'.pdf'));
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.ok(pdf.length>1000,'PDF 内容异常');
  const sync=await readFile(join(cwd,main+'.synctex.gz'));
  assert.ok(sync.length>20&&sync[0]===31&&sync[1]===139,'SyncTeX 压缩文件无效');
  const log=await readFile(join(cwd,main+'.log'),'utf8');
  assert.doesNotMatch(log,/Missing character:|There were undefined references|Citation[^\n]*undefined|Reference[^\n]*undefined|Please \(re\)run Biber|Label\(s\) may have changed/i);
  const plain=run('pdftotext',['-enc','UTF-8',main+'.pdf','-'],cwd).replace(/\s+/g,'');
  if(main==='main'){
    for(const token of ['数学证明与交叉引用','TikZ','TheTeXbook'])assert.ok(plain.includes(token),'PDF 文本缺失：'+token);
    const aux=await readFile(join(cwd,'main.aux'),'utf8');
    assert.match(aux,/\\newlabel\{thm:sum\}/);assert.match(aux,/\\newlabel\{fig:curve\}/);
    assert.match(await readFile(join(cwd,'main.bbl'),'utf8'),/\\entry\{knuth1984\}/);
  }else assert.ok(plain.includes('Engineacceptance'),'PDF 文本缺失');
  return {engine,main,version,pdfBytes:pdf.length,syncTeXBytes:sync.length,pass:true};
}
try{
  for(const [engine,main] of [['pdflatex','minimal'],['xelatex','minimal'],['lualatex','minimal'],['xelatex','main'],['lualatex','main']]){
    try{const result=await verify(engine,main);results.push(result);console.log(engine+'/'+main+': 通过');}
    catch(e){results.push({engine,main,pass:false,error:String(e.message).slice(0,5000)});console.error(engine+'/'+main+': 失败');}
  }
  console.log(JSON.stringify({scope:'原生 TeX Live；不代表 WASM 或线上编译',pass:results.every(x=>x.pass),results},null,2));
  if(results.some(x=>!x.pass))process.exitCode=1;
}finally{await rm(root,{recursive:true,force:true});}
