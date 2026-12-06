// 本地开发与文本工具；不执行用户代码，不联网。
const fail=m=>{throw Error(m)},json=v=>JSON.stringify(v,null,2),text=(s,max=100000)=>{s=String(s);if(s.length>max)fail('输入超限');return s};
const op=(id,category,title,fields,run)=>Object.freeze({id,category,title,inputs:fields.map(([label,value='',type='text'])=>({label,value,type})),run});
function calc(input){
 const tokens=text(input,1024).match(/\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[a-z]+|[()+\-*/%^]|\S/g)||[];
 if(tokens.length>256)fail('表达式过长');let i=0,depth=0;
 const funcs={sqrt:Math.sqrt,abs:Math.abs,sin:Math.sin,cos:Math.cos,tan:Math.tan,ln:Math.log,log:Math.log10,exp:Math.exp,floor:Math.floor,ceil:Math.ceil,round:Math.round},prec={'+':1,'-':1,'*':2,'/':2,'%':2,'^':4};
 function expr(min=0){if(++depth>64)fail('嵌套超限');const t=tokens[i++];let x;
 if(t==='-'||t==='+')x=(t==='-'?-1:1)*expr(3);
 else if(t==='('){x=expr();if(tokens[i++]!==')')fail('括号不匹配')}
 else if(t==='pi'||t==='e')x=t==='pi'?Math.PI:Math.E;
 else if(Object.hasOwn(funcs,t)){if(tokens[i++]!=='(')fail('函数需要括号');x=funcs[t](expr());if(tokens[i++]!==')')fail('括号不匹配')}
 else if(t&&/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(t))x=Number(t);
 else fail('不支持的表达式');
 while(Object.hasOwn(prec,tokens[i])&&prec[tokens[i]]>=min){const o=tokens[i++],y=expr(prec[o]+(o==='^'?0:1));x=o==='+'?x+y:o==='-'?x-y:o==='*'?x*y:o==='/'?x/y:o==='%'?x%y:x**y;if(!Number.isFinite(x))fail('结果非有限数')}
 depth--;if(!Number.isFinite(x))fail('结果非有限数');return x}
 const result=expr();if(i!==tokens.length)fail('多余表达式');return result;
}
function diff(a,b){const x=text(a).split(/\r\n|\n|\r/),y=text(b).split(/\r\n|\n|\r/);if(x.length>2000||y.length>2000||x.length*y.length>1000000)fail('最多2000行且比较矩阵不超过100万格');
 const w=y.length+1,dp=new Uint16Array((x.length+1)*w);
 for(let i=x.length-1;i>=0;i--)for(let j=y.length-1;j>=0;j--)dp[i*w+j]=x[i]===y[j]?1+dp[(i+1)*w+j+1]:Math.max(dp[(i+1)*w+j],dp[i*w+j+1]);
 let i=0,j=0,out=[];while(i<x.length||j<y.length){if(i<x.length&&j<y.length&&x[i]===y[j]){out.push({type:'equal',old:i+1,new:j+1,text:x[i]});i++;j++}
 else if(i<x.length&&(j===y.length||dp[(i+1)*w+j]>=dp[i*w+j+1]))out.push({type:'delete',old:i+1,text:x[i++]});
 else out.push({type:'insert',new:j+1,text:y[j++]})}return json(out)}
function md5(s){const input=new TextEncoder().encode(text(s)),size=Math.ceil((input.length+9)/64)*64,buffer=new Uint8Array(size);buffer.set(input);buffer[input.length]=128;const view=new DataView(buffer.buffer);view.setUint32(size-8,input.length*8,true);
 const shifts=[7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21],K=Array.from({length:64},(_,i)=>Math.floor(Math.abs(Math.sin(i+1))*4294967296)>>>0);
 let A=0x67452301,B=0xefcdab89,C=0x98badcfe,D=0x10325476;
 for(let offset=0;offset<size;offset+=64){let a=A,b=B,c=C,d=D;for(let i=0;i<64;i++){let f,g;if(i<16){f=(b&c)|(~b&d);g=i}else if(i<32){f=(d&b)|(~d&c);g=(5*i+1)%16}else if(i<48){f=b^c^d;g=(3*i+5)%16}else{f=c^(b|~d);g=7*i%16}const z=(a+f+K[i]+view.getUint32(offset+4*g,true))|0,t=shifts[Math.floor(i/16)*4+i%4];[a,b,c,d]=[d,(b+((z<<t)|(z>>>(32-t))))|0,b,c]}A=(A+a)|0;B=(B+b)|0;C=(C+c)|0;D=(D+d)|0}
 const result=new DataView(new ArrayBuffer(16));[A,B,C,D].forEach((n,i)=>result.setUint32(i*4,n>>>0,true));return [...new Uint8Array(result.buffer)].map(n=>n.toString(16).padStart(2,'0')).join('')}
const bytes=s=>new TextEncoder().encode(s),aad=bytes('RHMath toolbox v1');
const encode=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
const decode=s=>Uint8Array.from(atob(text(s,300000)),c=>c.charCodeAt(0));
async function key(p,salt){p=text(p,1024);if([...p].length<12)fail('口令至少12字符');const k=await crypto.subtle.importKey('raw',bytes(p),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encrypt(s,p){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await key(p,salt),c=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},k,bytes(text(s,50000)));return json({v:1,salt:encode(salt),iv:encode(iv),ciphertext:encode(new Uint8Array(c))})}
async function decrypt(s,p){const x=JSON.parse(text(s,300000));if(x?.v!==1||!['salt','iv','ciphertext'].every(k=>typeof x[k]==='string'))fail('密文格式无效');const salt=decode(x.salt),iv=decode(x.iv),c=decode(x.ciphertext);if(salt.length!==16||iv.length!==12||c.length<16||c.length>200016)fail('密文长度无效');try{return new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},await key(p,salt),c))}catch{fail('口令错误、密文损坏或格式不兼容')}}
function passwordCheck(s){s=text(s,1024);const issues=[];if([...s].length<15)issues.push('建议至少15字符');if(/^(.)\1+$/u.test(s))issues.push('重复字符');if(/password|qwerty|123456|admin|iloveyou/i.test(s))issues.push('常见弱模式');if(/^[0-9]+$/.test(s))issues.push('仅数字');return json({length:[...s].length,issues,assessment:issues.length?'存在明显弱模式':'未发现所检查的明显弱模式',scope:'本地规则检查，不查询泄露数据库，不保证安全'})}
const pools={upper:'ABCDEFGHIJKLMNOPQRSTUVWXYZ',lower:'abcdefghijklmnopqrstuvwxyz',digits:'0123456789',symbols:'!@#$%^&*_-+='};
function rand(n){const a=new Uint32Array(1),max=4294967296-4294967296%n;do crypto.getRandomValues(a);while(a[0]>=max);return a[0]%n}
function pw(n,sets){n=Number(n);const keys=[...new Set(sets.split(',').map(s=>s.trim()))];if(!Number.isInteger(n)||n<12||n>128||keys.some(k=>!Object.hasOwn(pools,k)))fail('长度12–128，字符类型 upper,lower,digits,symbols');const all=keys.map(k=>pools[k]).join(''),out=keys.map(k=>pools[k][rand(pools[k].length)]);while(out.length<n)out.push(all[rand(all.length)]);for(let i=out.length-1;i>0;i--){const j=rand(i+1);[out[i],out[j]]=[out[j],out[i]]}return out.join('')}
const hello={javascript:'console.log("Hello, World!");',python:'print("Hello, World!")',c:'#include <stdio.h>\nint main(void) { puts("Hello, World!"); return 0; }',cpp:'#include <iostream>\nint main() { std::cout << "Hello, World!\\n"; }',java:'class Main { public static void main(String[] args) { System.out.println("Hello, World!"); } }',rust:'fn main() { println!("Hello, World!"); }',go:'package main\nimport "fmt"\nfunc main() { fmt.Println("Hello, World!") }',php:'<?php echo "Hello, World!";',ruby:'puts "Hello, World!"',swift:'print("Hello, World!")'};
function ua(s){s=text(s,2048);const m=s.match(/(?:Edg|EdgA|EdgiOS)\/([\d.]+)/)||s.match(/OPR\/([\d.]+)/)||s.match(/(?:Chrome|CriOS)\/([\d.]+)/)||s.match(/(?:Firefox|FxiOS)\/([\d.]+)/)||s.match(/Version\/([\d.]+).*Safari/);return json({browser:!m?'未知':/^Edg/.test(m[0])?'Edge':/^OPR/.test(m[0])?'Opera':/Chrome|CriOS/.test(m[0])?'Chrome':/Firefox|FxiOS/.test(m[0])?'Firefox':'Safari',version:m?.[1]||null,os:/Android/.test(s)?'Android':/iPhone|iPad/.test(s)?'iOS/iPadOS':/Windows/.test(s)?'Windows':/Macintosh/.test(s)?'macOS':/Linux/.test(s)?'Linux':'未知',mobile:/Mobile|Android|iPhone/.test(s),scope:'UA启发式识别，可被伪造'})}
function color(a,b,c,mode){const n=[a,b,c].map(x=>String(x).trim()===''?NaN:Number(x));if(n.some(x=>!Number.isFinite(x)))fail('颜色无效');let rgb;if(mode==='rgb'){if(n.some(x=>x<0||x>255||!Number.isInteger(x)))fail('RGB整数0–255');rgb=n}else if(mode==='hsl'){const [h,s,l]=n;if(h<0||h>360||s<0||s>100||l<0||l>100)fail('HSL范围H0–360 S/L0–100');const light=l/100,A=s/100*Math.min(light,1-light);rgb=[0,8,4].map(o=>{const k=(o+h/30)%12;return Math.round(255*(light-A*Math.max(-1,Math.min(k-3,9-k,1))))})}else fail('格式rgb或hsl');return json({rgb,hex:'#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()})}
const alleles={A:['AA','AO'],B:['BB','BO'],AB:['AB'],O:['OO']};
function blood(a,b){if(!Object.hasOwn(alleles,a)||!Object.hasOwn(alleles,b))fail('血型A/B/AB/O');const p=new Set();for(const x of alleles[a])for(const y of alleles[b])for(const i of x)for(const j of y)p.add(i===j?i:i==='O'?j:j==='O'?i:'AB');return json({possible:[...p].sort(),scope:'常规ABO模型，不含罕见表型，不作亲子鉴定或医疗判断'})}
// Local creative combinations, not identity/brand availability checks.
const namePools={
 project:[['Nova','Clear','Bright','Ever','Open','Blue','Swift','True','North','Luma','Green','Silver'],['Lab','Works','Forge','Path','Bridge','Studio','Field','Wave','Lens','Grid','Spring','Nest']],
 english:[['Alex','Taylor','Jordan','Morgan','Casey','Riley','Jamie','Avery','Robin','Sam','Cameron','Quinn'],['Lee','Reed','Parker','Hayes','Blake','Brooks','Ellis','Lane','Reese','Wells','Gray','Hill']],
 nickname:[['清风','星河','远山','秋水','初雪','云间','微光','青竹','白露','松间','晨曦','月下'],['拾梦','听雨','漫步','归舟','读书','看海','小记','寻光','望月','行者','旅人','过客']]
};
function names(kind,count){
 const n=Number(count),p=namePools[kind];
 if(!p||!String(count).trim()||!Number.isInteger(n)||n<1||n>30)fail('生成数量1–30');
 const pool=p[0].flatMap(a=>p[1].map(b=>a+(kind==='english'?' ':'')+b));
 const out=[];for(let i=0;i<n;i++){const j=rand(pool.length);out.push(pool[j]);pool.splice(j,1)}
 return out.join('\n')+'\n（随机组合，不核验重名、身份、商标或域名）';
}
function calorieSum(input,unit){
 if(!['kcal','kJ'].includes(unit))fail('能量单位kcal或kJ');
 const rows=text(input,12000).split(/\r?\n/).filter(x=>x.trim());if(!rows.length||rows.length>50)fail('请输入1–50条食物记录');
 let total=0;
 const items=rows.map(row=>{const f=row.split(',').map(x=>x.trim());if(f.length!==3||!f[0]||f[0].length>80||!f.slice(1).every(x=>/^\d+(?:\.\d+)?$/.test(x)))fail('格式：名称,食用克数,每100克能量');const [grams,energy]=f.slice(1).map(Number);if(grams<=0||grams>100000||energy<0||energy>(unit==='kJ'?5000:1200))fail('克数或能量超限');const kcal=grams*energy/100/(unit==='kJ'?4.184:1);total+=kcal;return {food:f[0],grams,kcal:+kcal.toFixed(2)}});
 return json({items,totalKcal:+total.toFixed(2),totalKJ:+(total*4.184).toFixed(2),scope:'仅根据用户提供的包装营养标签计算，不含食品数据库或健康建议'});
}
function faceText(input,style){
 const s=text(input,200).trim();if(!s||/[\r\n]/.test(s))fail('请输入单行文字');
 const frames={happy:['(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧ ',' ✧'],calm:['( ˘ ᵕ ˘ ) ',' ♡'],surprise:['(⊙_⊙)！','！']};
 if(!Object.hasOwn(frames,style))fail('样式happy/calm/surprise');
 return frames[style][0]+s+frames[style][1];
}
// Local exact lookup against user-provided records. No external database or stale built-in results.
function lookupLocal(source,query){
 const input=text(source,100000),q=text(query,200).trim().toLowerCase();if(!q)fail('请输入查询键');
 const rows=input.split(/\r\n|\n|\r/).filter(s=>s.trim());if(rows.length<1||rows.length>2000)fail('记录数须为1–2000');
 const matches=[];
 for(const [i,row] of rows.entries()){const p=row.indexOf('\t');if(p<1||p===row.length-1)fail('第'+(i+1)+'行须为键、Tab、值');const key=row.slice(0,p).trim(),value=row.slice(p+1).trim();if(!key||!value||key.length>200||value.length>500)fail('记录长度无效');if(key.toLowerCase()===q)matches.push({key,value})}
 return json({query,matches,scope:'仅查询用户提供的记录；不验证来源、更新时间或地理归属'});
}
function ipv4Scope(raw){
 const parts=String(raw??'').trim().split('.');
 if(parts.length!==4||parts.some(s=>!/^(?:0|[1-9]\d{0,2})$/.test(s)||Number(s)>255))fail('请输入标准IPv4点分十进制地址');
 const a=parts.map(Number),n=a.reduce((p,x)=>p*256+x,0);
 const contains=(base,bits)=>Math.floor(n/2**(32-bits))===Math.floor(base.reduce((p,x)=>p*256+x,0)/2**(32-bits));
 const ranges=[
 [[0,0,0,0],32,'未指定地址'],[[255,255,255,255],32,'有限广播'],[[0,0,0,0],8,'特殊用途'],[[10,0,0,0],8,'私有地址'],[[100,64,0,0],10,'共享地址'],[[127,0,0,0],8,'环回'],[[169,254,0,0],16,'链路本地'],[[172,16,0,0],12,'私有地址'],[[192,168,0,0],16,'私有地址'],[[192,0,0,0],24,'协议特殊用途'],[[192,0,2,0],24,'文档示例'],[[198,18,0,0],15,'基准测试'],[[198,51,100,0],24,'文档示例'],[[203,0,113,0],24,'文档示例'],[[224,0,0,0],4,'多播'],[[240,0,0,0],4,'保留']];
 const found=ranges.find(([base,bits])=>contains(base,bits));
 return json({address:a.join('.'),classification:found?found[2]:'未匹配内置特殊地址段',matchedCidr:found?found[0].join('.')+'/'+found[1]:null,scope:'非完整IANA登记表，不判断可达性、ISP或地理位置，不发送网络请求'});
}
export const EXTRA_TOOLS=Object.freeze([
 op('local-record-lookup','data','本地对照表精确查询（自填数据）',[['每行键与值以Tab分隔','示例A\t示例值A\n示例B\t示例值B','textarea'],['查询键','示例A']],lookupLocal),
 op('ipv4-scope','develop','IPv4 地址类型检查（非归属地）',[['IPv4地址','192.168.1.1']],ipv4Scope),
 op('project-name','life','英文项目名称生成（随机词组）',[['数量','10']],n=>names('project',n)),
 op('english-name','life','英文人名生成（随机组合）',[['数量','10']],n=>names('english',n)),
 op('nickname','life','随机中文网名',[['数量','10']],n=>names('nickname',n)),
 op('food-energy','life','食物热量计算（自填营养标签）',[['名称,食用克数,每100克能量','米饭,150,116\n牛奶,200,60','textarea'],['能量单位 kcal/kJ','kcal']],calorieSum),
 op('contract-diff','life','合同文本对比（逐行差异，非法律审查）',[['旧合同文本','第一条：付款100元','textarea'],['新合同文本','第一条：付款120元','textarea']],(a,b)=>json({changes:JSON.parse(diff(a,b)).filter(x=>x.type!=='equal'),scope:'仅文本逐行比较，不判断条款效力或PDF签名'})),
 op('face-text','life','文本颜艺（颜文字）',[['文字','今天也要加油'],['样式 happy/calm/surprise','happy']],faceText),
 op('calculator','data','科学计算器（弧度）',[['表达式','sqrt(9)+2^3']],calc),
 op('text-diff','text','文本完整行级差异',[['原文本','a\nb','textarea'],['新文本','a\nc\nb','textarea']],diff),
 op('dedupe-advanced','text','文本段落 / 忽略空白去重',[['文本','甲\n\n乙\n\n甲','textarea'],['模式 paragraph/trim','paragraph']],(a,b)=>b==='paragraph'?[...new Set(text(a).split(/(?:\r?\n[ \t]*){2,}/))].join('\n\n'):b==='trim'?[...new Set(text(a).split(/\r\n|\n|\r/).map(x=>x.trim()).filter(Boolean))].join('\n'):fail('模式无效')),
 op('password-config','develop','可配置随机密码',[['长度','24'],['字符类型','upper,lower,digits,symbols']],pw),
 op('password-check','develop','密码安全规则检测',[['密码（仅本机）','example-password','password']],passwordCheck),
 op('md5','develop','MD5 摘要（非加密）',[['文本','abc','textarea']],md5),
 op('aes-encrypt','develop','AES-256-GCM 文本加密',[['明文','RHMath fixture','textarea'],['口令（至少12字符）','example-passphrase','password']],encrypt),
 op('aes-decrypt','develop','AES-256-GCM 文本解密',[['RHMath v1 密文JSON','{"v":1,"salt":"AAECAwQFBgcICQoLDA0ODw==","iv":"AAECAwQFBgcICQoL","ciphertext":"uvB0Ls9SKRRsApyMRRmmhLCnb3uAi7Qqn4+9Fv6p"}','textarea'],['口令','example-passphrase','password']],decrypt),
 op('color-inverse','develop','RGB / HSL 转 HEX',[['第一分量','255'],['第二分量','0'],['第三分量','0'],['格式rgb/hsl','rgb']],color),
 op('ua','develop','User-Agent 分析',[['UA','Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0','textarea']],ua),
 op('hello-world','develop','多语言 Hello World 代码示例',[['语言 javascript/python/c/cpp/java/rust/go/php/ruby/swift','python']],a=>Object.hasOwn(hello,a)?hello[a]:fail('不支持此语言')),
 op('blood-type','life','ABO 血型遗传可能性',[['亲本一 A/B/AB/O','A'],['亲本二 A/B/AB/O','B']],blood)
]);
