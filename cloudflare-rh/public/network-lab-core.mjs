// 纯计算：无网络、无持久化。浏览器与回归测试共用。
export function canonical(v){
 if(typeof v!=='string'||v.length>64||!/^[0-9a-f:.]+$/i.test(v))return null;
 if(/^\d{1,3}(?:\.\d{1,3}){3}$/.test(v)&&v.split('.').every(x=>Number(x)<=255))return v.split('.').map(Number).join('.');
 if(!v.includes(':'))return null;
 try{return new URL('http://['+v+']/').hostname.toLowerCase()}catch{return null}
}
export function compareRoutes(values){
 const ips=values.map(canonical).filter(Boolean),v4=ips.filter(x=>!x.startsWith('[')),v6=ips.filter(x=>x.startsWith('['));
 const ipv4=new Set(v4).size,ipv6=new Set(v6).size,comparable=v4.length>=2||v6.length>=2;
 return {ipv4,ipv6,observations:ips.length,comparable,multiple:comparable?(ipv4>1||ipv6>1):null};
}
export function percentile(values,p){
 const a=values.filter(x=>Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);
 if(!a.length)return null;
 const i=(a.length-1)*Math.max(0,Math.min(1,p)),lo=Math.floor(i),hi=Math.ceil(i);
 return a[lo]+(a[hi]-a[lo])*(i-lo);
}
export function latencyStats(samples){
 const good=samples.filter(x=>Number.isFinite(x)&&x>=0),pairs=[];
 for(let i=1;i<samples.length;i++)if(Number.isFinite(samples[i])&&samples[i]>=0&&Number.isFinite(samples[i-1])&&samples[i-1]>=0)pairs.push(Math.abs(samples[i]-samples[i-1]));
 return {samples:good.length,failures:samples.length-good.length,latency:percentile(good,.5),p95:percentile(good,.95),jitter:pairs.length?pairs.reduce((a,b)=>a+b,0)/pairs.length:null};
}
export function throughput(bytes,elapsedMs){return Number.isFinite(bytes)&&bytes>0&&Number.isFinite(elapsedMs)&&elapsedMs>0?bytes*8/elapsedMs/1000:null}
export function dnsResults(data){
 if(!Array.isArray(data))throw Error('DNS 响应格式异常');
 if(data.some(x=>x?.type==='error'))throw Error('DNS 服务返回错误');
 const seen=new Map();
 for(const x of data){const ip=canonical(x?.ip);if(x?.type==='dns'&&ip&&!seen.has(ip)&&seen.size<30)seen.set(ip,{ip:x.ip,country:String(x.country||'').slice(0,100),asn:String(x.asn||'').slice(0,100)})}
 return [...seen.values()];
}
export function riskData(d){
 if(!d||!Number.isFinite(d.score)||d.score<0||d.score>100)return null;
 const str=x=>typeof x==='string'?x.slice(0,200):null;
 const bool=x=>typeof x==='boolean'?x:null;
 const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
 const flags=Object.fromEntries(['proxy','vpn','tor','datacenter','mobile'].map(k=>[k,bool(d.flags?.[k])]));
 const listed=count(d.blacklist?.listed),checked=count(d.blacklist?.checked);
 return {available:true,score:d.score,type:str(d.type),flags,blacklist:listed!==null&&checked!==null&&listed<=checked?{listed,checked}:null,data_complete:bool(d.data_complete),missing:Array.isArray(d.missing)?d.missing.filter(x=>typeof x==='string').slice(0,20).map(str):[],sources:count(d.sources),data_as_of:str(d.data_as_of),degraded:bool(d.degraded),factors:Array.isArray(d.factors)?d.factors.slice(0,20).filter(x=>x&&typeof x==='object').map(x=>({label:str(x.label??x.reason)??'来源未说明',points:Number.isFinite(x.points)?x.points:null})):[]};
}
export function reportMarkdown(r){
 const v=x=>x===null||x===undefined?'未检测':String(x);
 const q=r.quality||{},e=r.environment||{},p=r.observedAddressCounts||{};
 return ['# RHMath 网络诊断（脱敏）','时间：'+v(r.at),'模式：'+v(r.mode),'','- IP 情报：'+(r.ipIntel?.available?'已返回':'未获得'),'- DNS 解析器数量：'+v(e.dnsResolverCount),'- IPv4 / IPv6 出口数量：'+v(p.ipv4)+' / '+v(p.ipv6),'- HTTP 中位延迟：'+v(q.latency)+' ms','- HTTP P95 延迟：'+v(q.p95)+' ms','- 下载 / 上传估计：'+v(q.down)+' / '+v(q.up)+' Mbps','- HTTP 请求失败：'+v(q.failures),'','说明：HTTP 请求失败不代表 IP 包丢失；结果不含 IP、组织、候选地址。'].join('\n');
}
