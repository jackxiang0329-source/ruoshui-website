import assert from 'node:assert/strict';
import {searchTerm,scanRange,outlineRows,destinationPage,scanPdf,MAX_PAGE_TEXT,pointOnPage,bindPdfNavigation} from './pdf-navigation.mjs';
assert.equal(searchTerm(' Ａ Ｂ 中文 '),'ab中文');
assert.throws(()=>searchTerm(' '));assert.throws(()=>searchTerm('x'.repeat(121)));
assert.deepEqual(scanRange('1','100',200),[1,100]);
for(const [a,b] of [['0','1'],['1','101'],['2','1'],['1e0','2']])assert.throws(()=>scanRange(a,b,200));
const outline=outlineRows([{title:'external',url:'https://example.invalid',dest:[0]},{title:'Chapter',dest:'ch',items:[{title:'Proof',dest:[1]}]},{title:'action',action:'Print',dest:[0]}]);
assert.deepEqual(outline.rows.map(x=>x.title),['Chapter','Proof']);
assert.equal(outline.rows[1].depth,1);
assert.equal(outlineRows(Array.from({length:301},()=>({dest:[0]}))).truncated,true);
const pdf={numPages:3,getDestination:async()=>[{num:2,gen:0}],getPageIndex:async()=>1};
assert.equal(await destinationPage(pdf,'ch'),2);assert.equal(await destinationPage(pdf,[0]),1);
await assert.rejects(destinationPage(pdf,[3]));await assert.rejects(destinationPage(pdf,[{}]));
let cleaned=0;
const texts=['one','中 文 Second Page','x'.repeat(MAX_PAGE_TEXT+1)];
const mock={numPages:3,async getPage(n){return {streamTextContent(){return new ReadableStream({start(c){c.enqueue({items:[{str:texts[n-1]}]});c.close()}})},cleanup(){cleaned++}}}};
const result=await scanPdf(mock,searchTerm('中文 second page'),[1,3],{signal:new AbortController().signal});
assert.deepEqual(result,{pages:[2],skipped:[3]});assert.equal(cleaned,3);
const aborted=new AbortController();aborted.abort();await assert.rejects(scanPdf(mock,'one',[1,3],{signal:aborted.signal}),/abort/i);
console.log('PDF internal outline, bounded local search, cancellation and incomplete pages passed.');

let deep={dest:[0],title:'last'};for(let i=0;i<14;i++)deep={dest:[0],items:[deep]};
assert.equal(outlineRows([deep]).truncated,true);
const exact={async getPage(){return {streamTextContent(){return new ReadableStream({start(c){c.enqueue({items:[{str:'x'.repeat(MAX_PAGE_TEXT)}]});c.close()}})},cleanup(){}}}};
assert.deepEqual(await scanPdf(exact,'x',[1,1],{signal:new AbortController().signal}),{pages:[],skipped:[1]});

// Main workbench SyncTeX bounds and stale outline navigation regressions.
{
assert.ok(pointOnPage({x:0,y:0},595,842));
assert.ok(pointOnPage({x:595,y:842},595,842));
for(const p of [{x:-1,y:0},{x:596,y:0},{x:0,y:843},{x:NaN,y:0},null])assert.equal(pointOnPage(p,595,842),false);
function node(){return {children:[],style:{},textContent:'',disabled:false,replaceChildren(){this.children=[]},append(n){this.children.push(n)},addEventListener(){},click(){return this.onclick?.()}}}
globalThis.document={createElement:node};
const keys=['outlineButton','outlineList','outlineInfo','query','first','last','searchButton','cancelButton','results','searchInfo'];
const controls=Object.fromEntries(keys.map(k=>[k,node()])),jumps=[];
let complete;
const pdf={numPages:4,getOutline:async()=>[{title:'Slow',dest:'slow'},{title:'Fast',dest:[2]}],getDestination:()=>new Promise(r=>complete=r)};
const nav=bindPdfNavigation({...controls,go:n=>jumps.push(n)});
nav.attach(pdf);await controls.outlineButton.click();
const [slow,fast]=controls.outlineList.children.map(li=>li.children[0]);
const first=slow.click();await fast.click();complete([0]);await first;
assert.deepEqual(jumps,[3]);
const second=slow.click();nav.invalidateJump();complete([0]);await second;assert.deepEqual(jumps,[3]);
const third=slow.click();nav.reset();complete([0]);await third;assert.deepEqual(jumps,[3]);
assert.equal(controls.outlineList.children.length,0);assert.equal(controls.searchButton.disabled,true);
console.log('PDF page bounds and stale outline navigation regression passed.');
}

assert.equal(searchTerm('中\u200b文 soft\u00adhyphen'),'中文softhyphen');
assert.throws(()=>searchTerm('\u00ad\u200b'));
const artifactPdf={async getPage(){return {streamTextContent(){return new ReadableStream({start(c){c.enqueue({items:[{str:'中\u200b文'},{str:'soft\u00adhyphen'}]});c.close()}})},cleanup(){}}}};
assert.deepEqual(await scanPdf(artifactPdf,searchTerm('中文 softhyphen'),[1,1],{signal:new AbortController().signal}),{pages:[1],skipped:[]});
for(const [w,h] of [[0,1],[1,0],[Infinity,1],[1,NaN],[-1,1]])assert.equal(pointOnPage({x:0,y:0},w,h),false);
