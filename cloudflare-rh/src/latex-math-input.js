export function parseRationalText(raw){
 const s=String(raw).trim().replaceAll('−','-');
 const m=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(s);
 let a,b;
 if(m){const tail=m[3]??m[4]??'',whole=m[2]??'0';if(whole.length+tail.length>60)throw Error('数值最多60位。');a=BigInt(whole+tail)*(m[1]==='-'?-1n:1n);b=10n**BigInt(tail.length)}
 else {const q=/^([+-]?\d{1,60})\/([+-]?\d{1,60})$/.exec(s);if(!q)throw Error('请输入整数、小数或分数。');a=BigInt(q[1]);b=BigInt(q[2])}
 if(!b)throw Error('分母不能为零。');if(b<0n){a=-a;b=-b}let x=a<0n?-a:a,y=b;while(y)[x,y]=[y,x%y];a/=x;b/=x;return b===1n?String(a):a+'/'+b;
}
export function parseMultivariateText(raw,variables,{equation=false}={}){
 if(!Array.isArray(variables)||variables.length<2||variables.length>4||new Set(variables).size!==variables.length||variables.some(v=>typeof v!=='string'||!/^[A-Za-z]$/.test(v)))throw Error('请输入2–4个不同单字母变量。');
 if(typeof raw!=='string'||raw.length>512)throw Error('公式最多512字符。');
 const source=raw.trim().replaceAll('−','-').replaceAll('×','*').replaceAll('·','*').replaceAll('÷','/').replaceAll('²','^2').replaceAll('³','^3').replaceAll('（','(').replaceAll('）',')').replaceAll('＝','=');
 let tokens=[],i=0;while(i<source.length){if(/\s/.test(source[i])){i++;continue}const m=/^(?:\d+(?:\.\d*)?|\.\d+|[A-Za-z]|[()+*/^=\-])/.exec(source.slice(i));if(!m)throw Error('不支持的公式字符：'+source[i]);tokens.push(m[0]);i+=m[0].length;if(tokens.length>256)throw Error('公式过于复杂。')}
 const n=variables.length,z=Array(n).fill(0),key=p=>p.join(','),abs=a=>a<0n?-a:a;
 const rat=(a,b=1n)=>{if(!b)throw Error('分母不能为零。');if(b<0n){a=-a;b=-b}let x=abs(a),y=b;while(y)[x,y]=[y,x%y];a/=x;b/=x;if(abs(a).toString().length>120||b.toString().length>120)throw Error('中间系数过长。');return [a,b]};
 const add=(a,b)=>rat(a[0]*b[1]+b[0]*a[1],a[1]*b[1]),mul=(a,b)=>rat(a[0]*b[0],a[1]*b[1]),neg=a=>[-a[0],a[1]],fmt=a=>a[1]===1n?String(a[0]):a[0]+'/'+a[1];
 const mono=(p,c)=>c[0]?new Map([[key(p),{p,c}]]):new Map(),constant=c=>mono(z,c);
 let work=0;const insert=(m,p,c)=>{if(++work>50000)throw Error('公式展开超过计算预算。');if(p.reduce((s,v)=>s+v,0)>12)throw Error('多元多项式总次数最高12。');const k=key(p),v=add(m.get(k)?.c??[0n,1n],c);if(v[0])m.set(k,{p,c:v});else m.delete(k);if(m.size>64)throw Error('展开后最多64项。')};
 const plus=(a,b)=>{let m=new Map(a);for(const {p,c} of b.values())insert(m,p,c);return m},scale=(a,c)=>{const m=new Map();for(const v of a.values())insert(m,v.p,mul(v.c,c));return m},product=(a,b)=>{const m=new Map();for(const u of a.values())for(const v of b.values())insert(m,u.p.map((x,i)=>x+v.p[i]),mul(u.c,v.c));return m};
 let pos=0,depth=0;
 const isNumber=t=>typeof t==='string'&&/^(?:\d|\.)/.test(t),isVariable=t=>typeof t==='string'&&/^[A-Za-z]$/.test(t);
 function atom(){if(++depth>40)throw Error('括号嵌套过深。');try{const t=tokens[pos++];if(t==='('){const p=sum();if(tokens[pos++]!==')')throw Error('缺少右括号。');return p}if(isNumber(t)){const [a,b='1']=parseRationalText(t).split('/');return constant(rat(BigInt(a),BigInt(b)))}if(isVariable(t)){const j=variables.indexOf(t);if(j<0)throw Error('未声明的变量：'+t);const p=z.slice();p[j]=1;return mono(p,rat(1n))}throw Error('缺少数字、变量或括号。')}finally{depth--}}
 function power(){let p=atom();if(tokens[pos]==='^'){pos++;const t=tokens[pos++];if(!/^\d{1,2}$/.test(t??'')||Number(t)>12)throw Error('指数须为0–12非负整数。');let k=Number(t);if(!k&&!p.size)throw Error('0^0未定义。');let a=constant(rat(1n));while(k){if(k%2)a=product(a,p);k=Math.floor(k/2);if(k)p=product(p,p)}p=a}return p}
 function unary(){let s=1;while(tokens[pos]==='+'||tokens[pos]==='-'){if(tokens[pos++]==='-')s=-s}const p=power();return s<0?scale(p,rat(-1n)):p}
 function prod(){let p=unary();for(;;){const t=tokens[pos];if(t==='*'||t==='/'){pos++;const q=unary();if(t==='*')p=product(p,q);else{const v=q.get(key(z));if(q.size!==1||!v)throw Error('仅允许非零常数分母。');p=scale(p,rat(v.c[1],v.c[0]))}}else if(t==='('||isVariable(t)){p=product(p,power())}else break}return p}
 function sum(){let p=prod();while(tokens[pos]==='+'||tokens[pos]==='-'){const t=tokens[pos++],q=prod();p=plus(p,t==='+'?q:scale(q,rat(-1n)))}return p}
 let p=sum();if(equation&&tokens[pos]==='='){pos++;p=plus(p,scale(sum(),rat(-1n)))}if(pos!==tokens.length)throw Error('存在未解析内容或不支持的等式。');
 return [...p.values()].sort((a,b)=>{for(let i=0;i<n;i++)if(a.p[i]!==b.p[i])return b.p[i]-a.p[i];return 0}).map(({p,c})=>{if(abs(c[0]).toString().length>60||c[1].toString().length>60)throw Error('输出系数超过60位。');return {coefficient:fmt(c),powers:p}});
}
export function parseFriendlyField(key,raw,example,task,preset){
 const s=raw.trim(),op=preset.task.op;
 if(typeof example==='number'){if(!/^-?\d+$/.test(s)||!Number.isSafeInteger(Number(s)))throw Error('参数 '+key+' 须为整数。');return Number(s)}
 if(Array.isArray(example)||typeof example==='object'){
  try{const v=JSON.parse(s);if(Array.isArray(example)&&!Array.isArray(v))throw Error('array');return v}catch{}
  if(key==='variables'){const v=s.split(/[\s,，]+/).filter(Boolean);if(v.length<2||v.length>4||new Set(v).size!==v.length||v.some(x=>!/^[A-Za-z]$/.test(x)))throw Error('变量请输入 x,y 或 JSON 数组。');return v}
  if(Array.isArray(task.variables)){
   const multi=['generators','components'].includes(key),single=['terms','target','left','right'].includes(key)&&Array.isArray(example)&&(!example.length||Object.hasOwn(example[0],'powers'));
   if(multi&&Array.isArray(example[0])&&(!example[0].length||Object.hasOwn(example[0][0],'powers'))){const rows=s.split(/[;\n；]+/).map(x=>x.trim()).filter(Boolean);if(!rows.length||rows.length>6)throw Error('每行一个公式，最多6行。');return rows.map(x=>parseMultivariateText(x,task.variables,{equation:key==='generators'}))}
   if(single)return parseMultivariateText(s,task.variables,{equation:key==='target'});
  }
  const vector=t=>t.split(/[\s,，]+/).filter(Boolean);
  const rationalExample=v=>typeof v==='string'&&/^[+-]?\d+(?:\/[+-]?\d+)?$/.test(v);
  if(Array.isArray(example)&&example.length&&example.every(rationalExample)){const v=vector(s);if(!v.length)throw Error('向量不能为空。');return v.map(parseRationalText)}
  if(Array.isArray(example)&&example.length&&example.every(r=>Array.isArray(r)&&r.length&&r.every(rationalExample))){const rows=s.split(/[;\n；]+/).map(x=>x.trim()).filter(Boolean).map(x=>vector(x).map(parseRationalText));if(!rows.length||rows.some(r=>r.length!==rows[0].length))throw Error('各行长度必须一致。');return rows}
  if(Array.isArray(example)&&example.length&&example.every(Number.isSafeInteger)){const v=vector(s);if(v.some(x=>!/^-?\d+$/.test(x)||!Number.isSafeInteger(Number(x))))throw Error('请输入整数向量。');return v.map(Number)}
  throw Error('参数 '+key+' 须为合法 JSON 或受支持的公式/矩阵文本。');
 }
 // Exact rational scalar parameters can use decimal input. Leave enum and polynomial strings unchanged.
 if(typeof example==='string'&&/^[+-]?\d+(?:\/[+-]?\d+)?$/.test(example)&&/^[+-]?(?:\d+\.\d*|\.\d+)$/.test(s))return parseRationalText(s);
 return s;
}
