import assert from 'node:assert/strict';
import {planCatalogImport} from './catalog-import-plan.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const base={source:'ruoshui-physics-bank',revision:'a'.repeat(40),sourceId:'M001',title:'合成测试条目',publishedAt:'2026-12-10T00:00:00Z',review:'human-approved',rights:'metadata-redistribution-approved',approvalRef:'synthetic-review-1'};
const run=items=>planCatalogImport({schema:1,items});
const bad=items=>{assert.throws(()=>run(items),{message:'Invalid catalog approval manifest'});n++};
eq(run([]),{schema:1,mode:'preview-only',count:0,entries:[]});
const result=run([base,{...base,source:'ruoshui-chemistry-bank'},{...base,source:'ruoshui-national-olympiads-bank'}]);eq(result.count,3);eq(result.entries.map(e=>e.id),['chemistry-m001','math-m001','physics-m001']);eq(result.entries[2],{id:'physics-m001',subject:'physics',title:base.title,publishedAt:base.publishedAt,source:base.source,revision:base.revision,sourceId:base.sourceId,approvalRef:base.approvalRef});eq(run([base,{...base,source:'ruoshui-chemistry-bank'}]),run([{...base,source:'ruoshui-chemistry-bank'},base]));
for(const x of [null,{},[],{...base,source:'private-bank'},{...base,source:'__proto__'},{...base,review:'machine-reviewed'},{...base,rights:'unknown'},{...base,revision:'main'},{...base,revision:'A'.repeat(40)},{...base,sourceId:'../x'},{...base,sourceId:'x'.repeat(47)},{...base,title:''},{...base,title:'  '},{...base,title:'x\0y'},{...base,title:'\ud800'},{...base,title:'𠀀'.repeat(513)},{...base,publishedAt:'2026-02-29T00:00:00Z'},{...base,publishedAt:'2026-12-10T24:00:00Z'},{...base,approvalRef:''},{...base,statement:'private body'},{...base,publishable:false}])bad([x]);
bad([base,{...base,sourceId:'m001'}]);bad([base,base]);bad(Array(5001).fill(base));bad(null);bad(Array(1));
eq(run([{...base,title:'𠀀'.repeat(512)}]).count,1);eq(run([{...base,publishedAt:'2024-02-29T00:00:00Z'}]).count,1);
for(const manifest of [null,{schema:2,items:[]},{schema:1,items:[],extra:true}]){assert.throws(()=>planCatalogImport(manifest),/Invalid catalog approval manifest/);n++}
console.log('Catalog import plan: '+n+' assertions passed (synthetic approvals only)');
