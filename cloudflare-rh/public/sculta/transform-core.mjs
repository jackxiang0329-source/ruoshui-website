// Bounded native part translation and center-preserving scale; no renderer mutation.
export function transformPlan(part,kind,values,rows){
 const row=Array.isArray(rows)&&rows.find(r=>r?.name===part);
 const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
 if(!row||typeof part!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(part)||!vec(row.bboxMin)||!vec(row.bboxMax)||row.bboxMin.some((v,i)=>v>row.bboxMax[i])||!Array.isArray(values)||values.length!==3||!['move','scale'].includes(kind))throw Error('部件或变换参数无效');
 const v=values.map(x=>{if(!['number','string'].includes(typeof x)||String(x).trim()===''||!Number.isFinite(Number(x)))throw Error('请输入有限数值');const n=Number(x);if(kind==='move'?Math.abs(n)>1e6:n<0.01||n>100)throw Error('变换超出允许范围');return n});
 const center=row.bboxMin.map((x,i)=>x+(row.bboxMax[i]-x)/2);
 if(!center.every(Number.isFinite))throw Error('模型中心无效');
 // toFixed switches to exponential notation at 1e21; trimming its
 // trailing zeros would corrupt the exponent. Never emit that notation.
 const decimal=(x,exact)=>{const s=x.toFixed(12),n=Number(s);if(!/^-?\d+\.\d{12}$/.test(s)||(exact?n!==x:Math.abs(n-x)>1e-12*Math.max(1,Math.abs(x))))throw Error('参数精度超限');return n===0?'0':s.replace(/\.?0+$/,'')};
 const fmt=a=>a.map(x=>decimal(x,true)).join(', ');
 const pivot=kind==='scale'?center.map(x=>Number(decimal(x,false))):center;
 let statement,lo,hi;
 if(kind==='move'){statement=part+' = '+part+' | move('+fmt(v)+')';lo=row.bboxMin.map((x,i)=>x+v[i]);hi=row.bboxMax.map((x,i)=>x+v[i])}
 else{statement=part+' = '+part+' | move('+fmt(pivot.map(x=>-x))+') | scale('+fmt(v)+') | move('+fmt(pivot)+')';lo=row.bboxMin.map((x,i)=>pivot[i]+(x-pivot[i])*v[i]);hi=row.bboxMax.map((x,i)=>pivot[i]+(x-pivot[i])*v[i])}
 const volume=row.volume*(kind==='scale'?v[0]*v[1]*v[2]:1);
 if(!vec(lo)||!vec(hi)||!Number.isFinite(row.volume)||row.volume<=0||!Number.isFinite(volume)||volume<=0)throw Error('预期几何范围无效');
 return {part,kind,statement,expected:{bboxMin:lo,bboxMax:hi,volume}};
}
export function checkTransform(before,after,plan){
 if(!Array.isArray(before)||!Array.isArray(after)||!before.length||before.length!==after.length||!plan?.expected||!before.some(r=>r?.name===plan.part))return false;
 const map=new Map(after.map(r=>[r?.name,r]));if(map.size!==after.length||new Set(before.map(r=>r?.name)).size!==before.length)return false;
 // Coordinate accuracy is relative to the part's expected extent, not its
 // distance from the origin. Volume has its own positive relative budget.
 const validBox=r=>!!r&&Array.isArray(r.bboxMin)&&Array.isArray(r.bboxMax)&&r.bboxMin.length===3&&r.bboxMax.length===3&&r.bboxMin.every((v,i)=>Number.isFinite(v)&&Number.isFinite(r.bboxMax[i])&&v<=r.bboxMax[i]&&Number.isFinite(r.bboxMax[i]-v))&&Number.isFinite(r.volume)&&r.volume>0;
 const geometryMatches=(e,b)=>{
  if(!validBox(e)||!validBox(b))return false;
  if(Math.abs(e.volume-b.volume)>1e-7*e.volume)return false;
  return e.bboxMin.every((lo,i)=>{
   const hi=e.bboxMax[i],tol=1e-7*Math.max(hi-lo,1e-4);
   return Math.abs(lo-b.bboxMin[i])<=tol&&Math.abs(hi-b.bboxMax[i])<=tol;
  });
 };
 return before.every(a=>{const b=map.get(a?.name),e=a?.name===plan.part?plan.expected:a;return validBox(a)&&!!b&&a.watertight===true&&b.watertight===true&&Number.isSafeInteger(a.vertices)&&a.vertices>0&&Number.isSafeInteger(a.triangles)&&a.triangles>0&&a.vertices===b.vertices&&a.triangles===b.triangles&&geometryMatches(e,b)});
}
