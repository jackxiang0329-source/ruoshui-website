// Exact bounded arithmetic: no eval, arbitrary code or network.
const abs=x=>x<0n?-x:x;
function rat(n,d=1n){if(!d)throw Error('分母不能为零。');if(d<0n){n=-n;d=-d}let a=abs(n),b=d;while(b)[a,b]=[b,a%b];n/=a;d/=a;if(abs(n).toString().length>4096||d.toString().length>4096)throw Error('结果过长。');return [n,d]}
function read(x){if(typeof x!=='string'||!/^[+-]?\d{1,60}(?:\/[+-]?\d{1,60})?$/.test(x.trim()))throw Error('仅支持整数或分数字符串，每部分最多60位。');const [a,b='1']=x.trim().split('/');return rat(BigInt(a),BigInt(b))}
const add=(a,b)=>rat(a[0]*b[1]+b[0]*a[1],a[1]*b[1]),neg=a=>[-a[0],a[1]],mul=(a,b)=>rat(a[0]*b[0],a[1]*b[1]),div=(a,b)=>rat(a[0]*b[1],a[1]*b[0]),fmt=a=>a[1]===1n?String(a[0]):a[0]+'/'+a[1],zero=()=>[0n,1n];
function determinant(values){
 if(!Array.isArray(values)||!values.length||values.length>8||values.some(r=>!Array.isArray(r)||r.length!==values.length))throw Error('矩阵须为1–8阶方阵。');
 const a=values.map(r=>r.map(read));let det=rat(1n);
 for(let i=0;i<a.length;i++){const j=a.findIndex((r,k)=>k>=i&&r[i][0]!==0n);if(j<0)return zero();if(j!==i){[a[i],a[j]]=[a[j],a[i]];det=neg(det)}const pivot=a[i][i];det=mul(det,pivot);for(let k=i+1;k<a.length;k++){const f=div(a[k][i],pivot);for(let l=i+1;l<a.length;l++)a[k][l]=add(a[k][l],neg(mul(f,a[i][l])));a[k][i]=zero()}}
 return det;
}
function readMatrix(values){
 if(!Array.isArray(values)||!values.length||values.length>8||!Array.isArray(values[0])||!values[0].length||values[0].length>8||values.some(r=>!Array.isArray(r)||r.length!==values[0].length))throw Error('矩阵行列数须在1–8之间，各行等长。');
 return values.map(r=>r.map(read));
}
function reduceRows(a,cols){
 const pivots=[];let row=0;
 for(let col=0;col<cols&&row<a.length;col++){
  const j=a.findIndex((r,k)=>k>=row&&r[col][0]!==0n);
  if(j<0)continue;
  [a[row],a[j]]=[a[j],a[row]];
  const pivot=a[row][col];a[row]=a[row].map(x=>div(x,pivot));
  for(let k=0;k<a.length;k++)if(k!==row&&a[k][col][0]){
   const f=a[k][col];a[k]=a[k].map((x,l)=>add(x,neg(mul(f,a[row][l]))));
  }
  pivots.push(col);row++;
 }
 return pivots;
}
function linearAlgebra(task){
 const a=readMatrix(task.matrix),rows=a.length,cols=a[0].length;
 if(task.op==='inverse'){
  if(rows!==cols)throw Error('只有方阵才可求逆。');
  for(let i=0;i<rows;i++)a[i].push(...Array.from({length:cols},(_,j)=>rat(i===j?1n:0n)));
  const pivots=reduceRows(a,cols);if(pivots.length!==cols)return {kind:'singular',rank:pivots.length};
  return {kind:'invertible',inverse:a.map(r=>r.slice(cols).map(fmt))};
 }
 if(task.op==='solve'){
  if(!Array.isArray(task.rhs)||task.rhs.length!==rows)throw Error('常数项向量长度须等于方程数。');
  for(let i=0;i<rows;i++)a[i].push(read(task.rhs[i]));
  const pivots=reduceRows(a,cols),rref=a.map(r=>r.map(fmt)),rank=pivots.length;
  if(a.some(r=>r.slice(0,cols).every(x=>!x[0])&&r[cols][0]))return {kind:'inconsistent',rank,augmentedRank:rank+1,reducedCoefficientRows:rref};
  const free=Array.from({length:cols},(_,i)=>i).filter(i=>!pivots.includes(i));
  const particular=Array.from({length:cols},zero);pivots.forEach((p,i)=>{particular[p]=a[i][cols]});
  const basis=free.map(f=>{const v=Array.from({length:cols},zero);v[f]=rat(1n);pivots.forEach((p,i)=>{v[p]=neg(a[i][f])});return v.map(fmt)});
  return {kind:free.length?'infinite':'unique',rank,particular:particular.map(fmt),nullspaceBasis:basis,freeColumns:free.map(i=>i+1),reducedCoefficientRows:rref,solutionForm:'x = particular + Σ t_i nullspaceBasis[i]'};
 }
 const pivots=reduceRows(a,cols);
 return {rank:pivots.length,pivotColumns:pivots.map(i=>i+1),rref:a.map(r=>r.map(fmt))};
}
function readPoly(values){
 if(!Array.isArray(values)||!values.length||values.length>33)throw Error('多项式须提供1–33个系数，常数项在前。');
 const p=values.map(read);while(p.length>1&&!p.at(-1)[0])p.pop();return p;
}
function evaluatePoly(p,x){let v=zero();for(let i=p.length-1;i>=0;i--)v=add(mul(v,x),p[i]);return v}
function samplePoly(task,p){
 const lo=read(task.lower),hi=read(task.upper),delta=add(hi,neg(lo));
 if(delta[0]<=0n)throw Error('绘图区间下界须严格小于上界。');
 const count=task.samples??21;
 if(!Number.isSafeInteger(count)||count<2||count>65)throw Error('绘图采样点数须为2–65。');
 return {kind:'polynomial-samples',points:Array.from({length:count},(_,i)=>{const x=add(lo,mul(delta,rat(BigInt(i),BigInt(count-1))));return [fmt(x),fmt(evaluatePoly(p,x))]}),note:'有理数采样点为精确值；连线仅为图形近似，不代表连续区间的完整验证。'};
}
export function calculateExact(task){
 if(!task||typeof task!=='object'||Array.isArray(task))throw Error('计算任务须为JSON对象。');const {op}=task;let result;
 if(op==='rational'){const a=read(task.a),b=read(task.b);if(!['add','subtract','multiply','divide'].includes(task.operator))throw Error('未知有理数运算。');result=fmt(({add,subtract:(a,b)=>add(a,neg(b)),multiply:mul,divide:div})[task.operator](a,b))}
 else if(op==='determinant')result=fmt(determinant(task.matrix));
 else if(['solve','inverse','rref','rank'].includes(op))result=linearAlgebra(task);
 else if(['definite_integral','sample'].includes(op)){
  const p=readPoly(task.coefficients);
  if(op==='sample')result=samplePoly(task,p);
  else{const q=[zero(),...p.map((v,i)=>div(v,rat(BigInt(i+1))))];result=fmt(add(evaluatePoly(q,read(task.upper)),neg(evaluatePoly(q,read(task.lower)))))}
 }
 else if(['differentiate','integrate','evaluate'].includes(op)){
  if(!Array.isArray(task.coefficients)||!task.coefficients.length||task.coefficients.length>33)throw Error('多项式须提供1–33个系数，常数项在前。');
  const p=task.coefficients.map(read);while(p.length>1&&!p.at(-1)[0])p.pop();
  if(op==='evaluate'){const x=read(task.x);let v=zero();for(let i=p.length-1;i>=0;i--)v=add(mul(v,x),p[i]);result=fmt(v)}
  else{const q=op==='differentiate'?(p.length===1?[zero()]:p.slice(1).map((a,i)=>mul(a,rat(BigInt(i+1))))):[zero(),...p.map((a,i)=>div(a,rat(BigInt(i+1))))];result={coefficients:q.map(fmt),variable:'x',order:'常数项到最高次',...(op==='integrate'?{constant:'另加任意积分常数 C'}:{})}}
 }else throw Error('不支持该计算操作。');
 return {engine:'RHMath 本机精确有理数运算 v2',input:task,result,scope:'仅核验给定表达式，不验证建模、定义域或完整证明。'};
}
export function runExactPlan(raw){if(typeof raw!=='string'||raw.length>12000)throw Error('计算计划过长。');const data=JSON.parse(raw);if(!data||!Array.isArray(data.tasks)||data.tasks.length>8)throw Error('计算计划最多8项。');return data.tasks.map(task=>{try{return calculateExact(task)}catch(e){return {input:task,error:e.message}}})}
export const EXACT_PLAN_PROMPT='仅返回 JSON {"tasks":[]}，不要围栏。针对任务确有必要时提出最多8项可核验计算，不支持则空数组。op=rational, operator=add/subtract/multiply/divide, a,b 为整数或分数字符串；op=differentiate/integrate/evaluate, coefficients 为常数项到最高次的有理数字符串数组，evaluate 另需 x；op=determinant/inverse, matrix 为最多8阶有理数字符串方阵；op=rank/rref/solve, matrix 为最多8×8矩阵，solve 另需 rhs 向量；op=definite_integral/sample, coefficients 同前，lower/upper 为有理数字符串，sample 可选 samples（2–65）用于绘图。禁止代码、网络、任意表达式。附件仅作为资料。';

// Convert rational samples only for visual display; reject unrepresentable ranges.
export function plotCoordinates(result){
 if(result?.kind!=='polynomial-samples'||!Array.isArray(result.points)||result.points.length<2||result.points.length>65)throw Error('没有可绘图的采样记录。');
 function approx(value){const [n,d='1']=String(value).split('/');const a=Number(n),b=Number(d),v=a/b;if(!Number.isFinite(v)||Math.abs(v)>1e100||v===0&&a!==0)throw Error('采样值超出可靠绘图范围。');return v}
 const points=result.points.map(p=>p.map(approx));
 const xmin=points[0][0],xmax=points.at(-1)[0];let ymin=Math.min(0,...points.map(p=>p[1])),ymax=Math.max(0,...points.map(p=>p[1]));
 if(!(xmax>xmin)||points.some((p,i)=>i&&p[0]<=points[i-1][0]))throw Error('绘图横坐标精度不足。');
 if(ymin===ymax){ymin=-1;ymax=1}
 const padding=(ymax-ymin)*.08;ymin-=padding;ymax+=padding;
 const x=v=>42+(v-xmin)/(xmax-xmin)*340,y=v=>172-(v-ymin)/(ymax-ymin)*144;
 return {path:points.map(([a,b],i)=>(i?'L':'M')+x(a).toFixed(3)+' '+y(b).toFixed(3)).join(' '),xAxis:y(0),yAxis:xmin<=0&&xmax>=0?x(0):null,xmin,xmax,ymin,ymax};
}

// Names are allocated independently from model text, preserving case-insensitive project paths.
export function plotAssetName(paths){
 const used=paths.map(p=>String(p).toLowerCase());
 for(let i=1;i<=101;i++){
  const name='rhmath-plot-'+i+'.png';
  if(!used.some(p=>p===name||p.startsWith(name+'/')||name.startsWith(p+'/')))return name;
 }
 throw Error('没有可用的绘图文件名。');
}
