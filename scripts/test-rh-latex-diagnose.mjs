import assert from 'node:assert/strict';
import {compileAdvice,needsArphic,validPage,retryableResourceFailure,runCompileAttempts} from '../cloudflare-rh/src/latex-diagnose.js';
assert.equal(compileAdvice("","").length,0);
assert.equal(compileAdvice("","! LaTeX Error: File 'elegantbook.cls' not found.")[0].code,"missing");
assert.ok(compileAdvice("","! Undefined control sequence.").some(x=>x.code==="undefined"));
assert.ok(compileAdvice("","Missing $ inserted.").some(x=>x.code==="math"));
assert.ok(compileAdvice("","Please (re)run Biber").some(x=>x.code==="bib"));
assert.ok(compileAdvice("Failed to fetch","").some(x=>x.code==="resource"));
assert.ok(compileAdvice("","TeX capacity exceeded").some(x=>x.code==="capacity"));
assert.ok(needsArphic(["\\documentclass{article}","\\begin {CJK*} {UTF8} {gbsn}"]));
assert.equal(needsArphic(["\\begin{document}"]),false);
for(const [v,expected] of [["1",1],["12",12],["0",null],["13",null],["1.2",null],["1e1",null],["",null]])assert.equal(validPage(v,12),expected);
console.log("Compile advice, CJK dependency and PDF page validation passed.");

assert.ok(compileAdvice('', '(fontspec) The font "texgyretermes-regular" cannot be found;').some(x=>x.code==='elegant-font'));
assert.ok(compileAdvice('', '(fontspec) The font "TeXGyreTermesX-Regular" cannot be found;').some(x=>x.code==='elegant-font'));
assert.ok(compileAdvice('', '(fontspec) The font "texgyreheros-bolditalic" cannot be found;').some(x=>x.code==='elegant-font'));
assert.ok(!compileAdvice('', 'Font FandolSong-Regular cannot be found').some(x=>x.code==='elegant-font'));

assert.ok(compileAdvice('This document requires Biber, which is not bundled.','').some(x=>x.code==='biber'));
assert.ok(compileAdvice('BibTeX failed: check the bibliography file','').some(x=>x.code==='bib'));

assert.equal(needsArphic(['% \\begin{CJK*}{UTF8}{gbsn}']),false);
assert.equal(needsArphic(['\\begin{verbatim}\n\\begin{CJK*}{UTF8}{gbsn}\n\\end{verbatim}']),false);
assert.equal(needsArphic(['\\\\begin{CJK*}{UTF8}{gbsn}']),false);

assert.ok(compileAdvice('', 'Undefined control sequence\n'+'x\n'.repeat(250000)).some(x=>x.code==='undefined'));

const multiMissing=compileAdvice('',"I couldn't open database file refs.bib\nI can't find file \x60chapters/a.tex'.\nFile \x60image.png' not found.");
assert.ok(multiMissing[0].text.includes('refs.bib'));
assert.ok(multiMissing[0].text.includes('chapters/a.tex'));
assert.ok(multiMissing[0].text.includes('image.png'));
assert.ok(compileAdvice('','The font "TeXGyreTermesX-Regular"\n(fontspec) cannot be found.').some(x=>x.code==='missing-font'&&x.text.includes('TeXGyreTermesX-Regular')));
assert.ok(compileAdvice('','The font "TeXGyreTermesX-Regular"\n(fontspec) cannot be found.').some(x=>x.code==='elegant-font'));
assert.ok(!compileAdvice('','No file main.aux.\nNo file main.toc.').some(x=>x.code==='missing'));

const failure=(error,log='')=>({success:false,error,log});
for(const error of ['Failed to fetch','worker init failed','HTTP 503','中文字体下载失败，请检查网络后重试。','network request timed out'])assert.equal(retryableResourceFailure(failure(error)),true,error);
for(const error of ['compile timeout','File not found','TeX capacity exceeded','HTTP 404','allocation failed','Undefined control sequence'])assert.equal(retryableResourceFailure(failure(error)),false,error);
assert.equal(retryableResourceFailure(failure('Failed to fetch','! LaTeX Error: File \x60a.sty\' not found.')),false);
assert.equal(retryableResourceFailure(failure('Failed to fetch','The font "FandolSong-Regular" cannot be found.')),false);
assert.equal(retryableResourceFailure(failure('Failed to fetch','out of memory')),false);
assert.equal(retryableResourceFailure(failure('','Network error')),true);
assert.equal(retryableResourceFailure({success:true,error:'Failed to fetch'}),false);
const okResult={success:true,log:'Output written on main.pdf'},controller=new AbortController(),signal=controller.signal;
let attempts=0,retries=0;
const recovered=await runCompileAttempts(async()=>++attempts===1?failure('Failed to fetch','first log'):okResult,{signal,isCurrent:()=>true,onRetry:()=>retries++});
assert.equal(attempts,2);assert.equal(retries,1);assert.equal(recovered.result,okResult);assert.equal(recovered.firstFailure.log,'first log');
attempts=0;
const obsolete=await runCompileAttempts(async()=>{attempts++;return failure('Failed to fetch')},{signal,isCurrent:()=>false});
assert.equal(attempts,1);assert.equal(obsolete.firstFailure,null);
attempts=0;
const hard=await runCompileAttempts(async()=>{attempts++;return failure('Undefined control sequence')},{signal,isCurrent:()=>true});
assert.equal(attempts,1);assert.equal(hard.firstFailure,null);
attempts=0;
const twice=await runCompileAttempts(async()=>{attempts++;throw Error('Failed to fetch')},{signal,isCurrent:()=>true});
assert.equal(attempts,2);assert.equal(twice.result.success,false);
const cancelled=new AbortController();
await assert.rejects(()=>runCompileAttempts(async()=>{cancelled.abort();return failure('Failed to fetch')},{signal:cancelled.signal,isCurrent:()=>true}),/abort/i);
let current=true;attempts=0;
const superseded=await runCompileAttempts(async()=>{attempts++;return failure('Failed to fetch')},{signal,isCurrent:()=>current,onRetry:()=>{current=false}});
assert.equal(attempts,1);assert.equal(superseded.firstFailure,null);

const nativeFault='[TeX ERR] internal error; cannot read font names';
assert.equal(compileAdvice('exit code 3','',nativeFault)[0].code,'native-font-runtime');
assert.ok(!compileAdvice('exit code 3','').some(x=>x.code==='native-font-runtime'));
assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:'',engineTrace:nativeFault}),false);
assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:'',engineTrace:'[TeX ERR] other failure'}),true);


assert.equal(validPage(' 12 ',12),12);
for(const total of [NaN,Infinity,0,-1,2.5,'12'])assert.equal(validPage('1',total),null);

import {nativeFontRuntimeFailure,compileFailureKind} from '../cloudflare-rh/src/latex-diagnose.js';
for(const message of ['internal error; cannot read font names','XeTeX (FontMgr) internal error, cannot read font names (ucnv_open failed)','XeTeX (FontMgr) fontconfig initialization failed!','XeTeX (FontMgr) FreeType initialization failed!']){
 assert.equal(nativeFontRuntimeFailure(message),true);
 assert.equal(compileAdvice('TeX compilation failed', '',message)[0].code,'native-font-runtime');
 assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:'',engineTrace:message}),false);
}
assert.equal(nativeFontRuntimeFailure('Font FandolSong-Regular cannot be found'),false);
console.log('Native font runtime error variants distinguished from missing-font and transport failures.');

assert.equal(compileFailureKind('exit code 3','Undefined control sequence',nativeFault),'native-font-runtime');
assert.equal(compileFailureKind('exit code 3','Undefined control sequence'),'tex-failure');
assert.equal(compileFailureKind('exit code 3','Font FandolSong-Regular cannot be found'),'tex-failure');

import {nativeFontRuntimeFailure as sharedNativeFontRuntimeFailure} from '../cloudflare-rh/latex-workbench/quick/busytex-contract.mjs';
assert.equal(nativeFontRuntimeFailure,sharedNativeFontRuntimeFailure);

for(const fault of ['not enough memo\nry for buffer allocation','not enough mem\nory for buffer allocation','allocation failed','cannot allocate memory']){
 assert.equal(compileFailureKind('exit code 1','Undefined control sequence',fault),'runtime-capacity');
 assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:'',engineTrace:fault}),false);
 assert.ok(compileAdvice('exit code 1','',fault).some(x=>x.code==='capacity'));
}
assert.equal(compileFailureKind('exit code 1','Undefined control sequence','normal progress'),'tex-failure');

const capacityLimit='Cannot enlarge memory, requested 603996160 bytes, but the limit is 603979776 bytes!';
assert.equal(compileFailureKind('', '',capacityLimit),'runtime-capacity');
assert.equal(retryableResourceFailure({success:false,error:'HTTP 503',log:'',engineTrace:capacityLimit}),false);
assert.equal(compileFailureKind('not enough memo','ry for buffer allocation'),'tex-failure');
assert.equal(compileFailureKind('internal error;','cannot read font names'),'tex-failure');
assert.equal(compileFailureKind('not enough memo\nry for buffer allocation',''),'runtime-capacity');

const reportedLimit='Cannot enlarge memory, requested 604975104 bytes, but the limit is 603979776 bytes!';
const capacityAdvice=compileAdvice('','',reportedLimit).find(x=>x.code==='capacity').text;
assert.ok(capacityAdvice.includes('604975104 字节')&&capacityAdvice.includes('603979776 字节'));
assert.ok(!compileAdvice('Cannot enlarge memory, requested 604975104 bytes,','but the limit is 603979776 bytes!','fatal: memory exhausted').find(x=>x.code==='capacity').text.includes('603979776 字节'));

import {retainRuntimeTrace} from '../cloudflare-rh/src/latex-diagnose.js';
const nominalSuccess={success:true,log:'Output written on main.pdf'};
assert.equal(retainRuntimeTrace(nominalSuccess,'normal progress'),nominalSuccess);
for(const hardTrace of [nativeFault,capacityLimit,'not enough memo\nry for buffer allocation']){
 const retained=retainRuntimeTrace(nominalSuccess,hardTrace);
 assert.equal(retained.success,true);
 assert.equal(retained.engineTrace,hardTrace);
 assert.notEqual(retained,nominalSuccess);
}
assert.equal(retainRuntimeTrace(failure('Failed to fetch'),'normal progress').engineTrace,'normal progress');

// Long retained logs must not hide a hard runtime fault behind a short display excerpt.
const logPadding='kpathsea: lookup progress\n'.repeat(12000);
for(const [hard,kind,code] of [[nativeFault,'native-font-runtime','native-font-runtime'],[capacityLimit,'runtime-capacity','capacity']]){
 const longLog=logPadding+hard+'\n'+logPadding;
 assert.ok(longLog.length>400000&&longLog.length<4*1024*1024);
 assert.equal(compileFailureKind('Failed to fetch',longLog),kind);
 assert.ok(compileAdvice('Failed to fetch',longLog).some(x=>x.code===code));
 assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:longLog}),false);
}
assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:'x\n'.repeat(2200000)}),false);
assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:'[RHMath：中间日志已省略]'}),false);
assert.equal(retryableResourceFailure({success:false,error:'Failed to fetch',log:logPadding}),true);

const luaRecoveryAdvice=compileAdvice('','LuaTeX is required').find(x=>x.code==='lua').text;
assert.match(luaRecoveryAdvice,/若主站统一编译内核可用/);
assert.match(luaRecoveryAdvice,/完整 TeX 工程 ZIP/);
assert.match(luaRecoveryAdvice,/不要擅自改为其他引擎/);
