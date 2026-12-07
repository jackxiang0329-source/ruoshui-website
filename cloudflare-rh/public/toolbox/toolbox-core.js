import {EXTRA_TOOLS} from './toolbox-extra.js';
// Pure local utility functions. No network, eval, storage, or document access.
const fail=m=>{throw Error(m)};
const num=(v)=>{if(String(v).trim()==='')fail('请输入数值');const n=Number(v);if(!Number.isFinite(n))fail('数值无效');return n};
const bounded=(v,min,max)=>{const n=num(v);if(!Number.isInteger(n)||n<min||n>max)fail('整数范围：'+min+' 至 '+max);return n};
const text=(v)=>{v=String(v??'');if(v.length>200000)fail('文本超过20万字符');return v};
const json=v=>JSON.stringify(v,null,2);
const lines=v=>text(v).split(/\r\n|\n|\r/);
const units={length:{m:1,km:1000,cm:.01,mm:.001,in:.0254,ft:.3048,yd:.9144,mi:1609.344},bytes:{B:1,KB:1000,MB:1e6,GB:1e9,TB:1e12,KiB:1024,MiB:1048576,GiB:1073741824,TiB:1099511627776}};
function scale(a,b,c,kind){const u=units[kind];if(!Object.hasOwn(u,b)||!Object.hasOwn(u,c))fail('未知单位');return num(num(a)*u[b]/u[c])}
function temp(a,b,c){if(!['C','F','K'].includes(b)||!['C','F','K'].includes(c))fail('单位应为 C/F/K');const n=num(a),k=b==='K'?n:b==='C'?n+273.15:(n-32)*5/9+273.15;if(k<0)fail('低于绝对零度');return c==='K'?k:c==='C'?k-273.15:(k-273.15)*9/5+32}
function radix(a,b,c){const from=bounded(b,2,36),to=bounded(c,2,36),s=text(a).trim();if(!/^-?[0-9a-z]+$/i.test(s)||s.length>2048)fail('请输入最多2048位整数');let n=0n;for(const ch of s.replace(/^-/,'').toLowerCase()){const d=parseInt(ch,36);if(d>=from)fail('数字与进制不符');n=n*BigInt(from)+BigInt(d)}return (s.startsWith('-')?-n:n).toString(to)}
function day(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))fail('日期格式 YYYY-MM-DD');const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)fail('日期无效');return d}
function randomBelow(n){if(!Number.isSafeInteger(n)||n<1||n>4294967296)fail('随机范围超限');const max=4294967296-4294967296%n;const a=new Uint32Array(1);do{crypto.getRandomValues(a)}while(a[0]>=max);return a[0]%n}
function password(a){const chars='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=';return Array.from({length:bounded(a,12,128)},()=>chars[randomBelow(chars.length)]).join('')}
function diff(a,b){const x=JSON.parse(text(a)),y=JSON.parse(text(b)),out=[];let count=0;function visit(x,y,path,depth){if(++count>20000||depth>100)fail('JSON复杂度超限');if(Object.is(x,y))return;if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)){for(const k of new Set([...Object.keys(x),...Object.keys(y)])){const p=path+'/'+k.replaceAll('~','~0').replaceAll('/','~1');if(!Object.hasOwn(x,k))out.push({op:'add',path:p,value:y[k]});else if(!Object.hasOwn(y,k))out.push({op:'remove',path:p});else visit(x[k],y[k],p,depth+1)}}else out.push({op:'replace',path,value:y})}visit(x,y,'',0);return json(out)}
function encode64(v){const bytes=new TextEncoder().encode(text(v));let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
function decode64(v){return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(text(v)),c=>c.charCodeAt(0)))}
function color(a){const s=text(a).trim(),m=s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);if(!m)fail('请输入 HEX 色值');const h=m[1].length===3?[...m[1]].map(c=>c+c).join(''):m[1];const [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)),[R,G,B]=[r,g,b].map(x=>x/255),max=Math.max(R,G,B),min=Math.min(R,G,B),d=max-min,l=(max+min)/2;let hue=0;if(d)hue=60*(max===R?((G-B)/d+6)%6:max===G?(B-R)/d+2:(R-G)/d+4);return json({hex:'#'+h.toUpperCase(),rgb:[r,g,b],hsl:[+hue.toFixed(2),+(d?100*d/(1-Math.abs(2*l-1)):0).toFixed(2),+(l*100).toFixed(2)]})}
function mortgage(a,b,c){const principal=num(a),months=bounded(b,1,1200),rate=num(c)/1200;if(principal<=0||rate<0||rate>1)fail('金额或利率无效');const monthly=rate?principal*rate/(-Math.expm1(-months*Math.log1p(rate))):principal/months;return json({monthly:+monthly.toFixed(2),total:+(monthly*months).toFixed(2),interest:+(monthly*months-principal).toFixed(2),method:'等额本息；固定利率，不含费用'})}
function rmb(a){
 const s=String(a).trim();if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(s))fail('请输入0至999999999999.99，最多两位小数');
 const [whole,fraction='']=s.split('.'),digits='零壹贰叁肆伍陆柒捌玖',units=['','拾','佰','仟'],groups=['','万','亿'];
 let out='';const integer=String(BigInt(whole));let chunks=[];for(let i=integer.length;i>0;i-=4)chunks.unshift(integer.slice(Math.max(0,i-4),i));
 out='';let gap=false;for(let i=0;i<chunks.length;i++){const g=Number(chunks[i]);if(!g){if(out)gap=true;continue}if(out&&(gap||g<1000))out+='零';let part='',pending=false;for(let k=3;k>=0;k--){const digit=Math.floor(g/10**k)%10;if(digit){if(pending&&part)part+='零';part+=digits[digit]+units[k];pending=false}else if(part)pending=true}out+=part+groups[chunks.length-i-1];gap=false}
 const j=Number((fraction+'00')[0]),fen=Number((fraction+'00')[1]);
 return (out||'零')+'元'+(j?digits[j]+'角':fen?'零':'')+(fen?digits[fen]+'分':j?'':'整')
}
function contribution(a,b,c,d){const salary=num(a),base=num(b),personal=num(c),company=num(d);if(salary<0||base<0||personal<0||personal>100||company<0||company>100)fail('参数超限');const own=base*personal/100,employer=base*company/100;return json({personal:+own.toFixed(2),employer:+employer.toFixed(2),remainingBeforeTax:+(salary-own).toFixed(2),scope:'用户指定合计费率；不含各地区基数上下限及个税'})}
function equalPrincipal(a,b,c){const p=num(a),n=bounded(b,1,1200),r=num(c)/1200;if(p<=0||r<0||r>1)fail('金额或利率无效');const principal=p/n,interest=p*r*(n+1)/2;return json({first:+(principal+p*r).toFixed(2),last:+(principal+principal*r).toFixed(2),monthlyDecrease:+(principal*r).toFixed(2),interest:+interest.toFixed(2),total:+(p+interest).toFixed(2),scope:'等额本金；固定利率，不含费用'})}
function partition(a,b){const total=num(a),sizes=String(b).split(',').map(x=>num(x.trim()));if(total<=0||sizes.length>32||sizes.some(x=>x<=0))fail('容量无效');const used=sizes.reduce((x,y)=>x+y,0);if(used>total)fail('分区容量超过总容量');return json({totalGiB:total,partitionsGiB:sizes,remainingGiB:total-used,scope:'仅规划，不操作磁盘'})}
const fields=(...items)=>items.map(([label,value='',type='text'])=>({label,value,type}));
const op=(id,category,title,inputs,run)=>Object.freeze({id,category,title,inputs,run});
export const TOOLS=Object.freeze([
 ...EXTRA_TOOLS,
 op('rmb-uppercase','data','人民币数字大写',fields(['金额','10001.05']),rmb),
 op('social-contribution','data','社保公积金缴费估算（自填合计费率）',fields(['税前月薪','10000'],['缴费基数','10000'],['个人合计 %','15'],['单位合计 %','25']),contribution),
 op('mortgage-principal','data','房贷等额本金估算',fields(['贷款本金','1000000'],['月数','360'],['年利率 %','3.1']),equalPrincipal),
 op('partition-plan','data','硬盘分区容量规划（GiB）',fields(['总容量','500'],['各分区容量，逗号分隔','100,200']),partition),
 op('weekday','data','日期星期查询',fields(['日期','2026-01-01','date']),a=>['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][day(a).getUTCDay()]),
 op('temperature','data','温度换算',fields(['数值','32'],['原单位 C/F/K','F'],['目标单位 C/F/K','C']),temp),
 op('length','data','长度换算',fields(['数值','1'],['原单位 m/km/cm/mm/in/ft/yd/mi','mi'],['目标单位','km']),(a,b,c)=>scale(a,b,c,'length')),
 op('bytes','data','字节换算（十进制/二进制）',fields(['数值','1'],['原单位 B/KB/MB/GB/TB/KiB/MiB/GiB/TiB','GiB'],['目标单位','MiB']),(a,b,c)=>scale(a,b,c,'bytes')),
 op('radix','data','任意进制整数转换',fields(['整数','FF'],['原进制','16'],['目标进制','2']),radix),
 op('timestamp','data','Unix 时间戳转 UTC',fields(['时间戳','0'],['单位 s/ms','s']),(a,b)=>{if(!['s','ms'].includes(b))fail('单位 s 或 ms');return new Date(num(a)*(b==='s'?1000:1)).toISOString()}),
 op('timestamp-inverse','data','UTC 转 Unix 时间戳',fields(['ISO 日期时间','2026-01-01T00:00:00Z']),(a)=>{if(!/(?:Z|[+-]\d{2}:\d{2})$/.test(a))fail('必须含时区');const t=Date.parse(a);if(!Number.isFinite(t))fail('无效时间');return json({seconds:t/1000,milliseconds:t})}),
 op('date-diff','data','日期间隔',fields(['开始日期','2026-01-01','date'],['结束日期','2026-02-01','date']),(a,b)=>(day(b)-day(a))/86400000),
 op('date-add','data','日期加减 / 保质期计算',fields(['起始日期','2026-01-01','date'],['天数','30']),(a,b)=>new Date(+day(a)+bounded(b,-365000,365000)*86400000).toISOString().slice(0,10)),
 op('bmi','data','BMI 计算',fields(['体重 kg','65'],['身高 m','1.70']),(a,b)=>{const w=num(a),h=num(b);if(w<=0||h<=0)fail('体重及身高必须为正');return (w/h**2).toFixed(2)+' kg/m²（仅指标，不作诊断）'}),
 op('mortgage','data','房贷等额本息估算',fields(['贷款本金','1000000'],['月数','360'],['年利率 %','3.1']),mortgage),
 op('investment','data','投资复利情景计算',fields(['本金','10000'],['年数','5'],['假设年收益率 %','3']),(a,b,c)=>{const p=num(a),n=num(b),r=num(c)/100;if(p<0||n<0||n>100||r< -1)fail('参数超限');const end=num(p*(1+r)**n);return json({end:+end.toFixed(2),gain:+(end-p).toFixed(2),scope:'固定收益率假设，不保证实际收益'})}),
 op('dedupe','text','文本按行去重',fields(['文本','苹果\n香蕉\n苹果','textarea']),a=>[...new Set(lines(a))].join('\n')),
 op('word-count','education','字数统计',fields(['文本','中文与 English','textarea']),a=>{a=text(a);return json({unicodeCharacters:[...a].length,nonWhitespace:[...a.replace(/\s/gu,'')].length,han:(a.match(/\p{Script=Han}/gu)||[]).length,latinWords:(a.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)||[]).length,lines:a?lines(a).length:0})}),
 op('text-compare','text','文本逐行比较',fields(['原文本','a\nb','textarea'],['新文本','a\nc','textarea']),(a,b)=>{const x=lines(a),y=lines(b),out=[];for(let i=0;i<Math.max(x.length,y.length);i++)if(x[i]!==y[i])out.push({line:i+1,before:x[i]??null,after:y[i]??null});return json(out)}),
 op('json-format','develop','JSON 格式化与校验',fields(['JSON','{"a":1}','textarea']),a=>json(JSON.parse(text(a)))),
 op('json-diff','develop','JSON 结构比较',fields(['原 JSON','{"a":1}','textarea'],['新 JSON','{"a":2}','textarea']),diff),
 op('url-encode','develop','URL 组件编码',fields(['文本','你好 world','textarea']),a=>encodeURIComponent(text(a))),
 op('url-decode','develop','URL 组件解码',fields(['编码文本','%E4%BD%A0%E5%A5%BD','textarea']),a=>decodeURIComponent(text(a))),
 op('url-parse','develop','URL 结构解析（不访问）',fields(['URL','https://example.org/a?q=1#b']),(a)=>{const u=new URL(text(a));return json({protocol:u.protocol,hostname:u.hostname,port:u.port,pathname:u.pathname,query:[...u.searchParams],hash:u.hash})}),
 op('base64-encode','develop','Base64 UTF-8 编码',fields(['文本','你好','textarea']),encode64),
 op('base64-decode','develop','Base64 UTF-8 解码',fields(['编码','5L2g5aW9','textarea']),decode64),
 op('unicode-encode','develop','Unicode 转义编码',fields(['文本','中文😀','textarea']),a=>text(a).split('').map(c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).join('')),
 op('unicode-decode','develop','Unicode 转义解码',fields(['编码','\\u4e2d\\u6587','textarea']),a=>text(a).replace(/\\u([0-9a-f]{4})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)))),
 op('color','develop','HEX 色值转 RGB/HSL',fields(['HEX','#285548']),color),
 op('password','develop','安全随机密码生成',fields(['长度','24']),password),
 op('uuid','develop','UUID v4 生成',fields(['数量','5']),a=>Array.from({length:bounded(a,1,100)},()=>crypto.randomUUID()).join('\n')),
 op('random','life','无偏随机整数',fields(['最小值','1'],['最大值','100'],['数量','10']),(a,b,c)=>{const lo=bounded(a,-2147483648,2147483647),hi=bounded(b,lo,2147483647);return Array.from({length:bounded(c,1,1000)},()=>lo+randomBelow(hi-lo+1)).join('\n')}),
 op('choose','life','随机选择 / 今天吃什么',fields(['候选，每行一项','面条\n米饭\n饺子','textarea']),a=>{const xs=lines(a).map(x=>x.trim()).filter(Boolean);if(!xs.length)fail('请输入候选');return xs[randomBelow(xs.length)]}),
 op('world-time','life','世界时间（本机时钟）',fields(['IANA 时区','Asia/Tokyo']),a=>new Intl.DateTimeFormat('zh-CN',{timeZone:a,dateStyle:'full',timeStyle:'long'}).format(new Date())+'（本机时钟，未校准）'),
 op('sha256','develop','SHA-256 摘要',fields(['文本','abc','textarea']),async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text(a)))),v=>v.toString(16).padStart(2,'0')).join(''))
]);
export async function execute(id,values){const tool=TOOLS.find(t=>t.id===id);if(!tool||!Array.isArray(values)||values.length!==tool.inputs.length)fail('工具或参数无效');return String(await tool.run(...values))}
