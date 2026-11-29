// 原生 TeX Live 验收：仅编译仓库自带的公开样例，不接收用户上传的 TeX。
// 本测试不能替代浏览器 WASM、SyncTeX UI 或生产环境验收。
import {mkdtemp, mkdir, copyFile, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const source=fileURLToPath(new URL('../cloudflare-rh/public/latex/examples/',import.meta.url));
const root=await mkdtemp(join(tmpdir(),'rhmath-tex-'));
const files=['minimal.tex','main.tex','sections/proof.tex','references.bib'];
const results=[];
function run(command,args,cwd){
  const r=spawnSync(command,args,{cwd,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  if(r.error||r.status!==0)throw Error(command+': '+(r.error?.message||'退出码 '+r.status)+'\n'+(r.stdout||'').slice(-2500)+'\n'+(r.stderr||'').slice(-1500));
  return r.stdout;
}
// 原生双向定位以实际源文件及行号为准，不能用 .synctex.gz 存在代替。
function verifySync(cwd,main,file,line){
  const pdf=main+'.pdf',target=resolve(cwd,file);
  const view=run('synctex',['view','-i',line+':0:'+file,'-o',pdf],cwd);
  const candidates=[...view.matchAll(/^Page:(\d+)\r?\n[xX]:([-+\d.]+)\r?\n[yY]:([-+\d.]+)/gm)];
  assert.ok(candidates.length,'SyncTeX 正向定位无坐标');
  for(const [,page,x,y] of candidates){
    if(Number(page)<1||![x,y].every(n=>Number.isFinite(Number(n))))continue;
    const edit=run('synctex',['edit','-o',page+':'+x+':'+y+':'+pdf],cwd);
    for(const [,input,actual] of edit.matchAll(/^Input:(.+)\r?\nLine:(\d+)/gm)){
      if(resolve(cwd,input.trim())===target&&Math.abs(Number(actual)-line)<=1)
        return {page:Number(page),x:Number(x),y:Number(y),source:file,line:Number(actual)};
    }
  }
  throw Error('SyncTeX 反向定位未返回目标源码行：'+file+':'+line);
}
async function elegantSource(cwd,main){
  const cls=main;
  const classPath=run('kpsewhich',[cls+'.cls'],cwd).trim();
  assert.ok(classPath,'未安装真实 Elegant 类文件：'+cls);
  const classBytes=await readFile(classPath);
  const classHash=createHash('sha256').update(classBytes).digest('hex');
  const section=cls==='elegantbook'?'\\chapter':'\\section';
  const tex=[
    '\\PassOptionsToPackage{fontset=fandol}{ctex}',
    '\\documentclass[lang=cn,math=cm,chinesefont=ctexfont,bibend=biber]{'+cls+'}',
    '\\addbibresource{references.bib}',
    '\\begin{document}',
    section+'{典雅模板中文验收}',
    '原生数学排版与文献引用。\\cite{knuth1984}',
    '\\begin{equation}\\label{eq:acceptance}',
    '\\sum_{k=1}^n k=\\frac{n(n+1)}2.',
    '\\end{equation}',
    '参见公式~\\ref{eq:acceptance}。',
    '\\printbibliography',
    '\\end{document}',
    ''
  ].join('\n');
  await writeFile(join(cwd,main+'.tex'),tex,'utf8');
  return {className:cls,classSha256:classHash};
}
async function verify(engine,main){
  const cwd=join(root,engine+'-'+main);await mkdir(join(cwd,'sections'),{recursive:true});
  for(const file of files)await copyFile(join(source,file),join(cwd,file));
  const elegant=main==='elegantbook'||main==='elegantpaper';
  const template=elegant?await elegantSource(cwd,main):null;
  const args=['-no-shell-escape','-halt-on-error','-file-line-error','-interaction=nonstopmode','-synctex=1',main+'.tex'];
  const version=run(engine,['--version'],cwd).split('\n')[0];
  run(engine,args,cwd);
  if(main==='main'||elegant){run('biber',[main],cwd);run(engine,args,cwd);run(engine,args,cwd);}
  const pdf=await readFile(join(cwd,main+'.pdf'));
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.ok(pdf.length>1000,'PDF 内容异常');
  const sync=await readFile(join(cwd,main+'.synctex.gz'));
  assert.ok(sync.length>20&&sync[0]===31&&sync[1]===139,'SyncTeX 压缩文件无效');
  const log=await readFile(join(cwd,main+'.log'),'utf8');
  assert.doesNotMatch(log,/Missing character:|There were undefined references|Citation[^\n]*undefined|Reference[^\n]*undefined|Please \(re\)run Biber|Label\(s\) may have changed/i);
  const plain=run('pdftotext',['-enc','UTF-8',main+'.pdf','-'],cwd).replace(/\s+/g,'');
  let syncLocation=null;
  if(main==='main'){
    syncLocation=verifySync(cwd,main,'sections/proof.tex',3);
    for(const token of ['数学证明与交叉引用','TikZ','TheTeXbook'])assert.ok(plain.includes(token),'PDF 文本缺失：'+token);
    const aux=await readFile(join(cwd,'main.aux'),'utf8');
    assert.match(aux,/\\newlabel\{thm:sum\}/);assert.match(aux,/\\newlabel\{fig:curve\}/);
    assert.match(await readFile(join(cwd,'main.bbl'),'utf8'),/\\entry\{knuth1984\}/);
  }else if(elegant){
    for(const token of ['典雅模板中文验收','TheTeXbook'])assert.ok(plain.includes(token),'PDF 文本缺失：'+token);
    assert.match(await readFile(join(cwd,main+'.aux'),'utf8'),/\\newlabel\{eq:acceptance\}/);
    assert.match(await readFile(join(cwd,main+'.bbl'),'utf8'),/\\entry\{knuth1984\}/);
  }else assert.ok(plain.includes('Engineacceptance'),'PDF 文本缺失');
  return {engine,main,version,pdfBytes:pdf.length,syncTeXBytes:sync.length,syncLocation,...(template||{}),pass:true};
}
try{
  const cases=[['pdflatex','minimal'],['xelatex','minimal'],['lualatex','minimal'],['xelatex','main'],['lualatex','main']];
  if(process.env.RHMATH_ELEGANT_ACCEPTANCE==='1')cases.push(['xelatex','elegantbook'],['xelatex','elegantpaper']);
  for(const [engine,main] of cases){
    try{const result=await verify(engine,main);results.push(result);console.log(engine+'/'+main+': 通过');}
    catch(e){results.push({engine,main,pass:false,error:String(e.message).slice(0,5000)});console.error(engine+'/'+main+': 失败');}
  }
  console.log(JSON.stringify({scope:'原生 TeX Live；不代表 WASM 或线上编译',pass:results.every(x=>x.pass),results},null,2));
  if(results.some(x=>!x.pass))process.exitCode=1;
}finally{await rm(root,{recursive:true,force:true});}
