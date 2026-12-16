'use strict';
function createMeasurement(){
 const need=(ok,m)=>{if(!ok)throw Error(m)},finite=x=>typeof x==="number"&&Number.isFinite(x),keys=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const Z=[0,0,0,0,0,0,0],D=(...x)=>x.concat(Z).slice(0,7),base={one:[1,Z],m:[1,D(1)],kg:[1,D(0,1)],s:[1,D(0,0,1)],A:[1,D(0,0,0,1)],K:[1,D(0,0,0,0,1)],mol:[1,D(0,0,0,0,0,1)],cd:[1,D(0,0,0,0,0,0,1)],g:[.001,D(0,1)],Hz:[1,D(0,0,-1)],N:[1,D(1,1,-2)],Pa:[1,D(-1,1,-2)],J:[1,D(2,1,-2)],W:[1,D(2,1,-3)],C:[1,D(0,0,1,1)],V:[1,D(2,1,-3,-1)],ohm:[1,D(2,1,-3,-2)],S:[1,D(-2,-1,3,2)],F:[1,D(-2,-1,4,2)],T:[1,D(0,1,-2,-1)],H:[1,D(2,1,-2,-2)],L:[.001,D(3)],min:[60,D(0,0,1)],h:[3600,D(0,0,1)],day:[86400,D(0,0,1)],eV:[1.602176634e-19,D(2,1,-2)],bar:[1e5,D(-1,1,-2)],atm:[101325,D(-1,1,-2)],rad:[1,Z],deg:[Math.PI/180,Z],pct:[.01,Z]};
 const prefix={da:10,k:1e3,M:1e6,G:1e9,T:1e12,c:1e-2,d:1e-1,m:1e-3,u:1e-6,n:1e-9,p:1e-12,f:1e-15},prefixable=new Set(["m","g","s","A","K","mol","cd","Hz","N","Pa","J","W","C","V","ohm","S","F","T","H","L","eV"]),eq=(a,b)=>a.every((x,i)=>x===b[i]);
 function atom(s){if(Object.hasOwn(base,s))return base[s];for(const k of Object.keys(prefix)){const unit=s.slice(k.length);if(s.startsWith(k)&&prefixable.has(unit))return [prefix[k]*base[unit][0],base[unit][1]]}throw Error("未知单位 "+s)}
 function unit(s){need(typeof s==="string"&&s.length>=1&&s.length<=120,"单位长度无效");s=s.replace(/μ|µ/g,"u").replace(/·/g,"*").trim().replace(/\s*([*/])\s*/g,"$1");need(!/\s/.test(s),"单位间须显式乘除");if(s==="1")s="one";const tokens=s.split(/([*/])/);need(tokens.length%2===1&&tokens.length<=31,"单位项数超限");let factor=1,dim=Z.slice();for(let i=0;i<tokens.length;i+=2){const m=/^([A-Za-z]+|1)(?:\^(-?\d{1,2}))?$/.exec(tokens[i]);need(m,"单位须为显式乘除及整数幂");const [f,d]=atom(m[1]==="1"?"one":m[1]);const p=Number(m[2]||1)*(i&&tokens[i-1]==="/"?-1:1);need(Math.abs(p)<=12,"单位幂超限");factor*=f**p;dim=dim.map((x,j)=>x+p*d[j]);need(finite(factor)&&factor>0&&dim.every(x=>Math.abs(x)<=48),"单位尺度超限")}return {factor,dim}}
 // Standalone affine conversion only. Never put offsets into the multiplicative unit parser.
 const absoluteTemperature=new Set(["K","°C","°F"]),deltaTemperature=new Set(["ΔK","Δ°C","Δ°F"]);
 // Avoid overflow/underflow of an intermediate unit ratio. Normal ratios
 // keep the original arithmetic; extreme ratios use binary mantissas.
 function scaledConversion(value,a,b){
  if(value===0)return value;
  const ratio=a/b;
  if(finite(ratio)&&ratio>=2**-1022)return value*ratio;
  const split=x=>{const e=Math.min(1023,Math.floor(Math.log2(x)));return [x/2**e,e]};
  const [v,ve]=split(Math.abs(value)),[am,ae]=split(a),[bm,be]=split(b);
  const m=v*am/bm,e=ve+ae-be;
  const r=e>1023?(m*2**(e-1023))*2**1023:e< -1022?(m*2**(e+1022))*2**-1022:m*2**e;
  return value<0?-r:r;
 }
 function convert(value,from,to){
  need(finite(value),"数值无效");
  const normalize=x=>typeof x==="string"?x.trim().replace(/℃/g,"°C").replace(/℉/g,"°F"):x;
  const aName=normalize(from),bName=normalize(to);
  if(deltaTemperature.has(aName)||deltaTemperature.has(bName)){
   need(deltaTemperature.has(aName)&&deltaTemperature.has(bName),"温差必须使用 ΔK、Δ°C 或 Δ°F，不能与绝对温度混用");
   const r=value*((aName==="Δ°F"?5/9:1)/(bName==="Δ°F"?5/9:1));need(finite(r),"换算溢出");return r;
  }
  if(["°C","°F"].includes(aName)||["°C","°F"].includes(bName)){
   need(absoluteTemperature.has(aName)&&absoluteTemperature.has(bName),"绝对温度只支持 K、°C、°F，不支持复合单位");
   const kelvin=aName==="°C"?value+273.15:aName==="°F"?(value+459.67)*(5/9):value;
   need(finite(kelvin)&&kelvin>=0,"绝对温度低于绝对零度或换算溢出");
   const r=aName===bName?value:bName==="°C"?kelvin-273.15:bName==="°F"?kelvin*(9/5)-459.67:kelvin;
   need(finite(r),"换算溢出");return r===0?0:r;
  }
  const a=unit(from),b=unit(to);need(eq(a.dim,b.dim),"单位量纲不一致");const r=scaledConversion(value,a.factor,b.factor);need(finite(r),"换算溢出");return r;
 }
 function evaluate(spec){
  need(keys(spec,["variables","expression","outputUnit","correlation","coverageFactor"]),"测量项目字段无效");const vars=spec.variables;need(Array.isArray(vars)&&vars.length>=1&&vars.length<=32,"变量数须为1–32");const n=vars.length,map=new Map(),sigma=[],values=[];
  for(const v of vars){need(keys(v,["name","value","unit","u"])&&typeof v.name==="string"&&/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(v.name)&&!map.has(v.name)&&finite(v.value)&&finite(v.u)&&v.u>=0,"变量无效");const a=unit(v.unit),x=v.value*a.factor,u=v.u*a.factor;need(finite(x)&&finite(u),"SI转换溢出");map.set(v.name,{i:values.length,x,dim:a.dim});values.push(x);sigma.push(u)}
  const R=spec.correlation===null?Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0)):spec.correlation;
  need(Array.isArray(R)&&R.length===n&&R.every(r=>Array.isArray(r)&&r.length===n&&r.every(x=>finite(x)&&Math.abs(x)<=1)),"相关矩阵无效");
  // Tolerant PSD check using symmetric pivot-free LDL factorization, including singular matrices.
  const L=Array.from({length:n},()=>Array(n).fill(0)),piv=Array(n).fill(0);
  for(let i=0;i<n;i++){need(Math.abs(R[i][i]-1)<=1e-12,"相关矩阵对角必须为1");for(let j=0;j<i;j++){need(Math.abs(R[i][j]-R[j][i])<=1e-12,"相关矩阵必须对称");let t=R[i][j];for(let k=0;k<j;k++)t-=L[i][k]*piv[k]*L[j][k];if(piv[j]===0)need(Math.abs(t)<=1e-10,"相关矩阵非半正定");else L[i][j]=t/piv[j]}let d=R[i][i];for(let k=0;k<i;k++)d-=L[i][k]**2*piv[k];need(d>=-1e-10,"相关矩阵非半正定");piv[i]=Math.max(0,d);L[i][i]=1}
  let nodes=0;const checked=(x,d,g)=>{need(finite(x)&&g.every(finite)&&d.every(v=>Math.abs(v)<=48),"计算溢出或量纲超限");return {x,d,g}};
  function walk(t,depth=0){need(++nodes<=256&&depth<=16,"表达式超限");if(finite(t))return checked(t,Z,Array(n).fill(0));if(keys(t,["var"])){const v=map.get(t.var);need(v,"变量不存在");return checked(v.x,v.dim,Array.from({length:n},(_,i)=>i===v.i?1:0))}
   need(t&&typeof t==="object"&&typeof t.op==="string","表达式无效");if(t.op==="pow"){need(keys(t,["op","arg","power"])&&Number.isInteger(t.power)&&Math.abs(t.power)<=12,"只支持有界整数幂");const a=walk(t.arg,depth+1),p=t.power;need(a.x!==0||p>=0,"零的负幂");return checked(a.x**p,a.d.map(v=>v*p),a.g.map(v=>p===0?0:p*a.x**(p-1)*v))}
   if(["sqrt","exp","log","sin","cos"].includes(t.op)){need(keys(t,["op","arg"]),"一元表达式无效");const a=walk(t.arg,depth+1);if(t.op==="sqrt"){need(a.x>0&&a.d.every(v=>v%2===0),"平方根须为正且量纲为偶整数");const x=Math.sqrt(a.x);return checked(x,a.d.map(v=>v/2),a.g.map(v=>v/(2*x)))}need(eq(a.d,Z),"超越函数只接受无量纲输入");if(t.op==="log")need(a.x>0,"对数定义域");const x=Math[t.op](a.x),der=t.op==="log"?1/a.x:t.op==="exp"?x:t.op==="sin"?Math.cos(a.x):-Math.sin(a.x);return checked(x,Z,a.g.map(v=>v*der))}
   need(keys(t,["op","left","right"])&&["add","sub","mul","div"].includes(t.op),"仅允许登记表达式");const a=walk(t.left,depth+1),b=walk(t.right,depth+1);if(t.op==="add"||t.op==="sub"){need(eq(a.d,b.d),"加减量纲不一致");const k=t.op==="add"?1:-1;return checked(a.x+k*b.x,a.d,a.g.map((v,i)=>v+k*b.g[i]))}if(t.op==="mul")return checked(a.x*b.x,a.d.map((v,i)=>v+b.d[i]),a.g.map((v,i)=>v*b.x+a.x*b.g[i]));need(b.x!==0,"除数为零");const x=a.x/b.x;return checked(x,a.d.map((v,i)=>v-b.d[i]),a.g.map((v,i)=>(v-x*b.g[i])/b.x))}
  const a=walk(spec.expression),out=unit(spec.outputUnit);need(eq(a.d,out.dim),"输出单位量纲不一致");const k=spec.coverageFactor;need(finite(k)&&k>0&&k<=10,"扩展因子须在(0,10]");const q=a.g.map((g,i)=>g*sigma[i]/out.factor);need(q.every(finite),"不确定度溢出");let u=0;for(let i=0;i<n;i++){if(piv[i]===0)continue;let t=q[i],c=0;for(let j=i+1;j<n;j++){const term=L[j][i]*q[j],next=t+term;c+=Math.abs(t)>=Math.abs(term)?(t-next)+term:(term-next)+t;t=next}u=Math.hypot(u,Math.sqrt(piv[i])*(t+c))}const value=a.x/out.factor,sensitivities=a.g.map((g,i)=>({name:vars[i].name,outputPerInput:g*unit(vars[i].unit).factor/out.factor}));need([u,value,k*u,...sensitivities.map(s=>s.outputPerInput)].every(finite),"结果超限");return {schema:"rhmath-measurement-result/1",value,unit:spec.outputUnit,standardUncertainty:u,expandedUncertainty:k*u,coverageFactor:k,dimensions:a.d,sensitivities,scope:"一阶线性不确定度传播；相关性由用户提供，非蒙特卡洛或覆盖概率认证。仅乘法单位，绝对摄氏温度等仿射单位不支持。"}
 }
 return Object.freeze({unit,convert,evaluate});
}
Object.defineProperty(globalThis,'RHMathMeasurement',{value:createMeasurement(),writable:false,configurable:false});
