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
 r=sanitizeReport(r);
 const v=x=>x===null||x===undefined?'未检测':String(x);
 const q=r.quality||{},e=r.environment||{},p=r.observedAddressCounts||{};
 return ['# RHMath 网络诊断（脱敏）','时间：'+v(r.at),'模式：'+v(r.mode),'','- IP 情报：'+(r.ipIntel?.available?'已返回':'未获得'),'- DNS 解析器数量：'+v(e.dnsResolverCount),'- IPv4 / IPv6 出口数量：'+v(p.ipv4)+' / '+v(p.ipv6),'- HTTP 中位延迟：'+v(q.latency)+' ms','- HTTP P95 延迟：'+v(q.p95)+' ms','- 下载 / 上传估计：'+v(q.down)+' / '+v(q.up)+' Mbps','- HTTP 请求失败：'+v(q.failures),'','说明：HTTP 请求失败不代表 IP 包丢失；结果不含 IP、组织、候选地址。'].join('\n');
}

// 只在两个数据源观测到同一地址时比较地理与 ASN，避免将分流误判为数据库冲突。
export function compareGeo(edge,other){
 const a=canonical(edge?.ip),b=canonical(other?.ip);
 if(!a||!b)return {state:'unknown',country:null,asn:null};
 if(a!==b)return {state:'different-exit',country:null,asn:null};
 const country=x=>typeof x==='string'&&/^[a-z]{2}$/i.test(x)?x.toUpperCase():null;
 const asn=x=>{if(!/^\s*(?:AS)?\d+\s*$/i.test(String(x??'')))return null;const n=Number(String(x).replace(/AS/i,'').trim());return Number.isSafeInteger(n)&&n>0?n:null};
 const c1=country(edge.country),c2=country(other.country_code),a1=asn(edge.asn),a2=asn(other.asn);
 return {state:'same-exit',country:c1&&c2?c1===c2:null,asn:a1&&a2?a1===a2:null};
}
export function routeObservation(name,value,expected=null){
 const ip=canonical(value);
 if(!ip)throw Object.assign(Error('未返回有效 IP'),{code:'invalid-response'});
 const family=ip.startsWith('[')?6:4;
 if(expected&&family!==expected)throw Object.assign(Error('地址族与探测端点不符'),{code:'family-mismatch'});
 return {name,value:String(value).trim(),family};
}
// 不将第三方错误文本、地址、组织、浏览器指纹或原始情报写入导出报告。
export function sanitizeReport(r){
 r=r&&typeof r==='object'?r:{};
 const n=x=>Number.isFinite(x)&&x>=0?x:null;
 const stats=q=>q?{samples:n(q.samples),failures:n(q.failures),latency:n(q.latency),p95:n(q.p95),jitter:n(q.jitter)}:null;
 const q=r.quality;
 const samples=xs=>Array.isArray(xs)?xs.slice(0,16).filter(x=>x&&typeof x==='object').map(x=>({bytes:n(x.bytes),mbps:n(x.mbps),failure:failureCode(x.failure)})):[];
 const status=x=>['ok','unavailable','not-authorized','no-data'].includes(x)?x:'unavailable';
 const bool=x=>typeof x==='boolean'?x:null;
 const paths=['IPv4 · ipify','IPv6 · ipify','双栈 · ipify','Cloudflare · trace','IPv4 · IP.SB','IPv6 · IP.SB','IP.SB · GeoIP'];
 return {schema:3,mode:r.mode==='full'?'full':'quick',at:typeof r.at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.at)?r.at:null,ipIntel:{available:r.ipIntel?.available===true,complete:bool(r.ipIntel?.complete)},environment:{webrtcStatus:status(r.environment?.webrtcStatus),dns:status(r.environment?.dns),dnsResolverCount:n(r.environment?.dnsResolverCount)},quality:q?{...stats(q),down:n(q.down),up:n(q.up),downloadLoaded:stats(q.downloadLoaded),uploadLoaded:stats(q.uploadLoaded),downSamples:samples(q.downSamples),upSamples:samples(q.upSamples)}:null,paths:Array.isArray(r.paths)?r.paths.filter(p=>p&&paths.includes(p.source)).slice(0,paths.length).map(p=>({source:p.source,ok:p.ok===true,elapsedMs:p.ok===true?n(p.elapsedMs):null,family:p.ok===true&&[4,6].includes(p.family)?p.family:null,failure:p.ok===true?null:failureCode(p.failure)})):[],observedAddressCounts:{ipv4:n(r.observedAddressCounts?.ipv4),ipv6:n(r.observedAddressCounts?.ipv6)},sameFamilyMultipleExits:bool(r.sameFamilyMultipleExits),geoComparison:{country:bool(r.geoComparison?.country),asn:bool(r.geoComparison?.asn)}};
}

// 历史文件必须是版本化报告；不信任导入字段，不保存原始内容。
export function importReport(text){
 if(typeof text!=='string'||text.length>131072)throw Error('报告大小超过限制');
 let r;try{r=JSON.parse(text)}catch{throw Error('报告不是有效 JSON')}
 if(!r||typeof r!=='object'||Array.isArray(r)||![2,3].includes(r.schema)||!['quick','full'].includes(r.mode)||typeof r.at!=='string'||!Number.isFinite(Date.parse(r.at))||(r.quality!==null&&(typeof r.quality!=='object'||Array.isArray(r.quality))))throw Error('不支持的报告格式');
 const safe=sanitizeReport(r);if(!safe.at)throw Error('报告时间格式无效');
 return safe;
}
export function compareReports(current,baseline){
 if(!current||!baseline)return null;
 const sameMode=current.mode===baseline.mode;
 const delta=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?a-b:null;
 const cq=current.quality||{},bq=baseline.quality||{};
 return {sameMode,latency:sameMode?delta(cq.latency,bq.latency):null,p95:sameMode?delta(cq.p95,bq.p95):null,jitter:sameMode?delta(cq.jitter,bq.jitter):null,down:sameMode?delta(cq.down,bq.down):null,up:sameMode?delta(cq.up,bq.up):null,dnsResolvers:delta(current.environment?.dnsResolverCount,baseline.environment?.dnsResolverCount),ipv4:delta(current.observedAddressCounts?.ipv4,baseline.observedAddressCounts?.ipv4),ipv6:delta(current.observedAddressCounts?.ipv6,baseline.observedAddressCounts?.ipv6)};
}
export function reportCSV(report){
 const r=sanitizeReport(report),q=r.quality||{},n=x=>Number.isFinite(x)?String(x):'';
 const rows=[['metric','value','unit'],['latency_median',n(q.latency),'ms'],['latency_p95',n(q.p95),'ms'],['jitter',n(q.jitter),'ms'],['download',n(q.down),'Mbps'],['upload',n(q.up),'Mbps'],['http_success',n(q.samples),'count'],['http_failure',n(q.failures),'count'],['dns_resolvers',n(r.environment.dnsResolverCount),'count'],['ipv4_exits',n(r.observedAddressCounts.ipv4),'count'],['ipv6_exits',n(r.observedAddressCounts.ipv6),'count']];
 return rows.map(x=>x.join(',')).join('\r\n')+'\r\n';
}
// 仅按观测样本计算，未获样本不能被视为 0% 请求失败。
export function requestFailureRate(q){const n=q?.samples,f=q?.failures;return Number.isSafeInteger(n)&&Number.isSafeInteger(f)&&n>=0&&f>=0&&n+f>0?100*f/(n+f):null}

// 仅基于已取得的证据生成提示，不判定账号可用性、代理合法性或泄露。
export function diagnosticHints(r){
 const hints=[],q=r.quality||{},e=r.environment||{},p=r.observedAddressCounts||{};
 if(!r.ipIntel?.available)hints.push('未获得 IP 风险情报，不能据此判定 IP 纯净度。');
 else if(r.ipIntel.complete!==true)hints.push('IP 情报存在缺失，不能据此判定无风险。');
 if(e.dns==='not-authorized')hints.push('DNS 探测未授权；可按需授权后重新检测。');
 else if(e.dns!=='ok')hints.push('DNS 解析器未确认；可能与超时或探测服务有关。');
 else if(e.dnsResolverCount>1)hints.push('观测到多个 DNS 解析器；这是数量差异，不等于 DNS 泄露。');
 if(r.sameFamilyMultipleExits===true)hints.push('同地址族观测到不同公网出口；可检查代理分流或多链路策略。');
 else if(r.sameFamilyMultipleExits===null)hints.push('同地址族可比样本不足，不能确定出口一致。');
 if(p.ipv6===0)hints.push('未观测到 IPv6 公网出口，不代表系统一定未启用 IPv6。');
 if(r.geoComparison?.country===false||r.geoComparison?.asn===false)hints.push('同一 IP 的归属数据库结果不同；需结合官方登记与更新时间核对。');
 if(!Number.isFinite(q.down)||!Number.isFinite(q.up))hints.push('测速样本不足或失败，建议检查本站接口或稍后手动重试。');
 const failure=requestFailureRate(q);if(failure>0)hints.push('HTTP 请求存在失败；请结合超时和限流排查，不能视为真实 IP 丢包。');
 if(Number.isFinite(q.latency))for(const [label,s] of [['下载',q.downloadLoaded],['上传',q.uploadLoaded]])if(Number.isFinite(s?.latency)&&s.latency-q.latency>100)hints.push(label+'负载期间观测延迟比空载高超过 100 ms（诊断提示阈值），可检查链路排队。');
 return hints.length?hints:['本轮已取得的样本未触发上述诊断提示；不代表所有网络问题均已排除。'];
}
export function reportImageRows(report){
 const r=sanitizeReport(report),q=r.quality||{},e=r.environment,p=r.observedAddressCounts;
 const n=(x,unit)=>Number.isFinite(x)?x.toFixed(1)+' '+unit:'未检测';
 const status=x=>({ok:'已观测',unavailable:'未取得','not-authorized':'未授权','no-data':'无样本'}[x]||'未取得');
 return [['报告时间',r.at||'未取得'],['检测模式',r.mode==='full'?'进阶':'快速'],['IP 情报',r.ipIntel.available?'已返回'+(r.ipIntel.complete===true?'（来源报告完整）':'（完整性未确认）'):'未获得'],['DNS / WebRTC',status(e.dns)+' / '+status(e.webrtcStatus)],['DNS 解析器数量',n(e.dnsResolverCount,'个')],['IPv4 / IPv6 出口数量',(p.ipv4??'—')+' / '+(p.ipv6??'—')],['同族出口差异',r.sameFamilyMultipleExits===true?'观察到差异':r.sameFamilyMultipleExits===false?'样本未见差异':'样本不足'],['HTTP 中位延迟',n(q.latency,'ms')],['HTTP P95 延迟',n(q.p95,'ms')],['抖动',n(q.jitter,'ms')],['下载估计',n(q.down,'Mbps')],['上传估计',n(q.up,'Mbps')],['HTTP 请求失败率',n(requestFailureRate(q),'%')],['真实 IP 丢包率','未检测']];
}

// 固定探测点的成功计数与实际 HTTP 耗时，不把探测失败判为目标网站不可访问。
export function connectivitySummary(paths){
 const safe=Array.isArray(paths)?paths.filter(x=>x&&typeof x==='object'):[];
 const ok=safe.filter(x=>x.ok===true),latencies=ok.map(x=>x.elapsedMs);
 return {attempted:safe.length,success:ok.length,failed:safe.length-ok.length,median:percentile(latencies,.5)};
}

// 固定错误分类：不存储请求 URL、上游错误文本或地址。
export function failureCode(value){
 return ['timeout','cancelled','rate-limited','unavailable','http-error','network-or-cors','invalid-response','size-limit','size-mismatch','family-mismatch','unknown'].includes(value)?value:null;
}
export function classifyFailure(error){
 const code=failureCode(error?.code);if(code)return code;
 if(error?.name==='AbortError'||error?.name==='TimeoutError')return 'timeout';
 if(error?.name==='SyntaxError')return 'invalid-response';
 if(error?.name==='TypeError')return 'network-or-cors';
 return 'unknown';
}
export function failureLabel(code){
 return ({timeout:'超时',cancelled:'已取消','rate-limited':'请求限流（429）',unavailable:'服务暂不可用（503）','http-error':'HTTP 请求失败','network-or-cors':'网络或 CORS 失败','invalid-response':'响应格式异常','size-limit':'响应超过大小限制','size-mismatch':'载荷字节数不符','family-mismatch':'地址族不匹配',unknown:'原因未确认'})[failureCode(code)]||'未取得';
}
