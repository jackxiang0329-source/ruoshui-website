import {canonical} from '../public/network-lab-core.mjs';
// RFC 9224: IANA 最长前缀发现；仅允许五个 RIR 官方 HTTPS 基址。
const bases=new Set(['https://rdap.afrinic.net/rdap/','https://rdap.apnic.net/','https://rdap.arin.net/registry/','https://rdap.db.ripe.net/','https://rdap.lacnic.net/rdap/']);
export function addressBits(input){
 const ip=canonical(input);if(!ip)return null;
 if(!ip.startsWith('['))return {bits:32,value:ip.split('.').reduce((n,x)=>(n<<8n)+BigInt(x),0n)};
 const s=ip.slice(1,-1),parts=s.split('::');if(parts.length>2)return null;
 const left=parts[0]?parts[0].split(':'):[],right=parts.length===2&&parts[1]?parts[1].split(':'):[];
 const fill=parts.length===2?8-left.length-right.length:0;
 if(fill<0||parts.length===2&&fill===0)return null;
 const words=[...left,...Array(fill).fill('0'),...right];
 if(words.length!==8||words.some(x=>!/^([0-9a-f]{1,4})$/i.test(x)))return null;
 return {bits:128,value:words.reduce((n,x)=>(n<<16n)+BigInt('0x'+x),0n)};
}
export function selectRdapBase(ip,registry){
 const a=addressBits(ip);if(!a||!Array.isArray(registry?.services))return null;
 let best=null,longest=-1;
 for(const row of registry.services){if(!Array.isArray(row)||!Array.isArray(row[0])||!Array.isArray(row[1]))continue;
  const base=row[1].find(x=>bases.has(x));if(!base)continue;
  for(const prefix of row[0]){if(typeof prefix!=='string'||!/^.+\/\d{1,3}$/.test(prefix))continue;
   const [addr,len]=prefix.split('/'),p=addressBits(addr),n=Number(len);
   if(!p||p.bits!==a.bits||n>a.bits||n<0||n<=longest)continue;
   const shift=BigInt(a.bits-n);if(a.value>>shift===p.value>>shift){best=base;longest=n}
  }
 }
 return best;
}
export function summarizeRdap(ip,d,source){
 const a=addressBits(ip),lo=addressBits(d?.startAddress),hi=addressBits(d?.endAddress);
 if(!a||!lo||!hi||d?.objectClassName!=='ip network'||lo.bits!==a.bits||hi.bits!==a.bits||lo.value>a.value||hi.value<a.value)return null;
 const str=x=>typeof x==='string'?x.slice(0,200):null;
 // 不返回联系人、电子邮件、电话、地址、原始实体、链接等字段。
 return {available:true,source,handle:str(d.handle),name:str(d.name),type:str(d.type),country:typeof d.country==='string'&&/^[A-Z]{2}$/i.test(d.country)?d.country.toUpperCase():null,startAddress:d.startAddress,endAddress:d.endAddress,ipVersion:a.bits===32?'v4':'v6',status:Array.isArray(d.status)?d.status.filter(x=>typeof x==='string').slice(0,10).map(str):[]};
}
export async function lookupRdap(ip,readJson,fetcher=fetch){
 const a=addressBits(ip);if(!a)return {available:false,reason:'IP 地址无效'};
 const signal=AbortSignal.timeout(9000);
 const options={redirect:'manual',signal,headers:{Accept:'application/rdap+json, application/json'}};
 try{
  const bootstrap=await fetcher('https://data.iana.org/rdap/ipv'+(a.bits===32?'4':'6')+'.json',options);
  if(!bootstrap.ok)return {available:false,reason:'IANA 注册表不可用'};
  const base=selectRdapBase(ip,await readJson(bootstrap,262144));if(!base)return {available:false,reason:'未找到受支持的登记机构'};
  const address=canonical(ip).replace(/^\[|\]$/g,'');
  let url=base+'ip/'+address;
  const allowed=new Set([...bases].map(x=>x+'ip/'+address));
  // 重定向只允许同一个地址、已知 RIR、HTTPS，拒绝任意 URL 和非标准端口。
  for(let i=0;i<3;i++){
   const response=await fetcher(url,options);
   if([301,302,307,308].includes(response.status)){
    const location=response.headers.get('Location');await response.body?.cancel();
    if(!location)break;
    const next=new URL(location,url);
    if(next.search||next.hash||next.username||next.password||!allowed.has(next.href))break;
    url=next.href;continue;
   }
   if(!response.ok)return {available:false,reason:'登记机构 HTTP '+response.status};
   const result=summarizeRdap(ip,await readJson(response,524288),new URL(url).hostname);
   return result||{available:false,reason:'登记范围不包含本次出口或响应无效'};
  }
  return {available:false,reason:'登记机构重定向未通过安全校验'};
 }catch{return {available:false,reason:'RDAP 查询不可用或超时'}}
}
