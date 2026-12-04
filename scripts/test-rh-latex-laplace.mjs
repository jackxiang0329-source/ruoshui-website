import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const forward=terms=>calc({op:'laplace_exponential_polynomial',terms}).result;
const inverse=(numerator,denominator)=>calc({op:'inverse_laplace_rational',numerator,denominator});
const term=(lambda,coefficients)=>({lambda,coefficients});
test('常数及多项式变换',()=>{const r=forward([term('0',['1','2','3'])]);eq(r.numerator,['6','2','1'],'numerator');eq(r.denominator,['0','0','0','1'],'denominator');eq(r.regionOfConvergence,{realPartGreaterThan:'0'},'ROC')});
test('重复极点逆变换',()=>{const r=inverse(['1'],['4','-4','1']).result;eq(r.terms,[term('2',['0','1'])],'t exp 2t');check(r.certificate.reconstructionVerified,'certificate')});
test('两极点分解及收敛域',()=>{const r=inverse(['1'],['2','3','1']).result;eq(r.terms,[term('-2',['-1']),term('-1',['1'])],'partial fractions');eq(r.regionOfConvergence,{realPartGreaterThan:'-1'},'ROC')});
test('约分去除可消极点',()=>{const r=inverse(['-1','1'],['-2','1','1']).result;eq(r.terms,[term('-2',['1'])],'cancel');eq(r.denominator,['2','1'],'reduced');eq(r.regionOfConvergence,{realPartGreaterThan:'-2'},'ROC')});
test('合并重复指数及完全抵消',()=>{const r=forward([term('3',['1','2']),term('3',['-1','-2']),term('-1',['4'])]);eq(r.numerator,['4'],'num');eq(r.denominator,['1','1'],'den');eq(r.regionOfConvergence,{realPartGreaterThan:'-1'},'ROC');eq(forward([term('1',['2']),term('1',['-2'])]).regionOfConvergence,{allComplex:true},'zero')});
test('零函数与零分母',()=>{eq(forward([]).numerator,['0'],'zero');eq(inverse(['0'],['1','2']).result.terms,[],'zero inverse');rejects(()=>inverse(['0'],['0']),'zero denominator')});
test('非真分式与复极点明确未解决',()=>{for(const [n,d] of [[['1','1'],['1']],[['1'],['1','0','1']]]){const r=inverse(n,d);check(r.status==='unresolved'&&!Object.hasOwn(r.result,'terms'),'unresolved')}});
test('最高16重极点',()=>{const p=Array(16).fill('0');p[15]='1';const f=forward([term('0',p)]);eq(f.numerator,['1307674368000'],'15 factorial');eq(inverse(f.numerator,f.denominator).result.terms,[term('0',p)],'inverse')});
test('边界和参数校验',()=>{for(const terms of [Array(1),[term('1',Array(17).fill('1'))],[term('1',['1/0'])],Array(9).fill(term('1',['1'])),[{lambda:'0',coefficients:['1'],extra:1}]])rejects(()=>forward(terms),'invalid');rejects(()=>inverse(Array(18).fill('1'),['1']),'degree');rejects(()=>calc({op:'inverse_laplace_rational',numerator:['1'],denominator:['1','1'],extra:1}),'extra')});
// Independent exact transform evaluation at real s above all poles.
function norm(a,b){if(b<0n){a=-a;b=-b}let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return norm(BigInt(a),BigInt(b))};
const plus=([a,b],[c,d])=>norm(a*d+b*c,b*d),mul=([a,b],[c,d])=>norm(a*c,b*d),div=([a,b],[c,d])=>norm(a*d,b*c),same=([a,b],[c,d])=>a*d===b*c;
const evalP=(p,x)=>p.reduceRight((v,c)=>plus(mul(v,x),frac(c)),[0n,1n]);
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let cases=0,pointChecks=0;
for(let i=0;i<120;i++){
 const poles=['-2','-1/2','0','2/3','3'],terms=poles.slice(0,1+i%5).map(lambda=>{
  const c=Array.from({length:1+next()%3},()=>String(next()%11-5)+'/3');c[c.length-1]='1/3';return term(lambda,c)
 });
 const result=forward(terms),back=inverse(result.numerator,result.denominator).result;
 eq(back.terms,terms.map(t=>term(t.lambda,t.coefficients.map(s=>{const [a,b]=frac(s);return b===1n?String(a):a+'/'+b}))), 'round trip '+i);
 for(let j=0;j<8;j++){
  const x=[BigInt(5+j),1n];let expected=[0n,1n];
  for(const t of terms){const l=frac(t.lambda),d=plus(x,[-l[0],l[1]]);let f=1n,p=d;
   t.coefficients.forEach((c,k)=>{if(k)f*=BigInt(k);expected=plus(expected,div(mul(frac(c),[f,1n]),p));p=mul(p,d)});
  }
  check(same(div(evalP(result.numerator,x),evalP(result.denominator,x)),expected),'independent point '+i);pointChecks++;
 }
 cases++;
}
console.log(JSON.stringify({fixed,cases,pointChecks}));
