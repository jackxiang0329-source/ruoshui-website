import assert from 'node:assert/strict';
import {professionalFields,editProfessionalJob,bindProfessionalTable} from '../cloudflare-rh/src/latex-research-project.js';
import {parseResearchCSV} from '../cloudflare-rh/src/latex-research-engine.js';
import {EXTERNAL_ENGINE_PRESETS} from '../cloudflare-rh/src/latex-research-external.js';
function runTests(api,catalog){
 let count=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m);count++},bad=(fn,m)=>{let caught=false;try{fn()}catch{caught=true}if(!caught)throw Error(m);count++};
 for(const {job} of catalog){const fields=api.professionalFields(job,catalog);eq(fields.map(x=>x.name),Object.keys(job.parameters),"fields");eq(api.editProfessionalJob(job,Object.fromEntries(fields.map(d=>[d.name,d.value])),catalog),job,"roundtrip "+job.operation)}
 const job=catalog.find(p=>p.job.operation==="scipy_decay_fit").job,table=api.parseResearchCSV('t,y,label\n0,2,"a,b"\n1,1,c\n2,.5,d\n',",");
 eq(api.bindProfessionalTable(table,["t"],"number","vector"),[0,1,2],"vector");eq(api.bindProfessionalTable(table,["y","t"],"number","matrix"),[[2,0],[1,1],[.5,2]],"ordered matrix");eq(api.bindProfessionalTable(table,["label"],"string","vector"),["a,b","c","d"],"text");
 eq(api.editProfessionalJob(job,{times:JSON.stringify(api.bindProfessionalTable(table,["t"],"number","vector")),values:JSON.stringify(api.bindProfessionalTable(table,["y"],"number","vector"))},catalog).parameters,{times:[0,1,2],values:[2,1,.5]},"real data");
 for(const args of [[["t","t"],"number","matrix"],[["t","y"],"number","vector"],[["missing"],"number","vector"],[["label"],"number","vector"],[["t"],"invalid","vector"]])bad(()=>api.bindProfessionalTable(table,...args),"bad selection");
 bad(()=>api.bindProfessionalTable(api.parseResearchCSV("a,b\n1,\n",","),["b"],"number","vector"),"missing");
 bad(()=>api.bindProfessionalTable(api.parseResearchCSV("a\n0x12\n",","),["a"],"number","vector"),"hex");
 for(const raw of ["{}","[null]","[1e99]","[true]","["])bad(()=>api.editProfessionalJob(job,{times:raw,values:"[1,2]"},catalog),"bad array");
 bad(()=>api.editProfessionalJob(job,{times:"[1,2]"},catalog),"missing field");
 const scalar=catalog.find(p=>p.job.operation==="scipy_poisson").job;
 for(const size of ["","Infinity","0x10","1e100","NaN"])bad(()=>api.editProfessionalJob(scalar,{size,source:"1"},catalog),"bad number");
 return {assertions:count,algorithms:catalog.length};
}
console.log(JSON.stringify(runTests({professionalFields,editProfessionalJob,bindProfessionalTable,parseResearchCSV},EXTERNAL_ENGINE_PRESETS)));
