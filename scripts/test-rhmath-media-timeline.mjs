import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {previewMediaFile,previewTimeline,activePreviewCues,MAX_PREVIEW_MEDIA_BYTES} from '../cloudflare-rh/public/toolbox/media-timeline-core.js';
const text='1\n00:00:01,000 --> 00:00:03,000\n第一条 <b>纯文本</b>\n\n2\n00:00:02,000 --> 00:00:04,000\n第二条\n';
const p=previewTimeline(text,500);
assert.deepEqual(activePreviewCues(p.cues,1.499),[]);
assert.deepEqual(activePreviewCues(p.cues,1.5),[0]);
assert.deepEqual(activePreviewCues(p.cues,2.5),[0,1]);
assert.deepEqual(activePreviewCues(p.cues,3.5),[1]);
assert.deepEqual(activePreviewCues(p.cues,4.5),[]);
assert.deepEqual(activePreviewCues(p.cues,NaN),[]);
assert.equal(previewTimeline(text,-1500).clipped,1);
assert.throws(()=>previewTimeline('WEBVTT\n\n00:01.000 --> 00:03.000\na<00:02.000>b',500),/逐字/);
assert.equal(previewMediaFile({name:'movie.MP4',size:MAX_PREVIEW_MEDIA_BYTES}),true);
for(const f of [null,{name:'x.html',size:1},{name:'x.mp4',size:0},{name:'x.mp4',size:MAX_PREVIEW_MEDIA_BYTES+1}])assert.equal(previewMediaFile(f),false);
class Element{
 constructor(){this.handlers={};this.value='';this.files=[];this.children=[];this.attrs={};this.textContent='';this.currentTime=0;this.duration=10;this.currentSrc=''}
 addEventListener(name,fn){(this.handlers[name]??=[]).push(fn)}
 fire(name){for(const f of this.handlers[name]||[])f()}
 checkValidity(){return true}
 append(...nodes){for(const n of nodes)this.children.push(...(n.fragment?n.children:[n]))}
 replaceChildren(){this.children=[]}
 setAttribute(n,v){this.attrs[n]=v}
 removeAttribute(n){delete this.attrs[n];if(n==='src')this.src=''}
 pause(){}
 load(){this.currentSrc=this.src||'';this.currentTime=0}
}
const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
const revoked=[];let next=0;
globalThis.document={getElementById:get,createElement:()=>new Element(),createDocumentFragment:()=>Object.assign(new Element(),{fragment:true})};
globalThis.addEventListener=()=>{};
URL.createObjectURL=()=> 'blob:rhmath-test/'+(++next);URL.revokeObjectURL=u=>revoked.push(u);
get('source').value=text;get('offset').value='0.5';
await import('../cloudflare-rh/public/toolbox/media-timeline.js');
get('applyTimeline').fire('click');assert.equal(get('previewCues').children.length,2);
get('previewCues').children[0].fire('click');assert.match(get('previewStatus').textContent,/先选择/);
get('previewMedia').value='a.mp4';get('previewMedia').files=[{name:'a.mp4',size:100}];get('previewMedia').fire('change');assert.equal(get('previewMedia').value,'a.mp4');
const player=get('previewPlayer');player.fire('loadedmetadata');
player.currentTime=2.5;player.fire('timeupdate');assert.match(get('previewCaption').textContent,/<b>纯文本<\/b>/);assert.match(get('previewCaption').textContent,/第二条/);
assert.equal(get('previewCues').children[1].attrs['aria-current'],'true');
get('previewCues').children[0].fire('click');assert.equal(player.currentTime,1.5);assert.equal(get('previewCues').children[1].attrs['aria-current'],undefined);
get('offset').value='1';get('offset').fire('input');assert.equal(get('previewCaption').textContent,'');assert.equal(get('previewCues').children.length,0);
get('applyTimeline').fire('click');assert.equal(get('previewCues').children.length,2);
get('previewMedia').files=[{name:'b.webm',size:200}];get('previewMedia').fire('change');assert.deepEqual(revoked,['blob:rhmath-test/1']);
player.fire('loadedmetadata');player.duration=1;get('previewCues').children[0].fire('click');assert.match(get('previewStatus').textContent,/超出/);
get('clear').fire('click');assert.equal(get('previewCaption').textContent,'');assert.equal(get('previewCues').children.length,0);assert.deepEqual(revoked,['blob:rhmath-test/1','blob:rhmath-test/2']);assert.equal(get('previewMedia').value,'');
const html=readFileSync(new URL('../cloudflare-rh/public/toolbox/media-subtitles.html',import.meta.url),'utf8'),js=readFileSync(new URL('../cloudflare-rh/public/toolbox/media-timeline.js',import.meta.url),'utf8');
for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(html.includes('id="'+m[1]+'"'),m[1]);
assert.ok(!/\b(?:fetch|XMLHttpRequest|innerHTML|localStorage|sessionStorage|indexedDB)\b/.test(js));
console.log('字幕预览核心及真实控制器：毫秒边界、重叠、跳转、偏移失效、Blob 释放、纯文本保护通过（模拟 DOM/播放器）');
