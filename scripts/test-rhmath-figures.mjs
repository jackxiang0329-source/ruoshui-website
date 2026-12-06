import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});vm.runInContext(readFileSync(new URL('./rhmath-figures.js',import.meta.url),'utf8'),ctx);
function checkFigures(a,assert){
 const r=a.build({kind:"line",data:[[1,2],[2,4]],x:[0,1],title:"<script>x</script>"});assert(r.csv==="x,y1,y2\n0,1,2\n1,2,4\n");assert(r.svg.includes("&lt;script&gt;")&&!r.svg.includes("<script>"));assert(r.summary.series===2);
 const h=a.build({kind:"heatmap",data:[[0,1],[2,3]]});assert(h.summary.max===3&&h.summary.shape.join()==="2,2");assert(h.csv==="0,1\n2,3\n");const hist=a.build({kind:"histogram",data:[1,1,1,2,2]});assert(hist.csv.trim().split("\n").slice(1).reduce((s,l)=>s+Number(l.split(",")[2]),0)===5);assert(a.build({kind:"scatter",data:[1],x:[2]}).svg.includes("<circle"));assert(a.pick({a:[1,2]},["a",1])===2);
 for(const f of [()=>a.build({kind:"line",data:[1,2],x:[2,1]}),()=>a.build({kind:"line",data:[1,2],x:[1]}),()=>a.build({kind:"heatmap",data:[[1],[2,3]]}),()=>a.build({kind:"histogram",data:[Infinity]}),()=>a.pick({a:1},["constructor"]),()=>a.pick({a:[1]},["a",2])]){let ok=false;try{f()}catch{ok=true}assert(ok)}
}
test('科研图表与数据路径',()=>checkFigures(ctx.RHMathFigures,v=>assert.ok(v)));

test('三维网格预览限额与完整OBJ导出',()=>{
 const a=ctx.RHMathFigures,v={vertices:[[0,0,0],[1,0,0],[0,1,0]],triangles:[[0,1,2]]};
 const r=a.build({kind:"mesh",data:v,title:"<script>"});assert.ok(r.svg.includes("&lt;script&gt;"));assert.ok(r.obj.includes("f 1 2 3"));assert.equal(r.summary.previewTriangles,1);
 const h=a.build({kind:"mesh",data:{...v,triangles:Array.from({length:20000},()=>[0,1,2])}});assert.ok(h.summary.previewTriangles<=1500);assert.equal(h.obj.split("\n").filter(l=>l.startsWith("f ")).length,20000);
 for(const bad of [{...v,triangles:[[0,1,4]]},{...v,vertices:[[0,0,Infinity],[1,0,0],[0,1,0]]}])assert.throws(()=>a.build({kind:"mesh",data:bad}));
});

test('大型热图使用有限颜色路径并保留原始CSV',()=>{
 const data=Array.from({length:128},(_,i)=>Array.from({length:128},(_,j)=>(i*128+j)/100));
 const r=ctx.RHMathFigures.build({kind:"heatmap",data});
 assert.equal(r.summary.previewColorLevels,64);assert.ok((r.svg.match(/<path /g)||[]).length<=64);
 assert.equal(r.csv.trim().split("\n").length,128);assert.equal(r.csv.trim().split("\n").at(-1).split(",").at(-1),String(data[127][127]));
});
