import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const stationary=matrix=>calc({op:'markov_stationary',matrix}).result;
const entry=matrix=>calc({op:'markov_absorption',matrix}).result;
const transition=(matrix,initial,steps)=>calc({op:'markov_transition',matrix,initial,steps}).result;
const A=[['3/4','1/4'],['1/2','1/2']];
test('二状态不可约链平稳分布',()=>{const r=stationary(A);eq(r.stationaryExtremes[0].distribution,['2/3','1/3'],'pi');check(r.unique&&r.irreducible&&r.convergesForEveryInitial,'properties')});
test('两步概率与零步单位矩阵',()=>{eq(transition(A,['1','0'],2).distribution,['11/16','5/16'],'two');eq(transition(A,['1/3','2/3'],0).distribution,['1/3','2/3'],'zero')});
test('周期链唯一平稳但不保证收敛',()=>{const P=[['0','1'],['1','0']],r=stationary(P);eq(r.classes[0].period,2,'period');check(r.unique&&!r.convergesForEveryInitial,'periodic');eq(transition(P,['1','0'],31).distribution,['0','1'],'odd');eq(transition(P,['1','0'],32).distribution,['1','0'],'even')});
test('三周期与自环破周期',()=>{const P=[['0','1','0'],['0','0','1'],['1','0','0']];eq(stationary(P).classes[0].period,3,'cycle');P[2]=['1/2','0','1/2'];eq(stationary(P).classes[0].period,1,'aperiodic')});
test('多闭类、暂态与全部平稳分布',()=>{const P=[['1/2','1/4','1/4'],['0','1','0'],['0','0','1']],r=stationary(P),h=entry(P);eq(r.transientStates,[1],'transient');eq(r.stationaryExtremes.map(e=>e.distribution),[['0','1','0'],['0','0','1']],'extremes');check(!r.unique&&r.convergesForEveryInitial,'not unique');eq(h.entryProbabilities,[['1/2','1/2'],['1','0'],['0','1']],'entry');eq(h.expectedEntrySteps,['2','0','0'],'time')});
test('多状态闭类进入时间不是单状态命中时间',()=>{const P=[['0','1','0'],['0','0','1'],['0','1','0']],r=entry(P);eq(r.closedClasses,[{states:[2,3],closed:true,period:2}],'closed');eq(r.entryProbabilities,[['1'],['1'],['1']],'entry');eq(r.expectedEntrySteps,['1','0','0'],'time');check(!stationary(P).convergesForEveryInitial,'periodic closed')});
test('两个暂态状态的联立方程',()=>{const P=[['1/2','1/2','0'],['1/4','1/4','1/2'],['0','0','1']],r=entry(P);eq(r.expectedEntrySteps,['5','3','0'],'time')});
test('单位链与单状态链',()=>{const I=[['1','0'],['0','1']];eq(entry(I).expectedEntrySteps,['0','0'],'time');eq(stationary(I).stationaryExtremes.length,2,'extremes');eq(stationary([['1']]).stationaryExtremes[0].distribution,['1'],'singleton')});
test('非法随机矩阵及初始分布拒绝',()=>{for(const P of [[],Array(1),[['1/2']], [['-1','2'],['0','1']], [['1','0']],Array.from({length:9},()=>Array(9).fill('1/9')),[[,'1'],['0','1']]])rejects(()=>stationary(P),'matrix');for(const v of [[],['1/2','1/4'],Array(2)])rejects(()=>transition(A,v,2),'initial');for(const k of [-1,33,1.5,'2'])rejects(()=>transition(A,['1','0'],k),'steps');rejects(()=>calc({op:'markov_stationary',matrix:A,extra:1}),'extra')});
// Independent integer powers with common denominator 8; row multiplication,
// not production exponentiation by squaring.
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const equalFrac=(s,a,b,m)=>{const [u,v]=frac(s);check(u*b===a*v,m)};
const mm=(a,b)=>a.map(r=>b[0].map((_,j)=>r.reduce((s,v,k)=>s+v*b[k][j],0n)));
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let transitionCases=0,powerChecks=0,distributionChecks=0,stationaryCases=0,entryCases=0;
for(let i=0;i<80;i++){
 const n=1+i%8,k=i%9,weights=Array.from({length:n},()=>{const r=Array(n).fill(0n);for(let j=0;j<8;j++)r[next()%n]++;return r});
 const P=weights.map(r=>r.map(v=>v+'/8')),v=Array(n).fill(0n);for(let j=0;j<8;j++)v[next()%n]++;
 const result=transition(P,v.map(x=>x+'/8'),k);
 let M=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>r===c?1n:0n));
 for(let j=0;j<k;j++)M=mm(M,weights);
 const den=8n**BigInt(k),dist=mm([v],M)[0];
 M.forEach((r,j)=>r.forEach((x,l)=>{equalFrac(result.transitionPower[j][l],x,den,'power');powerChecks++}));
 dist.forEach((x,j)=>{equalFrac(result.distribution[j],x,8n*den,'distribution');distributionChecks++});transitionCases++;
 // Symmetric cycle random walks with self loops have uniform stationary distribution.
 const W=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>BigInt((r===c?2:0)+((r+1)%n===c?1:0)+((r+n-1)%n===c?1:0))));
 const st=stationary(W.map(r=>r.map(x=>x+'/4')));
 check(st.irreducible&&st.unique&&st.convergesForEveryInitial,'cycle properties');
 st.stationaryExtremes[0].distribution.forEach(x=>equalFrac(x,1n,BigInt(n),'uniform'));stationaryCases++;
 // Pure forward chain: holding probability 1/2 followed by deterministic next state,
 // ending with two absorbing choices of known weights.
 const m=3+i%6,Q=Array.from({length:m},()=>Array(m).fill('0'));
 for(let j=0;j<m-3;j++){Q[j][j]='1/2';Q[j][j+1]='1/2'}
 const u=BigInt(i%7+1),last=m-3;Q[last][last]='1/2';Q[last][m-2]=u+'/16';Q[last][m-1]=(8n-u)+'/16';
 Q[m-2][m-2]='1';Q[m-1][m-1]='1';
 const h=entry(Q);
 for(let j=0;j<=last;j++){equalFrac(h.entryProbabilities[j][0],u,8n,'entry left');equalFrac(h.entryProbabilities[j][1],8n-u,8n,'entry right');eq(h.expectedEntrySteps[j],String(2*(last-j+1)),'waiting time')}
 entryCases++;
}
console.log(JSON.stringify({fixed,transitionCases,powerChecks,distributionChecks,stationaryCases,entryCases}));

// Independent reachability by Floyd-Warshall and period by simple cycle enumeration.
function norm(a,b){let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const qa=([a,b],[c,d])=>norm(a*d+b*c,b*d),qm=([a,b],[c,d])=>norm(a*c,b*d),qe=([a,b],[c,d])=>a*d===b*c;
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a};
let graphCases=0,classChecks=0,stationaryChecks=0,entryChecks=0;
for(let i=0;i<96;i++){
 const n=1+i%8,ids=Array.from({length:n},(_,j)=>j),weights=ids.map(j=>{
  const r=Array(n).fill(0n),count=1+next()%4;
  for(let k=0;k<count;k++)r[next()%n]++;
  return r;
 });
 const den=weights.map(r=>r.reduce((s,v)=>s+v,0n)),P=weights.map((r,j)=>r.map(v=>v+'/'+den[j]));
 const reach=weights.map((r,j)=>r.map((v,k)=>v>0n||j===k));
 for(const k of ids)for(const j of ids)for(const l of ids)reach[j][l]||=reach[j][k]&&reach[k][l];
 const classes=[],seen=new Set();
 for(const j of ids)if(!seen.has(j)){
  const members=ids.filter(k=>reach[j][k]&&reach[k][j]);members.forEach(k=>seen.add(k));
  const closed=members.every(k=>ids.every(l=>!weights[k][l]||members.includes(l)));
  let period=0;
  // Enumerate simple directed cycles independently of distance-label gcd.
  for(const start of members){
   function visit(u,used,length){
    for(const v of members)if(weights[u][v]){
     if(v===start)period=gcd(period,length+1);
     else if(!used.has(v)){used.add(v);visit(v,used,length+1);used.delete(v)}
    }
   }
   visit(start,new Set([start]),0);
  }
  classes.push({states:members.map(k=>k+1),closed,period:period||null});
 }
 const r=stationary(P),h=entry(P),closed=classes.filter(c=>c.closed);
 eq(r.classes,classes,'independent communicating classes');classChecks+=classes.length;
 eq(h.closedClasses,closed,'closed classes');eq(r.unique,closed.length===1,'uniqueness');
 eq(r.convergesForEveryInitial,closed.every(c=>c.period===1),'convergence');
 const t=ids.filter(j=>!closed.some(c=>c.states.includes(j+1)));
 eq(r.transientStates,t.map(j=>j+1),'transient');
 const Q=P.map(row=>row.map(frac));
 r.stationaryExtremes.forEach((e,k)=>{
  const v=e.distribution.map(frac);
  eq(e.states,closed[k].states,'extreme support');
  check(qe(v.reduce(qa,[0n,1n]),[1n,1n]),'unit');
  ids.forEach(j=>{
   check((v[j][0]>0n)===e.states.includes(j+1),'positive support');
   check(qe(v.reduce((s,c,l)=>qa(s,qm(c,Q[l][j])),[0n,1n]),v[j]),'stationary equation');stationaryChecks++;
  });
 });
 const H=h.entryProbabilities.map(row=>row.map(frac)),T=h.expectedEntrySteps.map(frac);
 ids.forEach(j=>{
  check(qe(H[j].reduce(qa,[0n,1n]),[1n,1n]),'entry unit mass');
  closed.forEach((c,k)=>{
   const v=H[j][k];check(v[0]>=0n&&v[0]<=v[1],'entry range');
   if(!t.includes(j))check(qe(v,[c.states.includes(j+1)?1n:0n,1n]),'boundary');
   check(qe(Q[j].reduce((s,p,l)=>qa(s,qm(p,H[l][k])),[0n,1n]),v),'entry harmonic');entryChecks++;
  });
  if(t.includes(j))check(qe(T[j],Q[j].reduce((s,p,l)=>qa(s,qm(p,T[l])),[1n,1n])),'first entry time');
  else check(T[j][0]===0n,'closed time zero');
  entryChecks++;
 });
 graphCases++;
}
test('60位极小退出概率的精确等待时间',()=>{
 const d=BigInt('9'.repeat(60)),P=[[(d-1n)+'/'+d,'1/'+d],['0','1']];
 eq(entry(P).expectedEntrySteps,[String(d),'0'],'long waiting');
});
test('8状态确定性周期及32步转移',()=>{
 const n=8,P=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>j===(i+1)%n?'1':'0'));
 eq(stationary(P).classes[0].period,8,'period eight');
 eq(transition(P,['1',...Array(7).fill('0')],32).distribution,['1',...Array(7).fill('0')],'32 steps');
});
console.log(JSON.stringify({graphCases,classChecks,stationaryChecks,entryChecks}));
import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const tasks=[
 {tool:'exact',task:{op:'markov_transition',matrix:A,initial:['1','0'],steps:2}},
 {tool:'exact',task:{op:'markov_stationary',matrix:A}},
 {tool:'exact',task:{op:'markov_absorption',matrix:[['1/2','1/4','1/4'],['0','1','0'],['0','0','1']]}}
];
test('三类 Markov 任务授权及用户不计算意图',()=>{
 for(const {task} of tasks){
  const raw=JSON.stringify({tasks:[{tool:'exact',task}]});
  eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');
  rejects(()=>parseUnifiedPlan(raw,{}),'disabled');check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{op:task.op}}]}),{exact:true}),'missing');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:1}}]}),{exact:true}),'extra');
 }
 for(const prompt of ['求马尔可夫链平稳分布','吸收时间','Markov chain','stationary distribution'])check(needsMathTools(prompt),'intent');
 check(!needsMathTools('不要计算，只排版马尔可夫链'),'opt out');
});
const report=await runUnifiedMath({config:{},prompt:'计算 Markov 链转移概率、平稳分布和吸收时间',exact:true,request:async({messages})=>{check(messages[0].content.includes('markov_absorption'),'prompt');return JSON.stringify({tasks})}});
check(report.planning==='completed'&&report.records.length===3,'dispatch');
eq(report.records[0].result.distribution,['11/16','5/16'],'transition');
eq(report.records[1].result.stationaryExtremes[0].distribution,['2/3','1/3'],'stationary');
eq(report.records[2].result.expectedEntrySteps,['2','0','0'],'entry');
const failed=await runUnifiedMath({config:{},prompt:'求 Markov 链',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[0],task:{...tasks[0].task,initial:['1/4','1/4']}},tasks[1]]})});
check(failed.records[0].status==='failed'&&!Object.hasOwn(failed.records[0],'result'),'invalid mass');
eq(failed.records[1].result.stationaryExtremes[0].distribution,['2/3','1/3'],'subsequent');
console.log(JSON.stringify({totalFixed:fixed,dispatch:'passed',failureIsolation:'passed'}));
