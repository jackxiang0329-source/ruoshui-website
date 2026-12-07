import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MODULES,newProject,validateProject,parseProject,importAsNew,changeProject,fileReference,taskRoute,MAX_FILE_BYTES} from '../cloudflare-rh/public/research-project-core.mjs';
const id=n=>n.toString(16).padStart(32,'0'),hash=n=>n.toString(16).padStart(64,'0');
const p=newProject(id(1),'综合科研');assert.equal(p.revision,0);
const f={sha256:hash(1),name:'实验.csv',bytes:8};
const q=changeProject(p,0,{type:'add-file',file:f});assert.equal(q.revision,1);assert.equal(p.files.length,0);
assert.deepEqual(changeProject(q,1,{type:'add-file',file:{...f,name:'同内容.csv'}}),q);
assert.throws(()=>changeProject(q,1,{type:'add-file',file:{...f,bytes:9}}),/冲突/);
assert.throws(()=>changeProject(q,0,{type:'rename',title:'旧版本'}),/版本/);
const task={id:id(2),module:'research',title:'真实计算计划',inputs:[f.sha256],dependsOn:[]};
const r=changeProject(q,1,{type:'add-task',task});
const s=changeProject(r,2,{type:'add-task',task:{id:id(3),module:'latex',title:'排版计划',inputs:[],dependsOn:[task.id]}});
assert.equal(s.revision,3);assert.equal(taskRoute(task),'/research-compute.html#rhResearchConsole');
for(const command of [
 {type:'remove-file',sha256:f.sha256},{type:'remove-task',id:task.id},
 {type:'add-task',task:{...task,id:id(4),dependsOn:[id(5)]}},
 {type:'add-task',task:{...task,id:id(4),inputs:[hash(9)]}},
 {type:'add-task',task:{...task,id:id(4),module:'https://evil.invalid'}},
 {type:'add-task',task:{...task,id:id(4),status:'completed'}},
 {type:'add-task',task:{...task,id:id(4),inputs:[f.sha256,f.sha256]}},
 {type:'add-file',file:{sha256:hash(2),name:'../private',bytes:1}},
 {type:'add-file',file:{sha256:hash(2),name:'large',bytes:MAX_FILE_BYTES+1}},
 {type:'add-file',file:{...f,content:'secret'}},
 {type:'rename',title:'\n'},
 {type:'arbitrary-execute'}
])assert.throws(()=>changeProject(s,3,command));
assert.throws(()=>validateProject({...s,apiKey:'secret'}));
assert.throws(()=>validateProject({...s,files:[f,f]}));
assert.throws(()=>validateProject({...s,tasks:[...s.tasks].reverse()}));
assert.throws(()=>parseProject(' '.repeat(300000)));
assert.deepEqual(parseProject(JSON.stringify(s)),s);
const copy=importAsNew(JSON.stringify(s),id(10));assert.equal(copy.id,id(10));assert.equal(copy.revision,0);assert.deepEqual(copy.tasks,s.tasks);
const removed=changeProject(changeProject(changeProject(s,3,{type:'remove-task',id:id(3)}),4,{type:'remove-task',id:id(2)}),5,{type:'remove-file',sha256:f.sha256});assert.equal(removed.files.length,0);
const ref=await fileReference(new File(['abc'],'data.txt'));assert.equal(ref.sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');assert.equal(ref.bytes,3);
const read=p=>readFileSync(new URL('../cloudflare-rh/public/'+p,import.meta.url),'utf8');
for(const m of Object.values(MODULES)){const [route,anchor]=m.href.split('#');assert.ok(route.startsWith('/')&&!route.startsWith('//'));if(route.endsWith('.html')){const source=read(route.slice(1));if(anchor)assert.ok(source.includes('id="'+anchor+'"'),m.href)}}
assert.ok(read('research-projects.html').includes('src="/research-project-ui.mjs"'));
console.log('共享项目清单、摘要去重、依赖约束、版本冲突、保密字段及实际文件 SHA-256 回归通过；真实 IndexedDB 事务由浏览器专项验证。');
