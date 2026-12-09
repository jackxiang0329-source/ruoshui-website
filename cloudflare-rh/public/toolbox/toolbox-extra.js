// 本地开发与文本工具；不执行用户代码，不联网。
// Load same-origin reference datasets only when the selected tool actually runs.
// Directory and unrelated tools never need these tables. Browser module caching
// deduplicates concurrent imports; the existing execute() contract awaits results.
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
// Selected educational reference records, not exhaustive or dynamically updated.
const historyRows=[
 ['夏',-2070,-1600,'约定年代，仍有争议'],['商',-1600,-1046,'约定年代'],['西周',-1046,-771,'早期年代为推定'],['东周',-770,-256,'与春秋战国分期交叠'],
 ['春秋',-770,-476,'通行分期之一'],['战国',-475,-221,'通行分期之一'],['秦',-221,-207,'统一王朝分期'],['西汉',-202,8,'按建国至新朝前的常见口径'],['新朝',9,23,''],['东汉',25,220,''],
 ['曹魏',220,266,''],['蜀汉',221,263,''],['孙吴',222,280,''],['西晋',266,316,''],['东晋',317,420,''],['十六国',304,439,'多政权概括'],['南朝',420,589,'多政权概括'],['北朝',386,581,'多政权概括'],
 ['隋',581,618,''],['唐',618,907,''],['五代十国',907,979,'概括性分期'],['北宋',960,1127,''],['南宋',1127,1279,''],['辽',916,1125,''],['西夏',1038,1227,''],['金',1115,1234,''],['元',1271,1368,'以正式定国号为起点'],['明',1368,1644,'不含南明延续'],['清',1636,1912,'以改国号至退位为口径；1644年入关']
];
function historyLookup(raw){
 const q=text(raw,80).trim();if(!q)fail('请输入朝代名或年份（公元前年份为负数，无公元0年）');
 let matches;
 if(/^-?\d{1,4}$/.test(q)){const n=Number(q);if(n===0||n< -3000||n>1912)fail('年份限公元前3000至1912，无公元0年');matches=historyRows.filter(r=>n>=r[1]&&n<=r[2])}
 else{const groups={周:['西周','东周'],汉:['西汉','东汉'],三国:['曹魏','蜀汉','孙吴'],晋:['西晋','东晋'],宋:['北宋','南宋'],南北朝:['南朝','北朝']};const names=Object.hasOwn(groups,q)?groups[q]:[q.replace(/朝$/,'')];matches=historyRows.filter(r=>r[0]===q||names.includes(r[0]))}
 return json({matches:matches.map(([name,start,end,note])=>({name,start,end,note})),scope:'精选中国古代史常用纪年；端点按整年含括，可能同时匹配，不等同具体日期或完整政权列表。负数表示公元前；早期与朝代起讫口径存在差异。',reference:'https://www.locpg.gov.cn/zggq/2014-01/04/c_125956418.htm'});
}
const capitalRows=[
 ['中国','CN','北京'],['日本','JP','东京'],['韩国','KR','首尔'],['蒙古','MN','乌兰巴托'],['越南','VN','河内'],['泰国','TH','曼谷'],['马来西亚','MY','吉隆坡（行政中心：布城）'],['新加坡','SG','新加坡'],['菲律宾','PH','马尼拉'],['印度','IN','新德里'],['巴基斯坦','PK','伊斯兰堡'],['尼泊尔','NP','加德满都'],['孟加拉国','BD','达卡'],
 ['澳大利亚','AU','堪培拉'],['新西兰','NZ','惠灵顿'],['美国','US','华盛顿哥伦比亚特区'],['加拿大','CA','渥太华'],['墨西哥','MX','墨西哥城'],['巴西','BR','巴西利亚'],['阿根廷','AR','布宜诺斯艾利斯'],['智利','CL','圣地亚哥'],['秘鲁','PE','利马'],['哥伦比亚','CO','波哥大'],
 ['英国','GB','伦敦'],['法国','FR','巴黎'],['德国','DE','柏林'],['意大利','IT','罗马'],['西班牙','ES','马德里'],['葡萄牙','PT','里斯本'],['奥地利','AT','维也纳'],['波兰','PL','华沙'],['捷克','CZ','布拉格'],['希腊','GR','雅典'],['挪威','NO','奥斯陆'],['瑞典','SE','斯德哥尔摩'],['芬兰','FI','赫尔辛基'],['丹麦','DK','哥本哈根'],['冰岛','IS','雷克雅未克'],
 ['埃及','EG','开罗'],['肯尼亚','KE','内罗毕'],['埃塞俄比亚','ET','亚的斯亚贝巴'],['摩洛哥','MA','拉巴特'],['加纳','GH','阿克拉'],['尼日利亚','NG','阿布贾']
];
function capitalLookup(raw){
 const q=text(raw,80).trim();if(!q)fail('请输入国家中文名或两位国家代码；all显示全部精选记录');
 const rows=q==='all'?capitalRows:capitalRows.filter(([name,code,city])=>name===q||code===q.toUpperCase()||city===q);
 return json({matches:rows.map(([country,code,capital])=>({country,code,capital})),count:capitalRows.length,scope:'44个精选国家静态参考，非全球完整名录或实时数据；未收录不代表不存在。'});
}
const kinRows={
 '父亲':['父亲'],'母亲':['母亲'],'哥哥':['哥哥'],'弟弟':['弟弟'],'姐姐':['姐姐'],'妹妹':['妹妹'],'儿子':['儿子'],'女儿':['女儿'],'丈夫':['丈夫'],'妻子':['妻子'],
 '父亲,父亲':['祖父','爷爷'],'父亲,母亲':['祖母','奶奶'],'母亲,父亲':['外祖父','外公'],'母亲,母亲':['外祖母','外婆'],
 '父亲,哥哥':['伯父'],'父亲,弟弟':['叔父'],'父亲,姐姐':['姑母'],'父亲,妹妹':['姑母'],
 '母亲,哥哥':['舅父'],'母亲,弟弟':['舅父'],'母亲,姐姐':['姨母'],'母亲,妹妹':['姨母'],
 '哥哥,妻子':['嫂子'],'弟弟,妻子':['弟媳'],'姐姐,丈夫':['姐夫'],'妹妹,丈夫':['妹夫'],
 '哥哥,儿子':['侄子'],'弟弟,儿子':['侄子'],'哥哥,女儿':['侄女'],'弟弟,女儿':['侄女'],
 '姐姐,儿子':['外甥'],'妹妹,儿子':['外甥'],'姐姐,女儿':['外甥女'],'妹妹,女儿':['外甥女'],
 '儿子,儿子':['孙子'],'儿子,女儿':['孙女'],'女儿,儿子':['外孙'],'女儿,女儿':['外孙女'],
 '丈夫,父亲':['公公'],'丈夫,母亲':['婆婆'],'妻子,父亲':['岳父'],'妻子,母亲':['岳母'],
 '父亲,父亲,父亲':['曾祖父'],'父亲,父亲,母亲':['曾祖母']
};
function kinLookup(raw){
 const tokens=text(raw,100).trim().split(/[,，、的]+/).map(x=>x.trim());
 const allowed=['父亲','母亲','哥哥','弟弟','姐姐','妹妹','儿子','女儿','丈夫','妻子'];
 if(tokens.length<1||tokens.length>3||tokens.some(x=>!allowed.includes(x)))fail('使用明确关系词，逗号分隔，1–3步，例如 父亲,哥哥');
 const key=tokens.join(',');
 return json({path:tokens,titles:Object.hasOwn(kinRows,key)?kinRows[key]:[],scope:'精选常见普通话称谓，仅按所输入关系查询；不推断血缘、性别或地域习俗，不支持所有组合。'});
}
const idioms=[
 ['一心一意','专心于一件事。'],['意气风发','精神振奋，充满干劲。'],['发扬光大','使优良事物得到发展。'],['大公无私','办事公正，不偏袒私利。'],['私心杂念','个人私利相关的杂念。'],['念念不忘','一直记在心里。'],['忘乎所以','因得意等而失去常态。'],['以身作则','用自己的行动做榜样。'],['四通八达','道路或联系畅通。'],['达官贵人','地位显贵的人。'],['人山人海','形容人非常多。'],['海阔天空','形容开阔，也指谈论无拘束。'],['空前绝后','以前没有过，以后也难再有。'],['后起之秀','后来出现的优秀人才。'],['秀外慧中','外表秀美，内心聪慧。'],['中流砥柱','在困难中起支撑作用的人或力量。'],['守株待兔','比喻不主动努力而侥幸期待。'],['画蛇添足','做了多余的事，反而坏事。'],['亡羊补牢','发生损失后及时补救。'],['刻舟求剑','比喻拘泥成法，不知变通。'],['水滴石穿','比喻持久努力终能成功。'],['循序渐进','依照次序逐步进展。'],['温故知新','复习旧知识而获得新理解。'],['实事求是','根据实际情况探求事实。'],['精益求精','在已有基础上继续追求完善。']
];
const sayings=[['竹篮打水','一场空'],['八仙过海','各显神通'],['泥菩萨过江','自身难保'],['小葱拌豆腐','一清二白'],['十五个吊桶打水','七上八下'],['擀面杖吹火','一窍不通'],['黄鼠狼给鸡拜年','没安好心'],['外甥打灯笼','照旧（照舅）'],['哑巴吃黄连','有苦说不出'],['芝麻开花','节节高'],['王婆卖瓜','自卖自夸'],['骑驴看唱本','走着瞧']];
function idiomLookup(raw,mode){
 const q=text(raw,40).trim();if(!q)fail('请输入成语或字词');
 const found=mode==='chain'?idioms.filter(([word])=>word.startsWith(Array.from(q).at(-1))&&word!==q):idioms.filter(([word])=>q==='all'||word.includes(q));
 return json({matches:found.map(([word,meaning])=>({word,meaning})),count:idioms.length,scope:mode==='chain'?'按末字接首字，同字接龙；仅精选词库，不支持同音替代。':'精选常见成语与原创简释，不是完整辞书。'});
}
function sayingLookup(raw){const q=text(raw,40).trim();if(!q)fail('请输入歇后语关键词');return json({matches:sayings.filter(row=>q==='all'||row.some(s=>s.includes(q))).map(([first,second])=>({first,second})),count:sayings.length,scope:'精选常见歇后语，存在地区或版本差异。'})}
// Small, explicitly scoped educational datasets; no external service or full dictionary claim.
const radicalRecords=[
 ['江','氵'],['河','氵'],['海','氵'],['清','氵'],['湖','氵'],['林','木'],['森','木'],['树','木'],['松','木'],['柏','木'],
 ['明','日'],['晴','日'],['时','日'],['晚','日'],['星','日'],['说','讠'],['话','讠'],['语','讠'],['诗','讠'],['读','讠'],
 ['打','扌'],['推','扌'],['提','扌'],['拾','扌'],['拉','扌'],['花','艹'],['草','艹'],['茶','艹'],['苗','艹'],['莲','艹'],
 ['跑','足'],['跳','足'],['路','足'],['踢','足'],['站','立'],['妈','女'],['姐','女'],['妹','女'],['好','女'],['妙','女']
];
function radicalLookup(raw){
 const q=text(raw,80).trim(),chars=Array.from(q);
 if(!chars.length||chars.length>20||chars.some(ch=>!/\p{Script=Han}/u.test(ch)))fail('请输入1–20个汉字');
 const index=new Map(radicalRecords);
 return json({items:chars.map(character=>({character,radical:index.get(character)??null})),count:radicalRecords.length,scope:'精选40字常见部首或偏旁形式，仅供学习；未收录显示null，不推测，不是完整检字数据库。'});
}
const marsEntries=[['我','莪'],['你','伱'],['的','啲'],['是','昰'],['们','捫'],['了','叻'],['好','恏'],['爱','噯'],['心','吢'],['在','洅'],['不','吥'],['很','詪'],['想','葙'],['说','説'],['来','萊'],['去','厾'],['看','冇'],['玩','翫'],['学','學'],['习','習']].filter(([a])=>a!=='看');
function marsText(raw){
 const s=text(raw,10000),map=new Map(marsEntries);
 return Array.from(s,c=>map.get(c)??c).join('');
}
const classicNames=[
 {name:'清扬',work:'《诗经·郑风·野有蔓草》',excerpt:'有美一人，清扬婉兮',note:'清朗美好的意象'},
 {name:'静姝',work:'《诗经·邶风·静女》',excerpt:'静女其姝，俟我于城隅',note:'娴静美好'},
 {name:'淑慎',work:'《诗经·邶风·燕燕》',excerpt:'终温且惠，淑慎其身',note:'善良谨慎'},
 {name:'景行',work:'《诗经·小雅·车舝》',excerpt:'高山仰止，景行行止',note:'崇高德行的意象'},
 {name:'思齐',work:'《论语·里仁》',excerpt:'见贤思齐焉，见不贤而内自省也',note:'向贤者学习'},
 {name:'知新',work:'《论语·为政》',excerpt:'温故而知新，可以为师矣',note:'求知与创新'},
 {name:'弘毅',work:'《论语·泰伯》',excerpt:'士不可以不弘毅，任重而道远',note:'宽广坚定'},
 {name:'致远',work:'诸葛亮《诫子书》',excerpt:'非淡泊无以明志，非宁静无以致远',note:'志向长远'},
 {name:'明志',work:'诸葛亮《诫子书》',excerpt:'非淡泊无以明志，非宁静无以致远',note:'明确志向'},
 {name:'修远',work:'屈原《离骚》',excerpt:'路漫漫其修远兮，吾将上下而求索',note:'长期探索'}
];
function classicNameLookup(raw){
 const q=text(raw,40).trim();
 return json({matches:classicNames.filter(x=>!q||q==='all'||[x.name,x.work,x.excerpt,x.note].some(s=>s.includes(q))),count:classicNames.length,scope:'10组古典文献取名灵感，按关键词检索；古籍版本可能存在异文，不评价命理、性别或重名，不提供身份登记建议。'});
}
// Deliberately small original educational glossaries. No live jurisdiction-specific database.
const gloss=[
 ['充分条件','若条件A成立必然推出B，则A是B的充分条件。'],['必要条件','若B成立必然推出A，则A是B的必要条件。'],
 ['充要条件','两个条件能够相互推出。'],['反例','满足假设但不满足所声称结论的例子。'],
 ['归纳','从若干观察或特例概括规律；数学归纳法则是具有明确逻辑步骤的证明方法。'],['演绎','依据前提和推理规则得出结论。'],
 ['假设','为研究或推理暂时接受、尚待检验或明确给定的条件。'],['定理','在明确假设和公理体系下得到证明的数学命题。'],
 ['公理','在某一形式体系中作为推理起点接受的命题。'],['定义','规定术语或符号所指对象及其意义。'],
 ['误差','测得或近似的数值与所采用的参考值之间的差异。'],['精度','描述结果细致程度或测量质量的常用词，具体含义取决于领域。'],
 ['变量','在研究或表达式中可取不同值的量。'],['常量','在指定情境中保持不变的量。'],
 ['函数','为定义域中每个元素指定唯一输出的对应关系。'],['极限','变量趋近某种状态时，相应量所趋近的值；需满足相应数学定义。'],
 ['向量','可进行向量加法和标量乘法的对象；几何中常表示大小与方向。'],['矩阵','按行和列排列的元素阵列。'],
 ['概率','在概率模型中衡量事件发生可能性的数值。'],['样本','从总体抽取或观测得到的一组对象或数据。']
];
function glossaryLookup(raw){
 const q=text(raw,80).trim();if(!q)fail('请输入术语或关键词');
 return json({matches:gloss.filter(([word,meaning])=>q==='all'||word.includes(q)||meaning.includes(q)).map(([word,meaning])=>({word,meaning})),count:gloss.length,scope:'20条精选数学与学习术语原创简释，非完整汉语辞典或正式教材定义。'});
}
const namingWords=['清和','明远','知行','安宁','思源','嘉言','景明','若水','云舒','星遥','书宁','怀瑾','修竹','亦然','望舒','青岚','启明','知远','承平','景行','文澜','言蹊','松风','时雨'];
function chineseNames(surnameRaw,countRaw){
 const surname=text(surnameRaw,8).trim();if(!/^\p{Script=Han}{1,2}$/u.test(surname))fail('输入1–2个汉字作为姓氏');
 const n=Number(countRaw);if(!/^\d{1,2}$/.test(String(countRaw))||!Number.isInteger(n)||n<1||n>namingWords.length)fail('数量范围1–24');
 // Stable curated combinations, not claims of name suitability or official registration.
 return json({names:namingWords.slice(0,n).map(s=>surname+s),scope:'按自填姓氏组合精选双字名字，仅提供灵感，不判断性别、命理、重名、读音或户籍可登记性。'});
}
const wasteExamples=[
 ['干净纸箱','常见可回收物','保持干燥、清除明显污染'],['干净塑料饮料瓶','常见可回收物','倒空内容物'],['铝制饮料罐','常见可回收物','倒空内容物'],['干净玻璃瓶','常见可回收物','碎玻璃按当地要求安全包装'],
 ['果皮','常见厨余垃圾','沥干水分，去除包装'],['菜叶','常见厨余垃圾','去除塑料袋'],['剩饭','常见厨余垃圾','沥干水分'],
 ['废荧光灯管','常见有害垃圾','勿打碎，交专门收集点'],['过期药品','常见有害垃圾或专门回收','遵照当地药品回收指引'],['废充电电池','专门回收','勿拆解、刺穿或投入普通垃圾'],
 ['受污染纸巾','常见其他垃圾','避免混入干净废纸'],['烟头','常见其他垃圾','确认完全熄灭']
];
function wasteLookup(raw){
 const q=text(raw,80).trim();if(!q)fail('请输入物品关键词或all');
 return json({matches:wasteExamples.filter(r=>q==='all'||r[0].includes(q)).map(([item,category,note])=>({item,category,note})),count:wasteExamples.length,scope:'12条常见分类学习示例，地区规则、污染情况和投放设施可能不同，不是当地法规或实时查询。未匹配请查当地官方分类指引。'});
}
export const EXTRA_TOOLS=Object.freeze([
 op('postal-code-lookup','life','中国邮编查询（2352条地区参考）',[['6位邮编 / 地名 / all','100000'],['省份中文简称 / 英文 / all','all']],async(a,b)=>json((await import('./toolbox-postal-data.js')).postalLookup(a,b))),
 op('food-nutrition-lookup','life','食物热量表（461项USDA参考）',[['名称、中文常见别名、FDC编号 / all','香蕉'],['食用重量 克（0.01–5000）','100'],['分类英文代码 / all','all']],async(a,b,c)=>json((await import('./toolbox-food-data.js')).foodLookup(a,b,c))),
 op('telephone-area','life','固定电话区号查询（320条历史参考）',[['区号 / 中文地名 / all','010']],async q=>json((await import('./toolbox-region-data.js')).areaLookup(q))),
 op('plate-province','life','车牌省级前缀查询（31省级）',[['简称 / 前两位 / 省名 / all','粤B']],async q=>json((await import('./toolbox-region-data.js')).plateLookup(q))),
 op('school-list-import','education','高校名单查询（官方TSV导入）',[['六列Tab分隔，普通2952/成人244；可选custom','学校名称\t学校标识码\t主管部门\t所在地\t办学层次\t备注\n示例高校\t0000000001\t示例主管部门\t示例市\t本科\t','textarea'],['校名 / 标识码 / all','示例'],['ordinary/adult/custom','custom'],['所在地关键词 / all','all']],async(a,b,c,d)=>json((await import('./toolbox-region-data.js')).schoolLookup(a,b,c,d))),
 op('glossary-lookup','education','词语注解（精选20个学习术语）',[['术语或关键词 / all','充分条件']],glossaryLookup),
 op('chinese-name','life','中文取名灵感（自填姓氏）',[['姓氏（1–2个汉字）','林'],['数量 1–24','10']],chineseNames),
 op('waste-learning','life','垃圾分类学习查询（精选12例）',[['物品关键词 / all','纸箱']],wasteLookup),
 op('radical-lookup','education','汉字偏旁查询（精选40字）',[['1–20个汉字','江海明诗']],radicalLookup),
 op('mars-text','text','火星文趣味转换（有限替换）',[['待转换文本','我们爱学习','textarea']],marsText),
 op('classic-name','life','古诗文取名灵感（精选10组）',[['关键词 / all','all']],classicNameLookup),
 op('dynasty-lookup','education','中国历史朝代查询（精选纪年）',[['朝代或年份（公元前用负数）','1100']],historyLookup),
 op('capital-lookup','education','国家首都查询（精选44国）',[['中文国名 / 两位代码 / all','JP']],capitalLookup),
 op('kinship-lookup','education','亲戚称谓查询（常见明确路径）',[['关系链，逗号分隔','父亲,哥哥']],kinLookup),
 op('idiom-lookup','education','常见成语查询（精选词库）',[['成语或关键词 / all','亡羊补牢']],a=>idiomLookup(a,'lookup')),
 op('idiom-chain','education','成语接龙（同字，精选词库）',[['起始成语或末字','一心一意']],a=>idiomLookup(a,'chain')),
 op('saying-lookup','education','歇后语查询（精选词库）',[['关键词 / all','竹篮']],sayingLookup),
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
