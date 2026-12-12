import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGameHistory} from '../cloudflare-rh/public/gameanything-ai-core.mjs';
import {sampleVoxel} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {sampleQuiz} from '../cloudflare-rh/public/gameanything-quiz.mjs';
// Deterministic AI entry integration test, using real validation/history and mock DOM/renderers.
const source=readFileSync(new URL('../cloudflare-rh/src/gameanything-ai-app.js',import.meta.url),'utf8').replace(/^import .*;\s*$/gm,'');
const events={},nodes=new Map(),downloads=[],mounts=[],disposals=[],modelCalls=[];
let failPreview=false,project=null,lastMode=null;
class E{
 constructor(tag){this.tag=tag;this.value='';this.checked=false;this.disabled=false;this.files=[];this.children=[];this.textContent='';this.events={}}
 append(e){this.children.push(e)}replaceChildren(){this.children=[]}addEventListener(k,f){this.events[k]=f}setAttribute(){}click(){downloads.push(this.download)}
}
const node=id=>{if(!nodes.has(id))nodes.set(id,new E(id));return nodes.get(id)};
const history=createGameHistory();
const env={document:{getElementById:node,createElement:t=>new E(t)},createGameHistory:()=>history,mountGameProjects:o=>{project=o;return {update(){}}},
 mountVoxel:(root,game,mode)=>{if(failPreview)throw Error('render failure');const id=mounts.length;mounts.push({kind:'voxel',mode,game});return ()=>disposals.push(id)},
 mountPhysics:(root,game)=>{const id=mounts.length;mounts.push({kind:'voxel',mode:'physics',game});return ()=>disposals.push(id)},standalonePhysics:()=>{lastMode='physics';return '<html>'},
 previewMaze:(root,game,mode)=>mounts.push({kind:'grid',mode,game}),mountQuiz:()=>mounts.push({kind:'quiz'}),mountStory:()=>mounts.push({kind:'story'}),
 standaloneVoxel:(g,m)=>{lastMode=m;return '<html>'},standaloneQuiz:()=>'<html>',standaloneStory:()=>'<html>',exportMaze:()=>({html:'<html>',name:'maze.html'}),
 URL:{createObjectURL:()=>'blob:fixture',revokeObjectURL(){}},Blob:class{},setTimeout:f=>f(),addEventListener:(k,f)=>events[k]=f,requestAiProject:()=>{modelCalls.push(1);throw Error('unexpected model request')}};
new Function(...Object.keys(env),source)(...Object.values(env));
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++};
function apply(kind,game){node('gaAiKind').value=kind;node('gaAiDraft').value=JSON.stringify(game);node('gaAiLocal').onclick()}
node('gaAiVoxelView').value='isometric';apply('voxel',sampleVoxel);
eq(mounts.at(-1).mode,'isometric');ok(!node('gaAiVoxelView').disabled);ok(node('gaAiMazeView').disabled);eq(history.current().game,sampleVoxel);
node('gaAiVoxelView').value='webgl';node('gaAiVoxelView').onchange();
eq(disposals.length,1);eq(mounts.at(-1).mode,'webgl');eq(history.current().game,sampleVoxel);
node('gaAiHtml').onclick();eq(lastMode,'webgl');eq(downloads.at(-1),'ruoshui-voxel.html');
apply('quiz',sampleQuiz);eq(disposals.length,2);ok(node('gaAiVoxelView').disabled);eq(mounts.at(-1).kind,'quiz');
node('gaAiUndo').onclick();eq(mounts.at(-1).kind,'voxel');eq(mounts.at(-1).mode,'webgl');eq(history.current().game,sampleVoxel);ok(!node('gaAiVoxelView').disabled);
events.pagehide();eq(disposals.length,3);events.pageshow({persisted:true});eq(mounts.at(-1).mode,'webgl');
failPreview=true;node('gaAiVoxelView').onchange();eq(history.current().game,sampleVoxel);ok(node('gaAiPreview').children[0].textContent.includes('预览失败'));ok(!node('gaAiJson').disabled);ok(!node('gaAiHtml').disabled);
node('gaAiJson').onclick();eq(downloads.at(-1),'ruoshui-voxel.json');
failPreview=false;const restored={...sampleVoxel,title:'恢复工程'};project.restore('voxel',restored);eq(history.current().game,restored);eq(mounts.at(-1).mode,'webgl');
const snapshot=history.current();apply('voxel',{title:'错误数据'});eq(history.current(),snapshot);ok(node('gaAiStatus').textContent.includes('本地验证失败'));eq(modelCalls.length,0);
node('gaAiVoxelView').value='physics';node('gaAiVoxelView').onchange();eq(mounts.at(-1).mode,'physics');eq(history.current(),snapshot);
node('gaAiHtml').onclick();eq(lastMode,'physics');eq(downloads.at(-1),'ruoshui-physics.html');eq(modelCalls.length,0);
const disposedBefore=disposals.length;node('gaAiVoxelView').value='webgl';node('gaAiVoxelView').onchange();eq(disposals.length,disposedBefore+1);eq(mounts.at(-1).mode,'webgl');
console.log('GameAnything AI WebGL 生命周期：'+n+'项模拟交互断言通过');
