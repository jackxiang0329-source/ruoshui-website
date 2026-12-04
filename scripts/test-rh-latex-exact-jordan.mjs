import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let failed=false;try{fn()}catch{failed=true}check(failed,m)};
let fixed=0;
const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const eig=(matrix,eigenvalue)=>calculateExact({op:'eigenspace',matrix,eigenvalue}).result;
const jordan=(matrix,eigenvalues)=>calculateExact({op:'jordan_rational',matrix,eigenvalues}).result;
const A=[['2','1','0'],['0','2','0'],['0','0','3']];
test('普通及广义特征空间、重数和核过滤',()=>{const r=eig(A,'2');eq(r.eigenspaceBasis,[['1','0','0']],'basis');eq(r.generalizedEigenspaceBasis,[['1','0','0'],['0','1','0']],'generalized');eq(r.blockSizes,[2],'blocks');eq(r.kernelDimensions,[1,2,2],'nullity');check(r.algebraicMultiplicity===2&&r.geometricMultiplicity===1,'multiplicity')});
test('非特征值明确返回零空间',()=>{const r=eig(A,'4');check(r.kind==='not-eigenvalue'&&r.algebraicMultiplicity===0&&r.geometricMultiplicity===0,'non eigen');eq(r.blockSizes,[],'blocks')});
test('重复标量特征值和零矩阵',()=>{eq(eig([['0','0'],['0','0']],'0').blockSizes,[1,1],'scalar');check(jordan([['0','0'],['0','0']],['0']).diagonalizable,'diagonalizable')});
test('可分解但不可对角化的矩阵',()=>{const r=jordan(A,['3','2']);check(!r.diagonalizable&&r.rankP===3,'rank');eq(r.blocks,[{eigenvalue:'3',size:1,startColumn:1},{eigenvalue:'2',size:2,startColumn:2}],'ordered blocks')});
test('只覆盖部分特征值不能宣称完整分解',()=>{rejects(()=>jordan(A,['2']),'incomplete');rejects(()=>jordan(A,['2','3','4']),'extra non eigen');rejects(()=>jordan(A,['2','4/2','3']),'duplicate')});
test('不可在有理数域分裂的矩阵不返回伪造 Jordan 结果',()=>rejects(()=>jordan([['0','-1'],['1','0']],['0']),'complex eigenvalues unsupported'));
test('有理特征值和非单位超对角线',()=>{const r=jordan([['1/2','2/3'],['0','1/2']],['1/2']);eq(r.J,[['1/2','1'],['0','1/2']],'J');eq(r.blocks.map(b=>b.size),[2],'blocks')});
test('八阶幂零 Jordan 链',()=>{const N=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>j===i+1?'1':'0'));eq(eig(N,'0').kernelDimensions,[1,2,3,4,5,6,7,8],'kernel');eq(jordan(N,['0']).J,N,'J')});
test('资源和参数边界',()=>{for(const m of [[],[['1','2']],Array.from({length:9},()=>Array(9).fill('0')),[[,'1'],['0','1']]])rejects(()=>eig(m,'1'),'matrix');for(const v of [1,'sqrt(2)','1/0','1'.repeat(61)])rejects(()=>eig(A,v),'value');for(const l of [[],Array(1),['1','2','3','4']])rejects(()=>jordan(A,l),'list');rejects(()=>calculateExact({op:'eigenspace',matrix:A,eigenvalue:'2',extra:1}),'extra')});
test('任务授权及用户不计算意图',()=>{for(const task of [{op:'eigenspace',matrix:A,eigenvalue:'2'},{op:'jordan_rational',matrix:A,eigenvalues:['2','3']}]){const raw=JSON.stringify({tasks:[{tool:'exact',task}]});eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');rejects(()=>parseUnifiedPlan(raw,{}),'disabled');check(EXACT_PLAN_PROMPT.includes(task.op),'prompt')}check(needsMathTools('求广义特征空间')&&needsMathTools('Jordan form')&&needsMathTools('若尔当标准形'),'intent');check(!needsMathTools('不要计算，只排版 Jordan 标准形'),'opt out')});
// Independent integer Jordan fixtures hidden by elementary similarity transforms.
// Exact reference checks use integer cross-products, not the production rational helpers.
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const plus=([a,b],[c,d])=>[a*d+b*c,b*d],times=([a,b],[c,d])=>[a*c,b*d];
const same=([a,b],[c,d])=>a*d===b*c;
const mm=(a,b)=>a.map(r=>b[0].map((_,j)=>r.reduce((s,v,k)=>plus(s,times(v,b[k][j])),[0n,1n])));
const asFrac=a=>a.map(r=>r.map(frac));
const matrixEqual=(a,b)=>a.every((r,i)=>r.every((v,j)=>same(v,b[i][j])));
function rank(a){a=a.map(r=>r.map(v=>v.slice()));let row=0;for(let j=0;j<a[0].length&&row<a.length;j++){const k=a.findIndex((r,i)=>i>=row&&r[j][0]!==0n);if(k<0)continue;[a[row],a[k]]=[a[k],a[row]];for(let i=row+1;i<a.length;i++)if(a[i][j][0]){const t=a[i][j],p=a[row][j];a[i]=a[i].map((v,l)=>plus(times(p,v),times([-t[0],t[1]],a[row][l])))}row++}return row}
let state=1204;const next=()=>state=(Math.imul(state,1664525)+1013904223)>>>0;
let matrices=0,spectra=0,basisChecks=0,similarities=0;
for(let k=0;k<80;k++){
 const n=1+k%8,blocks=[];let offset=0;
 while(offset<n){const size=1+next()%Math.min(4,n-offset),lambda=[-2,0,3][next()%3];blocks.push({lambda,size,offset});offset+=size}
 const M=Array.from({length:n},()=>Array(n).fill(0n));
 for(const b of blocks)for(let j=0;j<b.size;j++){M[b.offset+j][b.offset+j]=BigInt(b.lambda);if(j+1<b.size)M[b.offset+j][b.offset+j+1]=1n}
 for(let s=0;s<2*n+3&&n>1;s++){const i=next()%n,j=(i+1+next()%(n-1))%n,t=BigInt(next()%5-2);for(let l=0;l<n;l++)M[i][l]+=t*M[j][l];for(let l=0;l<n;l++)M[l][j]-=t*M[l][i]}
 const matrix=M.map(r=>r.map(String)),values=[...new Set(blocks.map(b=>String(b.lambda)))],r=jordan(matrix,values);
 const P=asFrac(r.P),J=asFrac(r.J),X=asFrac(matrix);
 check(matrixEqual(mm(X,P),mm(P,J)),'independent AP=PJ '+k);check(rank(P)===n,'independent rank '+k);similarities+=2;
 for(const l of values){
  const expected=blocks.filter(b=>String(b.lambda)===l).map(b=>b.size).sort((a,b)=>b-a),e=eig(matrix,l);
  eq(e.blockSizes,expected,'independent block sizes');eq(r.blocks.filter(b=>b.eigenvalue===l).map(b=>b.size),expected,'decomposition blocks');
  check(e.algebraicMultiplicity===expected.reduce((s,v)=>s+v,0)&&e.geometricMultiplicity===expected.length,'multiplicities');
  for(let j=0;j<e.kernelDimensions.length;j++)check(e.kernelDimensions[j]===expected.reduce((s,v)=>s+Math.min(v,j+1),0),'kernel dim');
  const N=M.map((row,i)=>row.map((v,j)=>[v-(i===j?BigInt(l):0n),1n]));
  for(const [basis,power] of [[e.eigenspaceBasis,1],[e.generalizedEigenspaceBasis,expected[0]]]){
   const B=asFrac(basis);check(rank(B)===B.length,'basis independent');
   for(const v of B){let w=v.map(x=>[x]);for(let i=0;i<power;i++)w=mm(N,w);check(w.every(row=>row[0][0]===0n),'kernel vector');basisChecks++}
  }
  spectra++;
 }
 matrices++;
}
console.log(JSON.stringify({fixed,matrices,spectra,basisChecks,similarities}));
const tasks=[{tool:'exact',task:{op:'eigenspace',matrix:A,eigenvalue:'2'}},{tool:'exact',task:{op:'jordan_rational',matrix:A,eigenvalues:['2','3']}}];
const report=await runUnifiedMath({config:{},prompt:'求广义特征空间及 Jordan 标准形',exact:true,request:async()=>JSON.stringify({tasks})});
check(report.planning==='completed'&&report.records.length===2&&report.records[1].result.rankP===3,'routing');
const failed=await runUnifiedMath({config:{},prompt:'Jordan 分解',exact:true,request:async()=>JSON.stringify({tasks:[{tool:'exact',task:{op:'jordan_rational',matrix:A,eigenvalues:['2']}},tasks[0]]})});
check(failed.records[0].status==='failed'&&!Object.hasOwn(failed.records[0],'result')&&failed.records[1].result.geometricMultiplicity===1,'failure isolation');
console.log('Jordan routing and failure isolation passed.');

// SymPy 1.14.0 exact references: rational elementary similarity transforms
// of Jordan blocks, seed 1204; jordan_form(), eigenvects() and rank of powers.
const rationalOracle=[
 {
  "matrix": [
   [
    "29/40",
    "1/400"
   ],
   [
    "-49/36",
    "73/120"
   ]
  ],
  "eigen": [
   {
    "value": "2/3",
    "algebraic": 2,
    "geometric": 1,
    "dims": [
     1,
     2
    ]
   }
  ],
  "blocks": [
   {
    "value": "2/3",
    "size": 2
   }
  ]
 },
 {
  "matrix": [
   [
    "563/750",
    "49/25",
    "-371/250"
   ],
   [
    "3/50",
    "31/15",
    "-53/50"
   ],
   [
    "21/250",
    "49/25",
    "-613/750"
   ]
  ],
  "eigen": [
   {
    "value": "2/3",
    "algebraic": 3,
    "geometric": 2,
    "dims": [
     2,
     3
    ]
   }
  ],
  "blocks": [
   {
    "value": "2/3",
    "size": 2
   },
   {
    "value": "2/3",
    "size": 1
   }
  ]
 },
 {
  "matrix": [
   [
    "9/5",
    "524/675",
    "-233/450",
    "4/15"
   ],
   [
    "-1/2",
    "-62/45",
    "13/15",
    "1/2"
   ],
   [
    "2/3",
    "-376/135",
    "71/45",
    "4/3"
   ],
   [
    "-31/15",
    "-124/45",
    "217/150",
    "2/3"
   ]
  ],
  "eigen": [
   {
    "value": "2/3",
    "algebraic": 4,
    "geometric": 2,
    "dims": [
     2,
     4
    ]
   }
  ],
  "blocks": [
   {
    "value": "2/3",
    "size": 2
   },
   {
    "value": "2/3",
    "size": 2
   }
  ]
 },
 {
  "matrix": [
   [
    "17696/16875",
    "3223/3375",
    "-20642/84375",
    "-301/2025",
    "-14/675"
   ],
   [
    "-4/25",
    "4/15",
    "133/125",
    "-23/75",
    "4/75"
   ],
   [
    "-152/3375",
    "-76/675",
    "7679/16875",
    "-83/405",
    "38/135"
   ],
   [
    "-152/1125",
    "-76/225",
    "-3571/5625",
    "7/135",
    "38/45"
   ],
   [
    "76/1125",
    "38/225",
    "3571/11250",
    "83/270",
    "11/45"
   ]
  ],
  "eigen": [
   {
    "value": "-3/5",
    "algebraic": 1,
    "geometric": 1,
    "dims": [
     1,
     1
    ]
   },
   {
    "value": "2/3",
    "algebraic": 4,
    "geometric": 2,
    "dims": [
     2,
     3,
     4,
     4
    ]
   }
  ],
  "blocks": [
   {
    "value": "-3/5",
    "size": 1
   },
   {
    "value": "2/3",
    "size": 3
   },
   {
    "value": "2/3",
    "size": 1
   }
  ]
 },
 {
  "matrix": [
   [
    "4/3",
    "1",
    "0",
    "11/30",
    "-5/9",
    "53/225"
   ],
   [
    "-4/9",
    "-2/5",
    "1",
    "7/10",
    "74/135",
    "-44/225"
   ],
   [
    "-8/45",
    "-32/75",
    "16/15",
    "239/300",
    "-1099/1350",
    "49/250"
   ],
   [
    "0",
    "0",
    "0",
    "1/6",
    "1",
    "-1/5"
   ],
   [
    "0",
    "0",
    "0",
    "-1/4",
    "7/6",
    "-53/150"
   ],
   [
    "0",
    "0",
    "0",
    "0",
    "0",
    "-3/5"
   ]
  ],
  "eigen": [
   {
    "value": "-3/5",
    "algebraic": 1,
    "geometric": 1,
    "dims": [
     1,
     1
    ]
   },
   {
    "value": "2/3",
    "algebraic": 5,
    "geometric": 2,
    "dims": [
     2,
     4,
     5,
     5
    ]
   }
  ],
  "blocks": [
   {
    "value": "-3/5",
    "size": 1
   },
   {
    "value": "2/3",
    "size": 3
   },
   {
    "value": "2/3",
    "size": 2
   }
  ]
 },
 {
  "matrix": [
   [
    "2/3",
    "1",
    "0",
    "0",
    "0",
    "-1/10",
    "-3/2",
    "0"
   ],
   [
    "3/2",
    "13/10",
    "3/2",
    "0",
    "-19/25",
    "-8/5",
    "-57/20",
    "0"
   ],
   [
    "0",
    "-1",
    "2/3",
    "1",
    "-1/5",
    "1/10",
    "3/2",
    "0"
   ],
   [
    "0",
    "0",
    "0",
    "2/3",
    "0",
    "1/5",
    "0",
    "0"
   ],
   [
    "0",
    "0",
    "0",
    "0",
    "2/3",
    "1",
    "0",
    "0"
   ],
   [
    "0",
    "0",
    "0",
    "0",
    "0",
    "2/3",
    "0",
    "0"
   ],
   [
    "1/3",
    "19/45",
    "1/3",
    "0",
    "-38/75",
    "-28/45",
    "-37/30",
    "0"
   ],
   [
    "0",
    "0",
    "0",
    "0",
    "0",
    "1",
    "0",
    "2/3"
   ]
  ],
  "eigen": [
   {
    "value": "-3/5",
    "algebraic": 1,
    "geometric": 1,
    "dims": [
     1,
     1
    ]
   },
   {
    "value": "2/3",
    "algebraic": 7,
    "geometric": 3,
    "dims": [
     3,
     5,
     6,
     7,
     7
    ]
   }
  ],
  "blocks": [
   {
    "value": "-3/5",
    "size": 1
   },
   {
    "value": "2/3",
    "size": 4
   },
   {
    "value": "2/3",
    "size": 2
   },
   {
    "value": "2/3",
    "size": 1
   }
  ]
 }
];
let oracleChecks=0;
for(const item of rationalOracle){
 const result=jordan(item.matrix,item.eigen.map(e=>e.value));
 const P=asFrac(result.P),J=asFrac(result.J),X=asFrac(item.matrix);
 eq(result.blocks.map(b=>({value:b.eigenvalue,size:b.size})),item.blocks,'SymPy Jordan blocks');
 check(matrixEqual(mm(X,P),mm(P,J)),'rational AP=PJ');check(rank(P)===P.length,'rational rank P');oracleChecks+=3;
 for(const e of item.eigen){
  const actual=eig(item.matrix,e.value);
  eq(actual.algebraicMultiplicity,e.algebraic,'SymPy algebraic');eq(actual.geometricMultiplicity,e.geometric,'SymPy geometric');eq(actual.kernelDimensions,e.dims,'SymPy kernel dimensions');oracleChecks+=3;
 }
}
console.log(JSON.stringify({sympyMatrices:rationalOracle.length,oracleChecks}));
