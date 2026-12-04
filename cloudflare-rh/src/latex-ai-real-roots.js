// Exact bounded Sturm root counting and isolation.
export function realRoots(task,coefficients,internal=false){
 const abs=x=>x<0n?-x:x;
 const gcd=(a,b)=>{a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a};
 const guard=x=>{if(abs(x).toString().length>4096)throw Error('实根精确计算中间整数超限。');return x};
 const rational=s=>{if(typeof s!=='string'||!(internal?/^[-+]?\d{1,4096}(?:\/[-+]?\d{1,4096})?$/:/^[-+]?\d{1,60}(?:\/[-+]?\d{1,60})?$/).test(s.trim()))throw Error('实根参数须为有理数字符串，输入每部分最多60位，内部派生值另受资源上限约束。');let [a,b='1']=s.trim().split('/').map(BigInt);b=BigInt(b);if(!b)throw Error('分母不能为零。');if(b<0n){a=-a;b=-b}const g=gcd(a,b);return [a/g,b/g]};
 const reduce=(a,b)=>{const g=gcd(a,b);return [a/g,b/g]};
 const fmt=([a,b])=>{const [n,d]=reduce(a,b);return d===1n?String(n):n+'/'+d};
 const trim=p=>{while(p.length&&p.at(-1)===0n)p.pop();return p};
 const primitive=p=>{p=trim(p);if(!p.length)return p;const g=p.reduce(gcd,0n);return p.map(x=>guard(x/g))};
 const der=p=>p.slice(1).map((x,i)=>x*BigInt(i+1));
 // Each pseudo-division step multiplies the current remainder by a positive scalar.
 const rem=(a,b)=>{if(!b.length)throw Error('零除式。');let r=a.slice(),q=b.at(-1)<0n?b.map(x=>-x):b;
  while(r.length>=q.length&&r.length){const k=r.length-q.length,c=r.at(-1),lc=q.at(-1);r=r.map(x=>guard(x*lc));for(let j=0;j<q.length;j++)r[k+j]=guard(r[k+j]-c*q[j]);r=primitive(r)}return r};
 const pgcd=(a,b)=>{while(b.length)[a,b]=[b,rem(a,b)];return a.at(-1)<0n?a.map(x=>-x):a};
 const quotient=(a,b)=>{const r=a.slice(),q=Array(Math.max(0,a.length-b.length+1)).fill(0n);while(r.length>=b.length&&r.length){const k=r.length-b.length,lc=b.at(-1);if(r.at(-1)%lc)throw Error('本原整除复核失败。');const c=r.at(-1)/lc;q[k]=c;for(let j=0;j<b.length;j++)r[k+j]=guard(r[k+j]-c*b[j]);trim(r)}if(r.length)throw Error('平方自由分解复核失败。');return primitive(q)};
 const sturm=p=>{const seq=[p];let b=primitive(der(p));if(!b.length)return seq;seq.push(b);while(true){const r=rem(seq.at(-2),seq.at(-1));if(!r.length)break;seq.push(r.map(x=>-x))}return seq};
 const sign=(p,[n,d])=>{let v=p.at(-1),power=1n;for(let i=p.length-2;i>=0;i--){power=guard(power*d);v=guard(v*n+p[i]*power)}return v<0n?-1:v>0n?1:0};
 const variation=(seq,x)=>{let last=0,count=0;for(const p of seq){const s=sign(p,x);if(s){if(last&&s!==last)count++;last=s}}return count};
 if(!Array.isArray(coefficients)||!coefficients.length||coefficients.length>17)throw Error('实根计算最高16次。');
 const coeff=Array.from(coefficients,rational);let D=1n;for(const [,d] of coeff)D=guard(D/gcd(D,d)*d);
 const original=primitive(coeff.map(([n,d])=>guard(n*(D/d))));
 if(!original.length)throw Error('零多项式有无穷多个实根，不适用有限隔离。');
 const levels=[];let p=original;
 // gcd(p,p') retains every root with multiplicity decreased by one.
 while(p.length>1){const g=pgcd(p,primitive(der(p))),sf=quotient(p,g),seq=sturm(sf);if(seq.at(-1).length!==1)throw Error('平方自由 Sturm 序列复核失败。');levels.push({sf,seq});p=g}
 const counts=(a,b,includeLeft=false)=>levels.map(({sf,seq})=>{const k=variation(seq,a)-variation(seq,b)+(includeLeft&&sign(sf,a)===0?1:0);if(k<0||k>sf.length-1)throw Error('Sturm 计数复核失败。');return k});
 const sum=v=>v.reduce((a,b)=>a+b,0);
 const degree=original.length-1,scope='有理系数非零多项式；Sturm 计数按不同实根，重数由逐层 gcd 复核；隔离区间采用左开右闭，单点为精确有理根。';
 if(task.op==='polynomial_real_root_count'){
  const a=rational(task.lower),b=rational(task.upper);
  if(a[0]*b[1]>b[0]*a[1])throw Error('实根计数下限不得超过上限。');
  const c=counts(a,b,true);
  return {kind:'exact-real-root-count',degree,interval:{lower:fmt(a),upper:fmt(b),leftClosed:true,rightClosed:true},distinctRoots:c[0]??0,rootsWithMultiplicity:sum(c),leftEndpointRoot:levels.length>0&&sign(levels[0].sf,a)===0,rightEndpointRoot:levels.length>0&&sign(levels[0].sf,b)===0,certificate:{sturmVerified:true,multiplicityLayers:c},scope};
 }
 if(task.op!=='polynomial_real_root_isolation')throw Error('未知实根操作。');
 const bits=task.bits;if(!Number.isSafeInteger(bits)||bits<1||bits>32)throw Error('隔离精度须为1至32位。');
 const leading=abs(original.at(-1)),B=original.slice(0,-1).reduce((m,x)=>{const q=(abs(x)+leading-1n)/leading;return q>m?q:m},0n)+2n;
 const a=[-B,1n],b=[B,1n],total=counts(a,b),roots=[],unresolved=[];let nodes=0;
 const tolerance=2n**BigInt(bits),stack=total[0]?[{a,b,c:total,depth:0}]:[];
 const record=({a,b,c})=>({lower:fmt(a),upper:fmt(b),leftClosed:false,rightClosed:true,distinctRoots:c[0],rootsWithMultiplicity:sum(c),width:fmt(reduce(b[0]*a[1]-a[0]*b[1],a[1]*b[1]))});
 while(stack.length){const row=stack.pop(),{a,b,c,depth}=row;nodes++;
  if(c[0]===1&&sign(levels[0].sf,b)===0){roots.push({lower:fmt(b),upper:fmt(b),leftClosed:true,rightClosed:true,distinctRoots:1,rootsWithMultiplicity:sum(c),width:'0',exact:true});continue}
  if(c[0]===1&&(b[0]*a[1]-a[0]*b[1])*tolerance<=a[1]*b[1]){roots.push({...record(row),exact:false});continue}
  if(depth>=256||nodes>=4096){unresolved.push(record(row));continue}
  const mid=reduce(a[0]*b[1]+b[0]*a[1],2n*a[1]*b[1]),l=counts(a,mid),r=counts(mid,b);
  if(c.some((v,i)=>l[i]+r[i]!==v))throw Error('实根分割守恒复核失败。');
  if(r[0])stack.push({a:mid,b,c:r,depth:depth+1});if(l[0])stack.push({a,b:mid,c:l,depth:depth+1});
 }
 if(roots.length+unresolved.reduce((n,r)=>n+r.distinctRoots,0)!==(total[0]??0)||[...roots,...unresolved].reduce((n,r)=>n+r.rootsWithMultiplicity,0)!==sum(total))throw Error('全局实根计数守恒复核失败。');
 return {kind:unresolved.length?'unresolved':'exact-real-root-isolation',degree,bits,rootBound:fmt([B,1n]),distinctRoots:total[0]??0,rootsWithMultiplicity:sum(total),nonRealRootsWithMultiplicity:degree-sum(total),roots,unresolved,certificate:{sturmVerified:true,rootCountConserved:true,complete:!unresolved.length,visitedNodes:nodes},scope:scope+' 目标宽度不超过2^(-bits)；资源上限导致未完成时保留根簇的精确计数，不宣称全部隔离。'};
}
