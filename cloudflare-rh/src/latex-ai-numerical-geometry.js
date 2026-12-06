export function complexLinear(task,h){
 const {rat,zero,fmt,complexRead,cAdd,cNeg,cMul,cDiv,cNorm}=h;
 const z=()=>[zero(),zero()],isZero=a=>!a[0][0]&&!a[1][0],wire=a=>a.map(fmt),one=[rat(1n),zero()];
 if(!Array.isArray(task.matrix)||!task.matrix.length||task.matrix.length>8||!Array.isArray(task.matrix[0])||!task.matrix[0].length||task.matrix[0].length>8)throw Error('复矩阵尺寸1–8。');
 const m=task.matrix.length,n=task.matrix[0].length;
 if(!Array.isArray(task.rhs)||task.rhs.length!==m)throw Error('右端向量尺寸不匹配。');
 const A=Array.from(task.matrix,r=>{if(!Array.isArray(r)||r.length!==n)throw Error('矩阵行长不一致。');return Array.from(r,complexRead)}),b=Array.from(task.rhs,complexRead);
 const R=A.map((r,i)=>[...r,b[i]]),pivots=[];
 let row=0;
 for(let j=0;j<n&&row<m;j++){const k=R.findIndex((r,i)=>i>=row&&!isZero(r[j]));if(k<0)continue;[R[k],R[row]]=[R[row],R[k]];const p=R[row][j];R[row]=R[row].map(v=>cDiv(v,p));for(let i=0;i<m;i++)if(i!==row&&!isZero(R[i][j])){const q=R[i][j];R[i]=R[i].map((v,k)=>cAdd(v,cNeg(cMul(q,R[row][k]))))}pivots.push(j);row++}
 const consistent=!R.some(r=>r.slice(0,n).every(isZero)&&!isZero(r[n]));
 const base={kind:'exact-complex-linear-system',rank:pivots.length,pivots,rref:R.map(r=>r.map(wire)),scope:'复有理系数线性系统；自由变量为任意复数。'};
 if(!consistent)return {...base,classification:'inconsistent'};
 const free=Array.from({length:n},(_,j)=>j).filter(j=>!pivots.includes(j)),particular=Array.from({length:n},z);pivots.forEach((j,i)=>particular[j]=R[i][n]);
 const kernel=free.map(j=>{const x=Array.from({length:n},z);x[j]=one;pivots.forEach((k,i)=>x[k]=cNeg(R[i][j]));return x});
 const apply=x=>A.map(r=>r.reduce((v,c,j)=>cAdd(v,cMul(c,x[j])),z()));
 if(apply(particular).some((v,i)=>!isZero(cAdd(v,cNeg(b[i]))))||kernel.some(x=>apply(x).some(v=>!isZero(v))))throw Error('复数方程组残差核验失败。');
 return {...base,classification:free.length?'infinite':'unique',particular:particular.map(wire),nullspace:kernel.map(r=>r.map(wire)),certificate:{particularResidualZero:true,nullspaceResidualZero:true,freeVariables:free}};
}
export function intervalNewton(task,h){
 const {rat,add,neg,mul,div,fmt,zero,read,readPolynomialOperand,evaluatePoly}=h;
 const p=readPolynomialOperand(task.polynomial);if(p.length<2||p.length>17)throw Error('非恒定多项式最高16次。');
 const bits=task.bits;if(!Number.isSafeInteger(bits)||bits<1||bits>48)throw Error('精度1–48位。');
 let a=read(task.lower),b=read(task.upper);const cmp=(x,y)=>x[0]*y[1]-y[0]*x[1],sgn=x=>x[0]<0n?-1:x[0]>0n?1:0;
 if(cmp(a,b)>=0n)throw Error('区间必须递增。');
 const D=2n**BigInt(bits+12),floor=x=>{let q=x[0]*D/x[1];if(x[0]<0n&&x[0]*D%x[1])q--;return rat(q,D)},ceil=x=>neg(floor(neg(x))),eps=rat(1n,2n**BigInt(bits)),sub=(x,y)=>add(x,neg(y)),min=(x,y)=>cmp(x,y)<0n?x:y,max=(x,y)=>cmp(x,y)>0n?x:y;
 const intervalMul=(x,y)=>{const v=[mul(x[0],y[0]),mul(x[0],y[1]),mul(x[1],y[0]),mul(x[1],y[1])].sort((a,b)=>cmp(a,b)<0n?-1:cmp(a,b)>0n?1:0);return [v[0],v[3]]};
 const derivative=p.slice(1).map((v,i)=>mul(v,rat(BigInt(i+1))));
 const di=(l,r)=>derivative.reduceRight((v,c)=>intervalMul(v,[l,r]).map(x=>add(x,c)),[zero(),zero()]);
 const d=di(a,b),base={scope:'仅对导数区间排除零的初始区间给出唯一性证书；区间 Newton 收缩及有理二分保留严格根包围。',derivativeRange:d.map(fmt)};
 if(sgn(d[0])*sgn(d[1])<=0)return {kind:'unresolved',...base,reason:'导数区间不能排除零。'};
 let sa=sgn(evaluatePoly(p,a)),sb=sgn(evaluatePoly(p,b));
 if(sa&&sb&&sa===sb)return {kind:'no-root-in-interval',...base,certificate:{monotonicityVerified:true,endpointSignsVerified:true}};
 if(!sa)b=a;else if(!sb)a=b;
 let newtonSteps=0,bisectionSteps=0;
 for(let i=0;i<256&&cmp(sub(b,a),eps)>0n;i++){
  const mid=div(add(a,b),rat(2n)),v=evaluatePoly(p,mid),s=sgn(v);if(!s){a=b=mid;break}
  const dr=di(a,b),old=sub(b,a);
  if(sgn(dr[0])*sgn(dr[1])>0){const q=[div(v,dr[0]),div(v,dr[1])],l=max(a,floor(sub(mid,max(...q)))),u=min(b,ceil(sub(mid,min(...q))));
   if(cmp(l,u)>0n)throw Error('Newton 包围交集为空。');
   if(cmp(sub(u,l),mul(old,rat(3n,4n)))<0n){const ls=sgn(evaluatePoly(p,l)),us=sgn(evaluatePoly(p,u));if(!ls){a=b=l;break}if(!us){a=b=u;break}if(ls===us)throw Error('Newton 端点符号复核失败。');a=l;b=u;sa=ls;sb=us;newtonSteps++;continue}
  }
  if(s===sa){a=mid;sa=s}else{b=mid;sb=s}bisectionSteps++;
 }
 const width=sub(b,a),met=cmp(width,eps)<=0n;
 return {kind:met?'certified-polynomial-newton':'unresolved',...base,enclosure:{lower:fmt(a),upper:fmt(b),width:fmt(width)},newtonSteps,bisectionSteps,certificate:{existence:true,uniqueness:true,outwardRounding:true,targetReached:met}};
}
export function adaptiveODE(task,h){
 const {read,fmt,mvRead}=h;
 const vars=task.variables,n=mvRead({variables:vars,terms:[]}).n-1;
 if(!Array.isArray(task.components)||task.components.length!==n||!Array.isArray(task.initial)||task.initial.length!==n)throw Error('ODE 维数不匹配。');
 const num=r=>Number(r[0])/Number(r[1]),v=s=>num(read(s)),start=v(task.start),end=v(task.end),tol=v(task.tolerance),max=task.maxSteps;
 if(![start,end,tol].every(Number.isFinite)||start===end||Math.abs(end-start)>100||tol<1e-12||tol>0.01||!Number.isSafeInteger(max)||max<16||max>8192)throw Error('时间范围、容差或步数预算不合法。');
 const terms=task.components.map(t=>mvRead({variables:vars,terms:t}).terms.map(q=>({c:num(q.coefficient),powers:q.powers})));
 const valid=y=>y.every(z=>Number.isFinite(z)&&Math.abs(z)<=1e100);
 let y=task.initial.map(v),t=start;if(!valid(y))throw Error('初值超限。');
 const f=(t,y)=>{const x=[t,...y],z=terms.map(row=>row.reduce((s,q)=>s+q.powers.reduce((p,k,i)=>p*x[i]**k,q.c),0));if(!valid(z))throw Error('ODE 右端非有限或超限。');return z};
 const ax=(y,k,h)=>y.map((v,i)=>v+h*k[i]);
 const rk=(t,y,h)=>{const a=f(t,y),b=f(t+h/2,ax(y,a,h/2)),c=f(t+h/2,ax(y,b,h/2)),d=f(t+h,ax(y,c,h));return y.map((v,i)=>v+h*(a[i]+2*b[i]+2*c[i]+d[i])/6)};
 let step=(end-start)/16,attempts=0,accepted=0,rejected=0,maxEstimate=0;const points=[[t,...y]];
 try{while(t!==end&&attempts<max){
  attempts++;if(Math.abs(step)>Math.abs(end-t))step=end-t;
  if(t+step===t)break;
  const full=rk(t,y,step),half=rk(t+step/2,rk(t,y,step/2),step/2);
  if(!valid(full)||!valid(half))break;
  const err=Math.max(...half.map((z,i)=>Math.abs(z-full[i])/15/(1+Math.max(Math.abs(z),Math.abs(y[i])))));
  if(!Number.isFinite(err))break;
  if(err<=tol){y=half.map((z,i)=>z+(z-full[i])/15);if(!valid(y))break;t=step===end-t?end:t+step;accepted++;maxEstimate=Math.max(maxEstimate,err);points.push([t,...y]);}
  else rejected++;
  step*=Math.min(2,Math.max(.2,err===0?2:.9*(tol/err)**.2));
 }}catch(e){return {kind:'unresolved',reason:'右端或积分轨迹超出数值范围。',variables:vars.slice(1),points,accepted,rejected,scope:'浮点 RK4 步长加倍误差估计；不是严格误差界。'}}
 return {kind:t===end?'approximate-adaptive-ode':'unresolved',variables:vars.slice(1),points,final:y,accepted,rejected,attempts,maxLocalErrorEstimate:maxEstimate,tolerance:tol,scope:'浮点 RK4 步长加倍和 Richardson 修正；局部误差估计不是严格上界，不保证全局误差或解存在至终点。'};
}
export function visualSamples(task,h){
 const {rat,add,neg,mul,div,fmt,read,mvRead,mvEval}=h;
 const N=task.samples;if(!Number.isSafeInteger(N)||N<3||N>25)throw Error('网格采样3–25。');
 const vars=task.variables;if(!Array.isArray(vars)||vars.length!==2)throw Error('可视化须两个变量。');
 const range=(a,b)=>{const l=read(a),r=read(b);if(l[0]*r[1]>=r[0]*l[1])throw Error('采样上下界须递增。');return Array.from({length:N},(_,i)=>add(l,mul(add(r,neg(l)),rat(BigInt(i),BigInt(N-1)))))};
 if(!Array.isArray(task.lower)||task.lower.length!==2||!Array.isArray(task.upper)||task.upper.length!==2)throw Error('采样区间须二维。');
 const xs=range(task.lower[0],task.upper[0]),ys=range(task.lower[1],task.upper[1]),vector=task.op==='vector_field_samples';
 if(vector&&(!Array.isArray(task.components)||task.components.length!==2))throw Error('二维向量场须两个分量。');
 const terms=vector?task.components.map(terms=>mvRead({variables:vars,terms}).terms):[mvRead({variables:vars,terms:task.terms}).terms];
 const values=ys.map(y=>xs.map(x=>{const row=terms.map(t=>fmt(mvEval(t,[x,y])));return vector?row:row[0]}));
 return {kind:vector?'exact-vector-field-samples':'exact-surface-samples',variables:vars,x:xs.map(fmt),y:ys.map(fmt),values,scope:'网格点数值为精确有理值；三维投影、等高线或箭头显示为近似图形，不证明网格间性质。'};
}
export function exactIdentity(task,h){
 const {mvRead,mvWire,mvLatex,add,neg,zero}=h;
 const a=mvRead({variables:task.variables,terms:task.left}),b=mvRead({variables:task.variables,terms:task.right});
 const map=new Map();for(const [sign,terms] of [[1,a.terms],[-1,b.terms]])for(const t of terms){const key=t.powers.join(','),c=add(map.get(key)?.coefficient??zero(),sign===1?t.coefficient:neg(t.coefficient));map.set(key,{powers:t.powers,coefficient:c})}
 const residual=[...map.values()].filter(t=>t.coefficient[0]);residual.sort((a,b)=>{for(let i=0;i<a.powers.length;i++)if(a.powers[i]!==b.powers[i])return b.powers[i]-a.powers[i];return 0});
 return {kind:'exact-polynomial-identity',identical:!residual.length,residual:mvWire(residual),latex:mvLatex(residual,task.variables),certificate:{coefficientComparison:true},scope:'只核验输入多项式恒等式，不等于一般定理或不等式证明。'};
}
