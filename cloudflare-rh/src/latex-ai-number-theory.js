// Bounded exact number theory in BigInt; no private service, eval or random primality claims.
export const NUMBER_THEORY_FIELDS=Object.freeze({
 integer_gcd:Object.freeze(['a','b']),modular_inverse:Object.freeze(['a','modulus']),
 modular_power:Object.freeze(['base','exponent','modulus']),linear_congruence:Object.freeze(['a','b','modulus']),
 chinese_remainder:Object.freeze(['congruences']),integer_factorization:Object.freeze(['n'])
});
export const NUMBER_THEORY_PROMPT=' 数论：op=integer_gcd（a,b），modular_inverse（a,modulus），modular_power（base,exponent,modulus，允许可逆底数的负指数），linear_congruence（a,b,modulus，求 ax≡b），chinese_remainder（congruences 为1–8个 {remainder,modulus}，允许非互素模数），integer_factorization（n 为1至10^12的整数，精确试除并返回素因子、欧拉函数、莫比乌斯函数和约数个数）。所有整数参数均用最多60位的整数字符串，模数至少2。';
const abs=n=>n<0n?-n:n;
function integer(s){if(typeof s!=='string'||!/^[+-]?\d{1,60}$/.test(s.trim()))throw Error('数论参数须为最多60位的整数字符串。');return BigInt(s.trim())}
function modulus(s){const m=integer(s);if(m<2n)throw Error('模数须为至少2的整数。');return m}
const mod=(a,m)=>(a%m+m)%m;
function egcd(a,b){
 let r=abs(a),s=abs(b),u=1n,v=0n,x=0n,y=1n;
 while(s!==0n){const q=r/s;[r,s]=[s,r-q*s];[u,x]=[x,u-q*x];[v,y]=[y,v-q*y]}
 return {g:r,u:a<0n?-u:u,v:b<0n?-v:v};
}
function inverse(a,m){const {g,u}=egcd(a,m);return g===1n?mod(u,m):null}
function power(a,e,m){
 if(e<0n){const inv=inverse(a,m);if(inv===null)throw Error('负指数要求底数模该模数可逆。');a=inv;e=-e}
 a=mod(a,m);let r=1n;
 while(e){if(e&1n)r=r*a%m;e>>=1n;if(e)a=a*a%m}return r;
}
function congruence(a,b,m){
 const {g,u}=egcd(a,m);
 if(b%g!==0n)return {kind:'inconsistent',gcd:String(g),remainder:String(mod(b,g))};
 const period=m/g,first=mod(u*(b/g),period);
 return {kind:'solution',representative:String(first),period:String(period),solutionsModuloOriginal:String(g),gcd:String(g)};
}
function crt(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>8)throw Error('中国剩余定理须提供1–8组同余。');
 const pairs=Array.from(rows,row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==2||!Object.hasOwn(row,'remainder')||!Object.hasOwn(row,'modulus'))throw Error('同余组参数无效。');
  const m=modulus(row.modulus);return [mod(integer(row.remainder),m),m];
 });
 let a=0n,m=1n;
 for(let i=0;i<pairs.length;i++){
  const [b,n]=pairs[i],{g,u}=egcd(m,n),difference=b-a;
  if(difference%g!==0n)return {kind:'inconsistent',conflictIndex:i+1,gcd:String(g),difference:String(difference),remainder:String(mod(difference,g))};
  const k=mod(u*(difference/g),n/g);a+=m*k;m=m/g*n;a=mod(a,m);
 }
 return {kind:'solution',representative:String(a),period:String(m)};
}
function factorization(n){
 if(n<1n||n>1000000000000n)throw Error('精确试除分解仅支持1至10^12。');
 let remaining=n,phi=n,mu=1,divisors=1n;const factors=[];
 const take=p=>{let e=0;while(remaining%p===0n){remaining/=p;e++}if(e){factors.push({prime:String(p),exponent:e});phi=phi/p*(p-1n);mu=e>1?0:-mu;divisors*=BigInt(e+1)}};
 take(2n);for(let p=3n;p*p<=remaining;p+=2n)take(p);
 if(remaining>1n)take(remaining);
 return {factors,isPrime:n>1n&&factors.length===1&&factors[0].exponent===1,totient:String(phi),mobius:mu||0,divisorCount:String(divisors),method:'exact-trial-division'};
}
export function calculateNumberTheory(task){
 if(!task||typeof task!=='object'||Array.isArray(task)||!Object.hasOwn(NUMBER_THEORY_FIELDS,task.op))throw Error('不支持的数论运算。');
 const fields=NUMBER_THEORY_FIELDS[task.op];
 if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('数论运算参数无效。');
 switch(task.op){
  case 'integer_gcd':{const a=integer(task.a),b=integer(task.b),{g,u,v}=egcd(a,b);return {gcd:String(g),lcm:String(g?abs(a/g*b):0n),bezout:{u:String(u),v:String(v)},identity:'u a + v b = gcd(a,b)'}}
  case 'modular_inverse':{const a=integer(task.a),m=modulus(task.modulus),{g,u,v}=egcd(a,m);return g===1n?{kind:'invertible',inverse:String(mod(u,m)),gcd:'1',bezout:{u:String(u),v:String(v)}}:{kind:'not-invertible',gcd:String(g),bezout:{u:String(u),v:String(v)}}}
  case 'modular_power':return {residue:String(power(integer(task.base),integer(task.exponent),modulus(task.modulus)))};
  case 'linear_congruence':return congruence(integer(task.a),integer(task.b),modulus(task.modulus));
  case 'chinese_remainder':return crt(task.congruences);
  case 'integer_factorization':return factorization(integer(task.n));
 }
}
