// Country-level lookup only. No address is sent to DB-IP or a geolocation API.
// Large, fixed, same-origin static DB-IP snapshots load only inside the worker.
const fail=m=>{throw Error(m)},max4=(1n<<32n)-1n,max6=(1n<<128n)-1n;
function ipv4(s){
 const parts=s.split('.');
 if(parts.length!==4||parts.some(p=>!/^(?:0|[1-9]\d{0,2})$/.test(p)||Number(p)>255))fail('IPv4格式无效');
 return parts.reduce((n,p)=>(n<<8n)|BigInt(p),0n);
}
export function parseIp(raw){
 const s=String(raw??'').trim().toLowerCase();
 if(!s||s.length>45||!/^[0-9a-f:.]+$/.test(s))fail('请输入单个IPv4或IPv6地址，不含端口、CIDR或区域标记');
 if(!s.includes(':'))return {family:4,value:ipv4(s),address:s};
 let x=s;
 if(x.includes('.')){const i=x.lastIndexOf(':'),n=ipv4(x.slice(i+1));x=x.slice(0,i+1)+(n>>16n).toString(16)+':'+(n&65535n).toString(16)}
 const sides=x.split('::');
 if(sides.length>2)fail('IPv6压缩格式无效');
 const a=sides[0]?sides[0].split(':'):[],b=sides.length===2&&sides[1]?sides[1].split(':'):[];
 if([...a,...b].some(v=>!/^[0-9a-f]{1,4}$/.test(v)))fail('IPv6字段无效');
 const missing=8-a.length-b.length;
 if(sides.length===1&&missing!==0||sides.length===2&&missing<1)fail('IPv6字段数量无效');
 const parts=[...a,...Array(Math.max(0,missing)).fill('0'),...b];
 const value=parts.reduce((n,p)=>(n<<16n)|BigInt('0x'+p),0n);
 // IPv4-mapped IPv6 uses the IPv4 database.
 if(value>>32n===65535n)return {family:4,value:value&max4,address:s};
 return {family:6,value,address:s};
}
function special({family,value:v}){
 if(family===4){
 const p=(n,b)=>(v>>BigInt(32-b))===BigInt(n) >> BigInt(32-b);
 return p(0,8)||p(0x0a000000,8)||p(0x64400000,10)||p(0x7f000000,8)||p(0xa9fe0000,16)||p(0xac100000,12)||p(0xc0a80000,16)||p(0xc0000200,24)||p(0xc6120000,15)||p(0xc6336400,24)||p(0xcb007100,24)||v>=0xe0000000n;
 }
 return v<=1n||v>>121n===126n||v>>118n===1018n||v>>120n===255n||v>>96n===0x20010db8n;
}
export function scanCountryCsv(csv,parsed){
 if(typeof csv!=='string'||!csv.length||csv.length>20*1024*1024||![4,6].includes(parsed.family)||typeof parsed.value!=='bigint')fail('数据库无效');
 const max=parsed.family===4?max4:max6,v=parsed.value;
 if(v<0n||v>max)fail('地址超限');
 // 固定来源快照仍需逐行检查。数值排序与同地区重叠合并不改变归属；
 // 不同地区的重叠即使与查询无关也必须阻断，不以先后顺序猜测归属。
 let p=0,ordered=true,last=-1n,hit=null;
 const ranges=[];
 while(p<csv.length){
  const end=csv.indexOf('\n',p),next=end<0?csv.length:end;
  const line=csv.slice(p,next).replace(/\r$/,'');p=next+1;
  const row=ranges.length+1,m=/^(\d{1,39}),(\d{1,39}),([A-Z]{2})$/.exec(line);
  if(!m)fail('数据库记录格式无效：IPv'+parsed.family+' 第'+row+'行');
  const lo=BigInt(m[1]),hi=BigInt(m[2]);
  if(hi<lo||hi>max||row>1500000)fail('数据库区间边界或记录数超限：IPv'+parsed.family+' 第'+row+'行');
  if(lo<last)ordered=false;
  last=lo;ranges.push({lo,hi,code:m[3],row});
 }
 if(!ordered)ranges.sort((a,b)=>a.lo<b.lo?-1:a.lo>b.lo?1:0);
 let current=null,normalizedCount=0;
 const finish=()=>{if(!current)return;normalizedCount++;if(current.lo<=v&&v<=current.hi)hit={countryCode:current.code,rangeStart:String(current.lo),rangeEnd:String(current.hi)}};
 for(const r of ranges){
  if(current&&r.lo<=current.hi){
   if(current.code!==r.code)fail('数据库不同地区区间冲突：IPv'+parsed.family+' 第'+current.row+'及'+r.row+'行');
   if(r.hi>current.hi)current.hi=r.hi;
  }else{finish();current={...r}}
 }
 finish();
 return {hit,count:ranges.length,normalizedCount,sourceOrdered:ordered};
}
export async function lookupCountry(raw,load=async family=>{
 const response=await fetch('/static/ocr/dbip-country-ipv'+family+'-num.csv',{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)fail('本站归属数据库加载失败');
 return response.text();
}){
 const parsed=parseIp(raw),base={address:parsed.address,family:parsed.family,attribution:'IP Geolocation by DB-IP',source:'https://db-ip.com',license:'https://creativecommons.org/licenses/by/4.0/',snapshot:'ip-location-db/dbip-country@d407cb626da80c017543fced8630e1747ed30afa',scope:'静态DB-IP Lite国家或地区级估计，非实时定位、城市、运营商、个人身份或住址。VPN、代理与分配变更会影响结果；未命中不代表地址不存在。'};
 if(special(parsed))return {...base,status:'special-use',countryCode:null};
 const {hit,count,normalizedCount,sourceOrdered}=scanCountryCsv(await load(parsed.family),parsed);
 let country=null;if(hit)try{country=new Intl.DisplayNames(['zh-CN'],{type:'region'}).of(hit.countryCode)}catch{}
 return {...base,status:hit?'matched':'not-found',country:country??null,...(hit??{countryCode:null}),databaseRanges:count,normalizedRanges:normalizedCount,sourceOrdered};
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=async e=>{try{const result=await lookupCountry(e.data.address);self.postMessage({ok:true,result})}catch(err){self.postMessage({ok:false,error:String(err.message||err).slice(0,500)})}};
}
