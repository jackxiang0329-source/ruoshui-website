import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const term=(coefficient,powers)=>({coefficient,powers}),variables=['x','y'],p=[term('1',[3,2]),term('2',[1,1])];
const run=(op,terms,extra={},vars=variables)=>calc({op,variables:vars,terms,...extra}).result;
const partial=(terms,orders,vars)=>run('multivariate_partial',terms,{orders},vars);
const taylor=(terms,center,order,vars)=>run('multivariate_taylor',terms,{center,order},vars);
const directional=(terms,point,direction,order,vars)=>run('multivariate_directional',terms,{point,direction,order},vars);
test('混合高阶偏导',()=>{eq(partial(p,[2,1]).terms,[term('12',[1,1])],'partial');eq(partial(p,[0,0]).terms,p,'zero order');eq(partial(p,[4,0]).terms,[],'zero derivative')});
test('非零中心二次 Taylor',()=>{const r=taylor([term('1',[2,0]),term('1',[1,1])],['1','2'],2);eq(r.terms,[term('1',[2,0]),term('1',[1,1]),term('4',[1,0]),term('1',[0,1]),term('3',[0,0])],'centered');check(r.complete,'complete')});
test('总次数截断与中心分数',()=>{const r=taylor([term('1',[2,1])],['1/2','2'],1);eq(r.terms,[term('2',[1,0]),term('1/4',[0,1]),term('1/2',[0,0])],'linear');check(!r.complete&&r.kind==='taylor-truncation','incomplete')});
test('方向导数不自动单位化',()=>{const r=directional([term('1',[2,0]),term('1',[0,2])],['1','2'],['3','4'],2);eq(r.lineTaylorCoefficients,['5','22','25'],'line');eq(r.value,'50','second derivative')});
test('高阶方向与零方向',()=>{eq(directional(p,['1','2'],['0','0'],4).value,'0','zero direction');eq(directional(p,['1','2'],['3','4'],0).value,'8','order zero');eq(directional(p,['1','2'],['1','1'],6).value,'0','above degree')});
test('零函数及最高12次',()=>{check(taylor([],['0','0'],0).complete,'zero');eq(partial([term('1',[12,0])],[12,0]).latex,'479001600','factorial');eq(directional([term('1',[12,0])],['0','0'],['1','0'],12).value,'479001600','direction')});
test('四元完整展开及同类项抵消',()=>{const vars=['x','y','z','t'],r=taylor([term('1',[3,3,3,3])],['1','1','1','1'],12,vars);eq(r.terms.length,256,'term count');check(r.complete,'full');eq(taylor([term('1',[1,1]),term('-1',[1,1])],['1','1'],2).terms,[],'cancel')});
test('参数与资源边界',()=>{for(const o of [-1,13,1.2,'2']){rejects(()=>taylor(p,['0','0'],o),'order');rejects(()=>directional(p,['0','0'],['1','0'],o),'order')}for(const o of [[12,1],[1],Array(2),[-1,0]])rejects(()=>partial(p,o),'partial orders');rejects(()=>taylor(p,['0'],2),'center');rejects(()=>directional(p,['0','0'],['1','1/0'],2),'direction');rejects(()=>calc({op:'multivariate_partial',variables,terms:p,orders:[1,1],extra:1}),'extra')});
// Independent exact fraction oracle based on falling factorial derivative at a point.
function norm(a,b){if(b<0n){a=-a;b=-b}let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return norm(BigInt(a),BigInt(b))};
const plus=([a,b],[c,d])=>norm(a*d+b*c,b*d),mul=([a,b],[c,d])=>norm(a*c,b*d),same=([a,b],[c,d])=>a*d===b*c;
const pow=([a,b],k)=>[a**BigInt(k),b**BigInt(k)],fact=k=>{let v=1n;for(let j=2;j<=k;j++)v*=BigInt(j);return v};
function direct(terms,point,orders){
 let sum=[0n,1n];
 for(const t of terms){
  let c=frac(t.coefficient);
  for(let j=0;j<orders.length;j++){
   const e=t.powers[j],k=orders[j];if(k>e){c=[0n,1n];break}
   for(let l=0;l<k;l++)c=mul(c,[BigInt(e-l),1n]);
   c=mul(c,pow(point[j],e-k));
  }
  sum=plus(sum,c);
 }
 return sum;
}
function multiIndices(n,k){const out=[];function visit(prefix,left){if(prefix.length===n){out.push(prefix);return}for(let j=0;j<=left;j++)visit([...prefix,j],left-j)}visit([],k);return out}
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let cases=0,taylorChecks=0,partialChecks=0,directionChecks=0,reconstructionChecks=0;
for(let i=0;i<72;i++){
 const n=2+i%3,vars=['x','y','z','t'].slice(0,n),terms=Array.from({length:1+i%10},()=>term(String(next()%13-6)+'/3',vars.map(()=>next()%3)));
 const center=vars.map(()=>String(next()%7-3)+'/2'),point=center.map(frac),dir=vars.map(()=>String(next()%7-3)+'/3'),v=dir.map(frac),order=i%7,r=taylor(terms,center,order,vars);
 const z=vars.map(()=>0),map=new Map(r.terms.map(t=>[t.powers.join(','),frac(t.coefficient)]));
 const indices=multiIndices(n,order),line=Array.from({length:order+1},()=>[0n,1n]);
 for(const a of indices){
  const d=direct(terms,point,a),fac=a.reduce((s,k)=>s*fact(k),1n),coefficient=mul(d,[1n,fac]);
  check(same(map.get(a.join(','))??[0n,1n],coefficient),'Taylor multi-index '+i);taylorChecks++;
  const degree=a.reduce((s,k)=>s+k,0);
  line[degree]=plus(line[degree],a.reduce((s,k,j)=>mul(s,pow(v[j],k)),coefficient));
 }
 const orders=vars.map(()=>next()%3),d=partial(terms,orders,vars);
 check(same(direct(d.terms,point,z),direct(terms,point,orders)),'partial '+i);partialChecks++;
 const q=directional(terms,center,dir,order,vars);
 q.lineTaylorCoefficients.forEach((c,k)=>{check(same(frac(c),line[k]),'direction coefficient '+i);directionChecks++});
 check(same(frac(q.value),mul(line[order],[fact(order),1n])),'direction derivative '+i);directionChecks++;
 const full=taylor(terms,center,12,vars);
 const shift=vars.map(()=>frac(String(next()%5-2)+'/3')),target=point.map((v,j)=>plus(v,shift[j]));
 check(full.complete&&same(direct(full.terms,shift,z),direct(terms,target,z)),'full identity '+i);reconstructionChecks++;cases++;
}
console.log(JSON.stringify({fixed,cases,taylorChecks,partialChecks,directionChecks,reconstructionChecks}));
