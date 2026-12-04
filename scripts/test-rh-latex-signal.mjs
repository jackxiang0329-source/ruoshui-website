import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const dft=samples=>calc({op:'dft_exact',samples}).result;
const idft=bins=>calc({op:'inverse_dft_exact',bins}).result;
const conv=(a,b,mode)=>calc({op:'discrete_convolution',a,b,mode}).result.samples;
const complex=(operator,a,b)=>calc({op:'complex_rational',operator,a,b}).result;
const freq=(numerator,denominator,omega)=>calc({op:'rational_frequency_response',numerator,denominator,omega}).result;
test('有理复数精确除法及模平方',()=>{const r=complex('divide',['1','2'],['3','-4']);eq([r.real,r.imaginary,r.modulusSquared],['-1/5','2/5','1/5'],'complex quotient');eq(r.conjugate,['-1/5','-2/5'],'conjugate');rejects(()=>complex('divide',['1','0'],['0','0']),'zero divisor')});
test('四点 DFT 与逆变换',()=>{const r=dft(['1','2','3','4']);eq(r.minimalPolynomial,['1','0','1'],'Phi4');eq(r.bins,[['10'],['-2','2'],['-2'],['-2','-2']],'bins');eq(r.powerSpectrum,[['100'],['8'],['4'],['8']],'power');eq(idft(r.bins).rationalSamples,['1','2','3','4'],'inverse');eq(r.frequencyEnergy,'120','Parseval')});
test('三点 DFT 的非高斯有理频点',()=>{const r=dft(['0','1','0']);eq(r.bins,[['1'],['-1','-1'],['0','1']],'Phi3');eq(r.powerSpectrum,[['1'],['1'],['1']],'power')});
test('任意分圆频点逆变换保留非有理时域值',()=>{const r=idft([['0'],['1'],['0']]);eq(r.values,[['1/3'],['0','1/3'],['-1/3','-1/3']],'inverse');eq(r.rationalSamples,null,'not all rational')});
test('单点、零信号和常数信号',()=>{eq(dft(['-2/3']).bins,[['-2/3']],'N1');eq(dft(Array(16).fill('0')).frequencyEnergy,'0','zero');const r=dft(Array(13).fill('1'));eq(r.bins,[['13'],...Array.from({length:12},()=>['0'])],'constant')});
test('线性卷积及循环卷积',()=>{eq(conv(['1','2','3'],['1','-1'],'linear'),['1','1','1','-3'],'linear');eq(conv(['1','2','3'],['1','-1','0'],'cyclic'),['-2','1','1'],'cyclic')});
test('一阶传递函数精确频率响应',()=>{const r=freq(['1'],['1','1'],'2');eq([r.real,r.imaginary,r.modulusSquared],['1/5','-2/5','1/5'],'H(2i)');const q=freq(['1'],['1','1'],'-2');eq(q.imaginary,'2/5','negative omega')});
test('频域极点与可消极点',()=>{eq(freq(['1'],['1','0','1'],'1').kind,'pole','pole');const r=freq(['1','0','1'],['1','0','1'],'1');eq([r.real,r.imaginary],['1','0'],'removable');rejects(()=>freq(['0'],['0'],'0'),'zero denominator')});
test('参数与资源边界',()=>{for(const x of [[],Array(1),Array(17).fill('1'),['1/0'],[1]])rejects(()=>dft(x),'samples');rejects(()=>idft([['1','1']]),'N1 degree');rejects(()=>idft([['1'],Array(1)]),'sparse');rejects(()=>conv(['1'],['1','2'],'cyclic'),'length');rejects(()=>conv(['1'],['1'],'other'),'mode');rejects(()=>complex('toString',['1','0'],['1','0']),'operator');rejects(()=>freq(['1'],['1'],'bad'),'omega');rejects(()=>calc({op:'dft_exact',samples:['1'],extra:1}),'extra')});
// Independent integer polynomial reference with explicit cyclotomic polynomials.
// All reference reductions below use integer long division, not rational engine helpers.
const phi=[null,[-1,1],[1,1],[1,1,1],[1,0,1],[1,1,1,1,1],[1,-1,1],Array(7).fill(1),[1,0,0,0,1],[1,0,0,1,0,0,1],[1,-1,1,-1,1],Array(11).fill(1),[1,0,-1,0,1],Array(13).fill(1),[1,-1,1,-1,1,-1,1],[1,-1,0,1,-1,1,0,-1,1],[1,0,0,0,0,0,0,0,1]].map(p=>p?.map(BigInt));
const trim=p=>{while(p.length>1&&!p.at(-1))p.pop();return p};
function reduce(p,n){const m=phi[n];p=p.slice();for(let k=p.length-1;k>=m.length-1;k--){const c=p[k],j=k-m.length+1;for(let l=0;l<m.length;l++)p[j+l]-=c*m[l]}return trim(p.slice(0,m.length-1))}
function product(a,b,n){const p=Array(a.length+b.length-1).fill(0n);for(let j=0;j<a.length;j++)for(let k=0;k<b.length;k++)p[j+k]+=a[j]*b[k];return reduce(p,n)}
const mod=(j,n)=>(j%n+n)%n;
function spectrum(a){const n=a.length;return a.map((_,k)=>{const p=Array(n).fill(0n);a.forEach((v,j)=>p[mod(-j*k,n)]+=v);return reduce(p,n)})}
function compare(p,q,den,m){check(p.length===q.length,m+' length');p.forEach((v,i)=>{const [a,b='1']=v.split('/');check(BigInt(a)*den===q[i]*BigInt(b),m)})}
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let cases=0,binChecks=0,powerChecks=0,inverseChecks=0,convolutionChecks=0,frequencyChecks=0;
for(let n=1;n<=16;n++)for(let t=0;t<4;t++){
 const a=Array.from({length:n},()=>BigInt(next()%15-7)),b=Array.from({length:n},()=>BigInt(next()%9-4)),samples=a.map(v=>v+'/7'),other=b.map(v=>v+'/3');
 const r=dft(samples),p=spectrum(a),q=spectrum(b);
 eq(r.minimalPolynomial,phi[n].map(String),'Phi'+n);
 p.forEach((v,k)=>{compare(r.bins[k],v,7n,'independent DFT');binChecks++;
  const conj=Array(n).fill(0n);v.forEach((c,j)=>conj[mod(-j,n)]+=c);
  compare(r.powerSpectrum[k],product(v,reduce(conj,n),n),49n,'independent power');powerChecks++;
 });
 compare(idft(r.bins).rationalSamples,a,7n,'roundtrip');inverseChecks++;
 const c=Array.from({length:n},(_,k)=>a.reduce((s,v,j)=>s+v*b[mod(k-j,n)],0n)),got=conv(samples,other,'cyclic');
 compare(got,c,21n,'independent convolution');convolutionChecks++;
 spectrum(c).forEach((v,k)=>{eq(v.map(String),product(p[k],q[k],n).map(String),'independent convolution theorem');frequencyChecks++});
 const transformed=dft(got);transformed.bins.forEach((v,k)=>compare(v,product(p[k],q[k],n),21n,'production convolution theorem'));
 cases++;
}
console.log(JSON.stringify({fixed,cases,binChecks,powerChecks,inverseChecks,convolutionChecks,frequencyChecks}));

// Independent complex arithmetic checks by integer cross-products.
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const qa=([a,b],[c,d])=>[a*d+b*c,b*d],qm=([a,b],[c,d])=>[a*c,b*d],qn=([a,b])=>[-a,b],qe=([a,b],[c,d])=>a*d===b*c;
const sameComplex=(r,z)=>qe(frac(r.real),z[0])&&qe(frac(r.imaginary),z[1]);
let complexChecks=0,responseChecks=0;
for(let j=0;j<96;j++){
 const a=[String(next()%101-50)+'/7',String(next()%101-50)+'/11'],b=[String(1+next()%53)+'/13',String(next()%61-30)+'/17'];
 const [x,y]=a.map(frac),[u,v]=b.map(frac);
 const expectedByOp={add:[qa(x,u),qa(y,v)],subtract:[qa(x,qn(u)),qa(y,qn(v))],multiply:[qa(qm(x,u),qn(qm(y,v))),qa(qm(x,v),qm(y,u))]};
 for(const [op,expected] of Object.entries(expectedByOp)){
  const r=complex(op,a,b);check(sameComplex(r,expected),'complex '+op);
  check(qe(frac(r.modulusSquared),qa(qm(expected[0],expected[0]),qm(expected[1],expected[1]))),'modulus squared');complexChecks++;
 }
 const q=complex('divide',a,b),r=frac(q.real),t=frac(q.imaginary);
 check(qe(qa(qm(r,u),qn(qm(t,v))),x)&&qe(qa(qm(r,v),qm(t,u)),y),'independent division certificate');complexChecks++;
 const numerator=Array.from({length:1+j%7},()=>String(next()%13-6)+'/3');
 const denominator=['1',...Array.from({length:j%6},()=>String(next()%9-4)+'/5')];
 const omega=String(next()%11-5)+'/7',w=frac(omega);
 const evalRef=p=>{let re=[0n,1n],im=[0n,1n];p.forEach((c,k)=>{const a=qm(frac(c),[w[0]**BigInt(k),w[1]**BigInt(k)]);if(k%2===0)re=qa(re,k%4===0?a:qn(a));else im=qa(im,k%4===1?a:qn(a))});return [re,im]};
 const [ar,ai]=evalRef(numerator),[br,bi]=evalRef(denominator);
 if(!br[0]&&!bi[0])continue;
 const h=freq(numerator,denominator,omega),hr=frac(h.real),hi=frac(h.imaginary);
 check(qe(qa(qm(hr,br),qn(qm(hi,bi))),ar)&&qe(qa(qm(hr,bi),qm(hi,br)),ai),'independent H(iw) certificate');
 check(qe(frac(h.modulusSquared),qa(qm(hr,hr),qm(hi,hi))),'frequency power');responseChecks++;
}
test('60位有理数及不同分母的复数乘法',()=>{
 const a='9'.repeat(60),r=complex('multiply',[a,'1/3'],['2','-1/7']);
 check(qe(frac(r.real),[42n*BigInt(a)+1n,21n]),'large real');
 check(qe(frac(r.imaginary),[14n-3n*BigInt(a),21n]),'large imag');
});
test('16点非有理逆频谱的精确往返',()=>{
 const bins=Array.from({length:16},(_,i)=>['1/3',String(i-8)+'/7','2/11']);
 const r=idft(bins);check(r.certificate.roundTripVerified,'certificate');check(r.rationalSamples===null,'non-rational');eq(r.minimalPolynomial,phi[16].map(String),'Phi16');
});
console.log(JSON.stringify({complexChecks,responseChecks}));
import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const tasks=[
 {tool:'exact',task:{op:'complex_rational',operator:'divide',a:['1','2'],b:['3','-4']}},
 {tool:'exact',task:{op:'dft_exact',samples:['1','2','3','4']}},
 {tool:'exact',task:{op:'inverse_dft_exact',bins:[['10'],['-2','2'],['-2'],['-2','-2']]}},
 {tool:'exact',task:{op:'discrete_convolution',a:['1','2','3'],b:['1','-1'],mode:'linear'}},
 {tool:'exact',task:{op:'rational_frequency_response',numerator:['1'],denominator:['1','1'],omega:'2'}}
];
test('频域计算授权、缺失参数和用户不计算意图',()=>{
 for(const {task} of tasks){
  const raw=JSON.stringify({tasks:[{tool:'exact',task}]});
  eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');
  rejects(()=>parseUnifiedPlan(raw,{}),'disabled');
  check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{op:task.op}}]}),{exact:true}),'missing');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:1}}]}),{exact:true}),'extra');
 }
 for(const prompt of ['求离散傅里叶变换','计算频率响应','DFT','IDFT','convolution','complex arithmetic'])check(needsMathTools(prompt),'intent '+prompt);
 check(!needsMathTools('不要计算，只排版 Fourier 变换'),'opt out');
});
let calls=0;
const report=await runUnifiedMath({config:{},prompt:'求精确频谱、逆变换、卷积与频率响应',exact:true,request:async({messages})=>{calls++;check(messages[0].content.includes('inverse_dft_exact'),'prompt');return JSON.stringify({tasks})}});
check(calls===1&&report.planning==='completed'&&report.records.length===5,'dispatch');
eq(report.records[0].result.real,'-1/5','complex');
check(report.records[1].result.certificate.parsevalVerified,'parseval');
eq(report.records[2].result.rationalSamples,['1','2','3','4'],'inverse');
eq(report.records[3].result.samples,['1','1','1','-3'],'convolution');
eq(report.records[4].result.modulusSquared,'1/5','frequency response');
const failed=await runUnifiedMath({config:{},prompt:'计算傅里叶变换与频域极点',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[1],task:{...tasks[1].task,samples:Array(17).fill('1')}},{...tasks[4],task:{...tasks[4].task,denominator:['1','0','1'],omega:'1'}},tasks[2]]})});
check(failed.records[0].status==='failed'&&!Object.hasOwn(failed.records[0],'result'),'failed input');
check(failed.records[1].result.kind==='pole'&&!Object.hasOwn(failed.records[1].result,'real'),'pole no fake finite response');
eq(failed.records[2].result.rationalSamples,['1','2','3','4'],'subsequent task');
console.log(JSON.stringify({totalFixed:fixed,dispatch:'passed',failureIsolation:'passed'}));
