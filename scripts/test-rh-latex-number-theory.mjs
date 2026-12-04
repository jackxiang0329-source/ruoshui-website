import assert from 'node:assert/strict';
import {calculateNumberTheory as calc} from '../cloudflare-rh/src/latex-ai-number-theory.js';
const gcd=(a,b)=>calc({op:'integer_gcd',a:String(a),b:String(b)});
const inv=(a,m)=>calc({op:'modular_inverse',a:String(a),modulus:String(m)});
const pow=(a,e,m)=>calc({op:'modular_power',base:String(a),exponent:String(e),modulus:String(m)}).residue;
const linear=(a,b,m)=>calc({op:'linear_congruence',a:String(a),b:String(b),modulus:String(m)});
const crt=(pairs)=>calc({op:'chinese_remainder',congruences:pairs.map(([a,m])=>({remainder:String(a),modulus:String(m)}))});
const factor=n=>calc({op:'integer_factorization',n:String(n)});
let fixed=0;
const test=(name,fn)=>{fn();fixed++;console.log('PASS '+name)};
test('带符号最大公约数、最小公倍数及 Bézout 证书',()=>{const r=gcd(-240,46);assert.equal(r.gcd,'2');assert.equal(r.lcm,'5520');assert.equal(-240n*BigInt(r.bezout.u)+46n*BigInt(r.bezout.v),2n)});
test('零输入最大公约数',()=>{assert.equal(gcd(0,0).gcd,'0');assert.equal(gcd(0,-23).gcd,'23');assert.equal(gcd(0,-23).lcm,'0')});
test('60位大整数及精确证书',()=>{const a=10n**59n+1n,b=10n**59n+3n,r=gcd(a,b);assert.equal(r.gcd,'1');assert.equal(a*BigInt(r.bezout.u)+b*BigInt(r.bezout.v),1n);assert.equal(BigInt(r.lcm),a*b)});
test('模逆元及不可逆证书',()=>{assert.equal(inv(-3,11).inverse,'7');const r=inv(6,15);assert.equal(r.kind,'not-invertible');assert.equal(r.gcd,'3');assert.equal(6n*BigInt(r.bezout.u)+15n*BigInt(r.bezout.v),3n)});
test('模幂、零指数及负指数',()=>{assert.equal(pow(2,100,101),'1');assert.equal(pow(-3,0,11),'1');assert.equal(pow(3,-2,11),'5');assert.throws(()=>pow(6,-1,15))});
test('多解同余及无解证书',()=>{assert.deepEqual(linear(6,8,14),{kind:'solution',representative:'6',period:'7',solutionsModuloOriginal:'2',gcd:'2'});assert.deepEqual(linear(6,7,14),{kind:'inconsistent',gcd:'2',remainder:'1'})});
test('恒等同余与零系数',()=>{assert.equal(linear(0,0,13).period,'1');assert.equal(linear(0,26,13).solutionsModuloOriginal,'13');assert.equal(linear(0,1,13).kind,'inconsistent')});
test('互素中国剩余定理',()=>assert.deepEqual(crt([[2,3],[3,5],[2,7]]),{kind:'solution',representative:'23',period:'105'}));
test('非互素、负剩余及重复模数',()=>{assert.deepEqual(crt([[-2,6],[6,8],[4,6]]),{kind:'solution',representative:'22',period:'24'});assert.equal(crt([[1,4],[2,6]]).kind,'inconsistent');assert.deepEqual(crt([[2,5],[7,5]]),{kind:'solution',representative:'2',period:'5'})});
test('大模数 CRT 精确证书',()=>{const m=10n**59n+1n,n=10n**59n+2n,r=crt([[-1n,m],[2n,n]]),a=BigInt(r.representative);assert.equal(BigInt(r.period),m*n);assert.equal(a%m,m-1n);assert.equal(a%n,2n)});
test('精确素因数分解与算术函数',()=>{assert.deepEqual(factor(360),{factors:[{prime:'2',exponent:3},{prime:'3',exponent:2},{prime:'5',exponent:1}],isPrime:false,totient:'96',mobius:0,divisorCount:'24',method:'exact-trial-division'});assert.equal(factor(30).mobius,-1);assert.equal(factor(1).totient,'1');assert.equal(factor(1).isPrime,false);assert.equal(factor(999983).isPrime,true);assert.equal(factor(10n**12n).divisorCount,'169')});
test('参数白名单与数论计算边界',()=>{for(const t of [{op:'integer_gcd',a:1,b:'2'},{op:'integer_gcd',a:'1e2',b:'2'},{op:'integer_gcd',a:'1'.repeat(61),b:'2'},{op:'integer_gcd',a:'1',b:'2',code:'x'},{op:'modular_inverse',a:'1',modulus:'1'},{op:'chinese_remainder',congruences:[]},{op:'chinese_remainder',congruences:Array(9).fill({remainder:'0',modulus:'2'})},{op:'chinese_remainder',congruences:[{remainder:'1',modulus:'2',extra:1}]},{op:'chinese_remainder',congruences:Array(1)},{op:'integer_factorization',n:'0'},{op:'integer_factorization',n:'1000000000001'}])assert.throws(()=>calc(t))});
// Independent brute force references, intentionally not the production Euclidean algorithm.
const mod=(a,m)=>(a%m+m)%m;
let gcdCases=0,inverseCases=0,linearCases=0,crtCases=0,powerCases=0,factorCases=0;
for(let a=-20;a<=20;a++)for(let b=-20;b<=20;b++){
 let g=0;for(let d=1;d<=Math.max(Math.abs(a),Math.abs(b));d++)if(a%d===0&&b%d===0)g=d;
 const r=gcd(a,b);assert.equal(Number(r.gcd),g);assert.equal(BigInt(a)*BigInt(r.bezout.u)+BigInt(b)*BigInt(r.bezout.v),BigInt(g));gcdCases++;
}
for(let m=2;m<=16;m++)for(let a=-12;a<=12;a++){
 const possible=Array.from({length:m},(_,i)=>i).filter(x=>mod(a*x,m)===1),r=inv(a,m);assert.equal(r.kind,possible.length?'invertible':'not-invertible');if(possible.length)assert.equal(Number(r.inverse),possible[0]);inverseCases++;
 let p=1;for(let e=0;e<=12;e++){assert.equal(Number(pow(a,e,m)),p);p=mod(p*a,m);powerCases++}
 for(let b=-8;b<=8;b++){
  const expected=Array.from({length:m},(_,x)=>x).filter(x=>mod(a*x-b,m)===0),r=linear(a,b,m);
  assert.equal(r.kind,expected.length?'solution':'inconsistent');if(expected.length){assert.equal(Number(r.solutionsModuloOriginal),expected.length);assert.deepEqual(Array.from({length:expected.length},(_,i)=>Number(r.representative)+i*Number(r.period)),expected)}else assert.notEqual(r.remainder,'0');linearCases++;
 }
}
for(let m=2;m<=8;m++)for(let n=2;n<=8;n++)for(let a=0;a<m;a++)for(let b=0;b<n;b++){
 const expected=Array.from({length:m*n},(_,x)=>x).filter(x=>x%m===a&&x%n===b),r=crt([[a,m],[b,n]]);
 assert.equal(r.kind,expected.length?'solution':'inconsistent');if(expected.length){assert.equal(Number(r.representative),expected[0]);assert.equal(Number(r.period),m*n/expected.length)}else assert.notEqual(r.remainder,'0');crtCases++;
}
for(let n=1;n<=500;n++){
 const r=factor(n),ds=Array.from({length:n},(_,i)=>i+1).filter(d=>n%d===0);
 assert.equal(r.isPrime,ds.length===2);assert.equal(Number(r.divisorCount),ds.length);
 assert.equal(Number(r.totient),Array.from({length:n},(_,i)=>i+1).filter(a=>!ds.slice(1).some(d=>a%d===0)).length);
 assert.equal(r.factors.reduce((p,f)=>p*BigInt(f.prime)**BigInt(f.exponent),1n),BigInt(n));
 for(const f of r.factors){const p=Number(f.prime);assert.ok(p>=2&&!Array.from({length:Math.max(0,p-2)},(_,i)=>i+2).some(d=>p%d===0))}
 const mu=r.factors.some(f=>f.exponent>1)?0:(-1)**r.factors.length;assert.equal(r.mobius,mu);factorCases++;
}
console.log(JSON.stringify({fixed,gcdCases,inverseCases,linearCases,crtCases,powerCases,factorCases,total:gcdCases+inverseCases+linearCases+crtCases+powerCases+factorCases}));
