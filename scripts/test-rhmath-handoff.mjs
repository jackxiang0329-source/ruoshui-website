import './rhmath-handoff.js';
import {readFileSync} from 'node:fs';
function handoffTests(api,catalog,recipes){
 let count=0;const ok=(v,m)=>{if(!v)throw Error(m);count++},bad=(fn,m)=>{let caught=false;try{fn()}catch{caught=true}ok(caught,m)};
 const id="ab".repeat(16),source={},other={},origin=api.localOrigin("8765"),p=recipes[0].project,ready=api.make(id,"ready"),event=(data,src=source,o=origin)=>({data,source:src,origin:o});
 ok(origin==="http://127.0.0.1:8765","fixed loopback");for(const x of ["80","65536","08765","8765/path","localhost","8765@evil.com"])bad(()=>api.localOrigin(x),"invalid port");
 ok(api.fromHash("#rhmath-handoff="+id)===id&&!api.fromHash("#rhmath-handoff="+id+"&x=1"),"nonce fragment");
 ok(api.read(event(ready),source,origin,id,["ready"]).type==="ready","ready accepted");
 for(const e of [event(ready,other),event(ready,source,"http://localhost:8765"),event({...ready,id:"cd".repeat(16)}),event({...ready,extra:true}),event({...ready,payload:"secret"}),event({...ready,type:"result",payload:"{}"})])ok(api.read(e,source,origin,id,["ready"])===null,"reject wrong peer or state");
 bad(()=>api.make(id,"project","中".repeat(366667)),"UTF8 limit");
 bad(()=>api.make(id,"result","x".repeat(5000001)),"result limit");
 ok(api.make(id,"project",JSON.stringify(p)).type==="project","project message");
 for(const r of recipes){const q=r.project;ok(api.sameProject(q,JSON.parse(JSON.stringify(q))),"recipe roundtrip");const reordered={jobs:q.jobs.map(j=>({parameters:j.parameters,operation:j.operation,engine:j.engine,schema:j.schema})),schema:q.schema};ok(api.sameProject(q,reordered),"order-independent comparison")}
 for(const r of recipes){const p=r.project,refs=p.jobs.some(j=>Object.values(j.parameters).some(v=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.hasOwn(v,"$ref")));const normalized={...p,schema:refs?"rhmath-scientific-project/2":"rhmath-scientific-project/1"};ok(api.resultFor({schema:"rhmath-scientific-project-result/1",projectJson:JSON.stringify(normalized)},p),"local canonical schema");if(refs)ok(!api.sameProject(p,{...p,schema:"rhmath-scientific-project/1"}),"do not downgrade references")}
 ok(!api.resultFor({schema:"rhmath-scientific-project-result/1",projectJson:"{"},recipes[0].project),"invalid project JSON");
 for(const x of catalog){const q={schema:"rhmath-scientific-project/1",jobs:[x.job]};ok(api.resultFor({schema:"rhmath-scientific-project-result/1",projectJson:JSON.stringify(q)},q),"actual catalog project identity")}
 ok(!api.sameProject(p,{...p,jobs:[]}),"reject altered plan");ok(!api.resultFor({schema:"rhmath-scientific-project-result/1",projectJson:JSON.stringify({...p,jobs:[]})},p),"reject mismatched result");
 const start=Date.now();for(let i=0;i<100;i++)api.read(event(api.make(id,"project",JSON.stringify(p))),source,origin,id,["project"]);return {assertions:count,meanMs:(Date.now()-start)/100};
}
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
console.log(JSON.stringify(handoffTests(globalThis.RHMathHandoff,read('./rhmath-lab-catalog.json'),read('./rhmath-scientific-recipes.json'))));
