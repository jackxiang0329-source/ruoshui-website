import {canonical,compareRoutes,latencyStats,percentile,throughput,dnsResults,reportMarkdown,compareGeo,routeObservation,sanitizeReport,importReport,compareReports,reportCSV,requestFailureRate,diagnosticHints,reportImageRows,connectivitySummary} from './network-lab-core.mjs';
const $=id=>document.getElementById(id);
const groups=['summary','ip','env','speed','routes','registration','hints'];
let active=null, report=null, baseline=null, prior=null;
function render(group,rows){const el=$(group);el.replaceChildren();for(const [key,val] of Object.entries(rows)){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=String(val??'未检测');el.append(dt,dd)}}
const unknown='未检测 / 无可用数据';
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):unknown;
const unit=(n,u)=>Number.isFinite(n)?fmt(n)+' '+u:unknown;
const ipText=v=>typeof v==='string'&&v.length<=64&&/^[0-9a-f:.]+$/i.test(v)&&(/[.:]/.test(v))?v:null;
async function req(url,signal,options={}){const {read='json',maxBytes=131072,...fetchOptions}=options;const controller=new AbortController(),abort=()=>controller.abort();if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,10000);try{const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',...fetchOptions,signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);const max=maxBytes;if(Number(r.headers.get('Content-Length')||0)>max)throw Error('响应超出大小限制');const reader=r.body?.getReader();if(!reader)throw Error('响应为空');const decoder=new TextDecoder();let count=0,text='';try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>max)throw Error('响应超出大小限制');if(read!=='bytes')text+=decoder.decode(value,{stream:true})}if(read==='bytes')return {byteLength:count};text+=decoder.decode();return read==='text'?text:JSON.parse(text)}finally{await reader.cancel().catch(()=>{})}}finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}}
const settled=async fn=>{try{return {ok:true,value:await fn()}}catch(e){return {ok:false,error:e.name==='AbortError'?'超时或取消':String(e.message||e).slice(0,100)}}};
async function rtc(signal){if(!globalThis.RTCPeerConnection)return {status:'浏览器不支持',public:[]};const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});const seen=new Set(),types=new Set();let status='候选收集超时';try{await new Promise((resolve,reject)=>{let done=false;const end=(s,e)=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);status=s;e?reject(e):resolve()};const abort=()=>end('取消',new Error('取消'));const timer=setTimeout(()=>end('候选收集超时'),6500);signal.addEventListener('abort',abort,{once:true});if(signal.aborted){abort();return}pc.onicecandidate=e=>{if(!e.candidate){end('候选收集结束');return}const c=e.candidate;const parts=c.candidate.split(' '),type=c.type||parts[parts.indexOf('typ')+1];types.add(type||'unknown');if(type==='srflx'){const v=ipText(c.address||parts[4]);if(v)seen.add(v)}};pc.createDataChannel('diagnostic');pc.createOffer().then(o=>pc.setLocalDescription(o)).catch(e=>end('失败',e))});return {status,public:[...seen],types:[...types]}}finally{pc.close()}}
// 参考 macvk/dnsleaktest 的公开权威 DNS 探测协议，独立浏览器实现。
async function dnsProbe(signal){
 const n=crypto.getRandomValues(new Uint32Array(1))[0];
 const id=String(100000000+n%900000000);
 const probes=Array.from({length:8},(_,i)=>new Promise(resolve=>{
  const image=new Image();let timer;let done=false;
  const end=()=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',end);image.onload=image.onerror=null;image.removeAttribute('src');resolve()};
  image.onload=image.onerror=end;timer=setTimeout(end,3500);
  signal.addEventListener('abort',end,{once:true});if(signal.aborted){end();return}
  image.referrerPolicy='no-referrer';image.src='https://'+(i+1)+'.'+id+'.bash.ws/';
 }));
 await Promise.all(probes);if(signal.aborted)throw Error('已取消');
 const data=await req('https://bash.ws/dnsleak/test/'+id+'?json=2',signal);
 const resolvers=dnsResults(data);
 return {resolvers,status:resolvers.length?'已观测解析器':'未观测到解析器，无法判定'};
}
const routeSources=[['IPv4 · ipify','https://api.ipify.org?format=json','json',4],['IPv6 · ipify','https://api6.ipify.org?format=json','json',6],['双栈 · ipify','https://api64.ipify.org?format=json','json'],['Cloudflare · trace','https://www.cloudflare.com/cdn-cgi/trace','trace'],['IPv4 · IP.SB','https://api-ipv4.ip.sb/ip','text',4],['IPv6 · IP.SB','https://api-ipv6.ip.sb/ip','text',6],['IP.SB · GeoIP','https://api.ip.sb/geoip','json']];
async function routes(signal){return Promise.all(routeSources.map(async ([name,url,kind,family])=>{const started=performance.now();const result=await settled(async()=>{const body=await req(url,signal,{read:kind==='json'?'json':'text'});const value=kind==='trace'?body.split('\n').find(l=>l.startsWith('ip='))?.slice(3):kind==='text'?body.trim():body?.ip;return {...routeObservation(name,value,family),geo:name==='IP.SB · GeoIP'?{ip:value,country_code:body.country_code,asn:body.asn,isp:body.isp,timezone:body.timezone}:null}});return result.ok?{ok:true,...result.value,elapsedMs:performance.now()-started}:{name,...result}}))}
function refreshComparison(){const cmp=compareReports(report,baseline);$('baselineInfo').textContent=baseline?'基准：'+baseline.at+' · '+(baseline.mode==='full'?'进阶':'快速'):'未选择基准';$('usePrior').disabled=!prior||!!active;$('useCurrent').disabled=!report||!!active;$('clearBaseline').disabled=!baseline;$('csv').disabled=!report||!!active;$('png').disabled=!report||!!active;const diff=(x,u)=>Number.isFinite(x)?(x>0?'+':'')+fmt(x)+' '+u:unknown;render('comparison',cmp?{'测速模式':cmp.sameMode?'同模式，可参考对比':'模式不同，测速差值不计算','中位延迟变化':diff(cmp.latency,'ms'),'P95 延迟变化':diff(cmp.p95,'ms'),'抖动变化':diff(cmp.jitter,'ms'),'下载速度变化':diff(cmp.down,'Mbps'),'上传速度变化':diff(cmp.up,'Mbps'),'DNS 解析器数量变化':diff(cmp.dnsResolvers,'个'),'IPv4 出口数量变化':diff(cmp.ipv4,'个'),'IPv6 出口数量变化':diff(cmp.ipv6,'个')}:{'状态':'完成一次检测并选择基准后显示差值'});}
function progress(stage,done,total){$('phase').textContent=stage;$('progress').max=total;$('progress').value=done}
function chart(target,rows,unit){
 const root=$(target);root.replaceChildren();const values=rows.map(x=>x.value).filter(x=>Number.isFinite(x)&&x>=0);const max=Math.max(1,...values);
 for(const row of rows){const item=document.createElement('div'),label=document.createElement('span'),bar=document.createElement('meter'),number=document.createElement('span');item.className='chart-row';label.textContent=row.name;number.textContent=Number.isFinite(row.value)?fmt(row.value)+' '+unit:'未取得';bar.min=0;bar.max=max;bar.value=Number.isFinite(row.value)?row.value:0;bar.setAttribute('aria-label',row.name);if(!Number.isFinite(row.value))bar.hidden=true;item.append(label,bar,number);root.append(item)}
}
async function quality(signal,mode){
 const samples=[],downSamples=[],upSamples=[],loadedDown=[],loadedUp=[];let step=0;const total=mode==='full'?17:7;progress('网络质量 · 空载延迟',0,total);
 const ping=async()=>{const t=performance.now();const r=await settled(()=>req('/api/network-lab/ping?i='+crypto.getRandomValues(new Uint32Array(1))[0],signal,{read:'text'}));return r.ok&&r.value==='ok'?performance.now()-t:null};
 for(let i=0;i<(mode==='full'?8:5)&&!signal.aborted;i++){samples.push(await ping());progress('网络质量 · 空载延迟',++step,total);chart('latencyChart',samples.map((value,i)=>({name:'样本 '+(i+1),value})),'ms')}
 const measure=async(size,upload,loaded)=>{
  const payload=upload?new Uint8Array(size):null;if(payload)for(let i=0;i<payload.length;i+=65536)crypto.getRandomValues(payload.subarray(i,i+65536));const t=performance.now();const path='/api/network-lab/'+(upload?'upload':'download')+'?bytes='+size;
  const transfer=settled(()=>req(path,signal,upload?{method:'POST',body:payload,headers:{'Content-Type':'application/octet-stream'},read:'json'}:{read:'bytes',maxBytes:size}));
  let sample=null,finished=false;
  if(mode==='full')sample=ping().then(value=>({value,overlap:!finished}));
  const r=await transfer;finished=true;const elapsed=performance.now()-t;
  if(sample){const s=await sample;if(s.overlap)loaded.push(s.value)}
  if(!r.ok)return null;
  const actual=upload?r.value.received:r.value.byteLength;
  return actual===size?throughput(actual,elapsed):null;
 };
 const downSizes=mode==='full'?[65536,262144,1048576,4194304,4194304]:[1048576];
 const upSizes=mode==='full'?[65536,262144,1048576,1048576]:[262144];
 for(const n of downSizes){if(signal.aborted)break;downSamples.push({bytes:n,mbps:await measure(n,false,loadedDown)});progress('网络质量 · 下载测量',++step,total);chart('downChart',downSamples.map(x=>({name:(x.bytes/1024)+' KiB',value:x.mbps})),'Mbps')}
 for(const n of upSizes){if(signal.aborted)break;upSamples.push({bytes:n,mbps:await measure(n,true,loadedUp)});progress('网络质量 · 上传测量',++step,total);chart('upChart',upSamples.map(x=>({name:(x.bytes/1024)+' KiB',value:x.mbps})),'Mbps')}
 const maxRate=rows=>percentile(rows.filter(x=>x.bytes>=262144).map(x=>x.mbps),.75);
 return {...latencyStats(samples),down:maxRate(downSamples),up:maxRate(upSamples),downloadLoaded:latencyStats(loadedDown),uploadLoaded:latencyStats(loadedUp),downSamples,upSamples};
}
async function run(){if(active)return;const controller=new AbortController();active=controller;const signal=controller.signal;if(report)prior=report;report=null;refreshComparison();for(const x of ['latencyChart','downChart','upChart'])$(x).replaceChildren();progress('IP、环境和出口探测',0,1);$('run').disabled=true;$('stop').disabled=false;$('export').disabled=true;groups.forEach(g=>render(g,{'状态':'检测中…'}));$('status').textContent='正在检测';const external=$('consent').checked,intel=$('intel').checked,rdap=$('rdap').checked,mode=$('mode').value;$('markdown').disabled=true;$('print').disabled=true;
try{
 const [base,paths,web,risk,dns,registration]=await Promise.all([settled(()=>req('/api/network-lab/info',signal)),external?routes(signal):[],external?settled(()=>rtc(signal)):{ok:false,error:'未授权'},intel?settled(()=>req('/api/network-lab/intel',signal,{method:'POST'})):{ok:false,error:'未授权'},external?settled(()=>dnsProbe(signal)):{ok:false,error:'未授权'},rdap?settled(()=>req('/api/network-lab/rdap',signal,{method:'POST'})):{ok:false,error:'未授权'}]);
 const ready=base.ok&&base.value?.capability?.requestLimiter===true&&base.value?.capability?.transferLimiter===true;
 const qualityResult=signal.aborted||!ready?{ok:false,error:'测速限流尚未配置或状态无法确认'}:await settled(()=>quality(signal,mode));if(signal.aborted){groups.forEach(g=>render(g,{'状态':'已取消'}));$('status').textContent='已停止；不生成部分报告';return}
 const b=base.ok&&base.value&&typeof base.value==='object'?base.value:{},r=risk.ok&&risk.value?.available?risk.value:null, w=web.ok?web.value:null,q=qualityResult.ok?qualityResult.value:null;
 const reg=registration.ok&&registration.value?.available?registration.value:null;
 render('registration',{'状态':reg?'已返回官方登记':registration.value?.reason||registration.error||unknown,'登记机构':reg?.source,'登记名称':reg?.name,'登记标识':reg?.handle,'登记类型':reg?.type,'登记国别':reg?.country,'起始地址':reg?.startAddress,'结束地址':reg?.endAddress,'登记状态':reg?.status?.join(', ')||unknown});
 const cmp=compareRoutes([b.ip,...paths.filter(x=>x.ok).map(x=>x.value)]);const geo=paths.find(x=>x.geo)?.geo;const gc=compareGeo(b,geo);const verdict=x=>x===true?'一致':x===false?'不一致':'未确认';
 render('ip',{'公网 IP':b.ip,'国家 / 地区':b.country,'ASN':b.asn,'运营商':b.asOrganization,'边缘节点':b.colo,'IP.SB 归属交叉核验':gc.state==='different-exit'?'不同出口，不能比较归属':gc.state==='same-exit'?'国家 '+verdict(gc.country)+' / ASN '+verdict(gc.asn):unknown,'IPNET 纯净度':r&&Number.isFinite(r.score)?r.score+' / 100':unknown,'网络类型':r?.type,'黑名单命中 / 查询':r?.blacklist&&Number.isFinite(r.blacklist.listed)&&Number.isFinite(r.blacklist.checked)?r.blacklist.listed+' / '+r.blacklist.checked:unknown,'情报状态':r?(r.data_complete===true?'来源报告完整':'来源数据不完整；不能判为安全'):(risk.value?.reason||risk.error||unknown),'代理 / VPN / Tor':r?['proxy','vpn','tor'].map(k=>k+': '+(r.flags?.[k]===true?'来源标记存在':r.flags?.[k]===false&&r.data_complete===true?'来源未标记':'未知')).join(' · '):unknown,'情报源数量':r?.sources,'数据时间':r?.data_as_of,'缺失字段':r?.missing?.join(', ')||unknown,'评分说明':r?.factors?.map(f=>f.label+' ('+(f.points??'未说明')+')').join('\n')||unknown});
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;const candidates=w?.public||[];render('env',{'浏览器语言':navigator.language,'本机时区':zone,'IP 地理时区':b.timezone,'时区对比':zone&&b.timezone?(zone===b.timezone?'名称一致':'名称不同，可能是正常旅行或别名'):unknown,'WebRTC 状态':w?.status||web.error,'STUN 公网候选':candidates.join('\n')||unknown,'候选类型':w?.types?.join(', ')||unknown,'DNS 探测状态':dns.ok?dns.value.status:dns.error,'DNS 解析器':dns.ok?dns.value.resolvers.map(x=>[x.ip,x.country,x.asn].filter(Boolean).join(' · ')).join('\n')||unknown:unknown,'HTTP 协议':b.httpProtocol,'TLS':b.tlsVersion});
 render('speed',{'HTTP 延迟（中位数）':unit(q?.latency,'ms'),'相邻成功样本变化均值':unit(q?.jitter,'ms'),'HTTP P95 延迟':q&&q.p95!==null?fmt(q.p95)+' ms':unknown,'成功 / 请求失败':q?q.samples+' / '+q.failures:unknown,'HTTP 请求失败率':unit(requestFailureRate(q),'%'),'下载负载下 HTTP 延迟':q?.downloadLoaded?.latency!=null?fmt(q.downloadLoaded.latency)+' ms':unknown,'上传负载下 HTTP 延迟':q?.uploadLoaded?.latency!=null?fmt(q.uploadLoaded.latency)+' ms':unknown,'下载测量样本':q?.downSamples?.map(x=>x.bytes+' B: '+fmt(x.mbps)+' Mbps').join('\n')||unknown,'上传测量样本':q?.upSamples?.map(x=>x.bytes+' B: '+fmt(x.mbps)+' Mbps').join('\n')||unknown,'下载估计':q&&q.down!==null?fmt(q.down)+' Mbps':unknown,'上传估计':q&&q.up!==null?fmt(q.up)+' Mbps':unknown,'IP 包丢包率':'未检测'});
 const coverage=connectivitySummary(paths);const routeRows={'RHMath 边缘':b.ip,'外部探测成功 / 尝试':external?coverage.success+' / '+coverage.attempted:'未授权','成功探测 HTTP 耗时中位数':unit(coverage.median,'ms')};for(const p of paths)routeRows[p.name]=p.ok?p.value+' · IPv'+p.family+' · '+unit(p.elapsedMs,'ms'):p.error;routeRows['同地址族多出口']=!cmp.comparable?'同地址族可比样本不足':cmp.multiple?'观察到多个出口地址':'已观测样本未发现同族差异';routeRows['IPv4 / IPv6']=cmp.ipv4+' / '+cmp.ipv6+' 个不同地址';if(!external)routeRows['外部探测']='未授权';render('routes',routeRows);
 render('summary',{'公网出口':b.ip,'归属':b.country||unknown,'测速接口保护配置':b.capability?b.capability.transferLimiter?'检测到限流绑定（未验证全局限流）':b.capability.strict?'严格模式：未配置时拒绝测速':'未检测到限流绑定；WAF 状态未知':unknown,'IP 情报':r?'已返回情报':'未获得情报','DNS':dns.ok?dns.value.status:dns.error,'下载 / 上传':q&&q.down!==null&&q.up!==null?fmt(q.down)+' / '+fmt(q.up)+' Mbps':unknown,'出口对比':routeRows['同地址族多出口']});
 report=sanitizeReport({schema:3,mode,at:new Date().toISOString(),ipIntel:{available:!!r,complete:r?.data_complete??null},environment:{webrtcStatus:!external?'not-authorized':web.ok?(w?.public?.length?'ok':'no-data'):'unavailable',dns:!external?'not-authorized':dns.ok?(dns.value.resolvers.length?'ok':'no-data'):'unavailable',dnsResolverCount:dns.ok?dns.value.resolvers.length:null},quality:q,paths:paths.map(p=>({source:p.name,ok:p.ok,elapsedMs:p.elapsedMs,family:p.family})),observedAddressCounts:{ipv4:cmp.ipv4,ipv6:cmp.ipv6},sameFamilyMultipleExits:cmp.multiple,geoComparison:gc});render('hints',Object.fromEntries(diagnosticHints(report).map((x,i)=>['提示 '+(i+1),x])));progress('检测结束',1,1);$('export').disabled=false;$('markdown').disabled=false;$('print').disabled=false;$('status').textContent='检测结束；请核对各项未检测及失败原因。';
}catch(e){progress('检测失败',0,1);$('status').textContent='检测失败：'+String(e.message||e);groups.forEach(g=>render(g,{'状态':'本轮未完成'}))}finally{if(signal.aborted){for(const x of ['latencyChart','downChart','upChart'])$(x).replaceChildren();progress('已取消',0,1)}active=null;$('run').disabled=false;$('stop').disabled=true;refreshComparison()}}
$('run').addEventListener('click',run);$('stop').addEventListener('click',()=>active?.abort());addEventListener('pagehide',()=>active?.abort());$('export').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='rhmath-network-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});$('markdown').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([reportMarkdown(report)],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='rhmath-network-report.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});$('print').addEventListener('click',()=>{if(report)window.print()});groups.forEach(g=>render(g,{'状态':'尚未检测'}));
$('usePrior').addEventListener('click',()=>{if(prior&&!active){baseline=prior;refreshComparison()}});
$('useCurrent').addEventListener('click',()=>{if(report&&!active){baseline=report;refreshComparison()}});
$('clearBaseline').addEventListener('click',()=>{baseline=null;refreshComparison()});
$('baselineFile').addEventListener('change',async()=>{const input=$('baselineFile'),file=input.files?.[0];if(!file)return;try{if(file.size>131072)throw Error('报告大小超过限制');baseline=importReport(await file.text());$('importStatus').textContent='已在本页加载脱敏基准'}catch(e){$('importStatus').textContent='导入失败：'+String(e.message||e)}finally{input.value='';refreshComparison()}});
$('csv').addEventListener('click',()=>{if(!report||active)return;const url=URL.createObjectURL(new Blob(['\uFEFF',reportCSV(report)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='rhmath-network-report.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
refreshComparison();


$('png').addEventListener('click',()=>{
 if(!report||active)return;
 try{
  const rows=reportImageRows(report),canvas=document.createElement('canvas'),w=1000,h=200+rows.length*64;
  canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');if(!ctx)throw Error('浏览器不支持 Canvas');
  ctx.fillStyle='#f7faf8';ctx.fillRect(0,0,w,h);ctx.fillStyle='#285548';ctx.fillRect(0,0,w,112);
  ctx.fillStyle='#ffffff';ctx.font='bold 36px system-ui, sans-serif';ctx.fillText('RHMath 网络诊断 · 脱敏报告',40,53);
  ctx.font='22px system-ui, sans-serif';ctx.fillText('仅展示已取得的测量及状态',40,88);
  rows.forEach(([label,value],i)=>{const y=120+i*64;ctx.fillStyle=i%2?'#f0f5f2':'#ffffff';ctx.fillRect(24,y,w-48,60);ctx.font='24px system-ui, sans-serif';ctx.fillStyle='#52645a';ctx.textAlign='left';ctx.fillText(label,48,y+38,350);ctx.fillStyle='#20352d';ctx.textAlign='right';ctx.fillText(value,w-48,y+38,525)});
  ctx.textAlign='left';ctx.fillStyle='#52645a';ctx.font='20px system-ui, sans-serif';ctx.fillText('HTTP 失败率不是 IP 丢包率；报告不包含公网 IP、组织和原始情报。',40,h-40,w-80);
  canvas.toBlob(blob=>{if(!blob){$('exportStatus').textContent='PNG 导出失败';return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='rhmath-network-report.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('exportStatus').textContent='已生成脱敏 PNG'},'image/png');
 }catch(e){$('exportStatus').textContent='PNG 导出失败：'+String(e.message||e)}
});
