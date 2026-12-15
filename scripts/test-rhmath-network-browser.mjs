import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {chromium} from 'playwright';
import {networkLab} from '../cloudflare-rh/src/network-lab.mjs';
const root=new URL('../cloudflare-rh/public/',import.meta.url);
const files={'/network-lab.html':'text/html; charset=utf-8','/network-lab.js':'text/javascript; charset=utf-8','/network-lab-core.mjs':'text/javascript; charset=utf-8'};
const sourceHeaders=await readFile(new URL('_headers',root),'utf8');
const csp=sourceHeaders.split('/network-lab.html\n')[1].match(/Content-Security-Policy: ([^\n]+)/)[1];
let apiCalls=0,delay=false,failDownload=false;
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://'+req.headers.host);
 if(files[url.pathname]){res.writeHead(200,{'Content-Type':files[url.pathname],'Content-Security-Policy':csp,'Cache-Control':'no-store'});res.end(await readFile(new URL(url.pathname.slice(1),root)));return}
 if(url.pathname.startsWith('/api/network-lab/')){
  apiCalls++;if(failDownload&&url.pathname==='/api/network-lab/download'&&url.searchParams.get('bytes')==='65536'){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"fixture unavailable"}');return}if(delay)await new Promise(r=>setTimeout(r,600));
  const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(','):v);
  headers.set('CF-Connecting-IP','203.0.113.7');
  const opts={method:req.method,headers};if(req.method==='POST'){opts.body=Readable.toWeb(req);opts.duplex='half'}
  const request=new Request(url,opts);Object.defineProperty(request,'cf',{value:{country:'US',asn:123,asOrganization:'Fixture ISP',timezone:'UTC',colo:'TEST'}});
  const limiter={limit:async()=>({success:true})};
  const result=await networkLab(request,{NETWORK_LAB_REQUEST_LIMITER:limiter,NETWORK_LAB_TRANSFER_LIMITER:limiter});
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));return;
 }
 res.writeHead(404);res.end();
}catch(e){if(!res.headersSent)res.writeHead(500);res.end('Fixture server error');console.error(e)}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true});const origin='http://127.0.0.1:'+server.address().port;
 for(const viewport of [{width:1280,height:900},{width:360,height:800},{width:320,height:720}]){
  const context=await browser.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],external=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async route=>{if(!route.request().url().startsWith(origin+'/')){external.push(route.request().url());await route.abort()}else await route.continue()});
  const before=apiCalls;
  await page.goto(origin+'/network-lab.html');await page.waitForFunction(()=>document.querySelector('#summary').innerText.includes('尚未检测'));
  assert.equal(apiCalls,before,'无用户操作不得发起检测');
  await page.locator('#run').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('检测结束'),null,{timeout:30000});
  assert.equal(external.length,0,'未授权不得访问第三方');
  assert.ok((await page.locator('#ip').innerText()).includes('203.0.113.7'));
  assert.equal(await page.locator('#latencyChart meter').count(),5);
  assert.equal(await page.locator('#downChart meter').count(),1);
  assert.equal(await page.locator('#upChart meter').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'移动端不允许横向溢出');
  const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise;
  const text=await readFile(await download.path(),'utf8');const report=JSON.parse(text);
  assert.equal(report.schema,3);assert.equal(report.environment.dns,'not-authorized');assert.equal(report.quality.samples,5);assert.ok(report.quality.down>0);assert.ok(report.quality.up>0);assert.ok(!text.includes('203.0.113.7'));assert.ok(!text.includes('Fixture ISP'));
  assert.ok((await page.locator('#hints').innerText()).includes('未获得 IP 风险情报'));
  const pngPromise=page.waitForEvent('download');await page.locator('#png').click();const png=await pngPromise;const pngData=await readFile(await png.path());assert.equal(pngData.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.ok(pngData.length>1000);
  await page.locator('#useCurrent').click();assert.ok((await page.locator('#comparison').innerText()).includes('同模式'));
  const csvPromise=page.waitForEvent('download');await page.locator('#csv').click();const csv=await csvPromise;const csvText=await readFile(await csv.path(),'utf8');assert.ok(csvText.includes('latency_median'));assert.ok(!csvText.includes('203.0.113.7'));
  await page.locator('#baselineFile').setInputFiles({name:'baseline.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...report,mode:'full'}))});
  await page.waitForFunction(()=>document.querySelector('#comparison').innerText.includes('模式不同'));
  await page.locator('#baselineFile').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('bad json')});
  await page.waitForFunction(()=>document.querySelector('#importStatus').innerText.includes('导入失败'));
  await page.locator('#clearBaseline').click();assert.ok((await page.locator('#baselineInfo').innerText()).includes('未选择'));
  delay=true;await page.locator('#run').click();await page.locator('#stop').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('已停止'),null,{timeout:15000});delay=false;
  assert.equal(await page.locator('#export').isDisabled(),true);assert.equal(await page.locator('#latencyChart meter').count(),0);
  if(viewport.width===1280){
   // 授权分支只用固定测试响应，不将真实出口发往第三方。
   await page.unroute('**/*');
   await page.addInitScript(()=>{Object.defineProperty(window,'RTCPeerConnection',{value:undefined,configurable:true})});
   const seen=[];
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin===origin){await route.continue();return}
    seen.push(url.hostname);
    const headers={'access-control-allow-origin':'*','cache-control':'no-store'};
    const json=body=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
    if(url.hostname==='api.ipify.org'||url.hostname==='api64.ipify.org')return json({ip:'203.0.113.7'});
    if(url.hostname==='api6.ipify.org')return json({ip:'203.0.113.7'}); // 故意错误地址族
    if(url.hostname==='www.cloudflare.com')return route.fulfill({status:429,headers,body:'fixture limit'});
    if(url.hostname==='api-ipv4.ip.sb')return route.fulfill({status:200,headers,body:'203.0.113.8'});
    if(url.hostname==='api-ipv6.ip.sb')return route.fulfill({status:200,headers,body:'2001:db8::1'});
    if(url.hostname==='api.ip.sb')return json({ip:'203.0.113.7',country_code:'US',asn:123});
    if(url.hostname==='bash.ws')return json([{type:'dns',ip:'192.0.2.53',country:'US',asn:'AS123'}]);
    if(url.hostname.endsWith('.bash.ws'))return route.fulfill({status:204,headers});
    await route.abort();
   });
   await page.reload();await page.waitForFunction(()=>document.querySelector('#summary').innerText.includes('尚未检测'));
   await page.locator('#consent').check();await page.locator('#rdap').check();await page.locator('#intel').check();
   await page.locator('#mode').selectOption('full');failDownload=true;
   try{await page.locator('#run').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('检测结束'),null,{timeout:60000})}finally{failDownload=false}
   assert.equal(await page.locator('#latencyChart meter').count(),8);assert.equal(await page.locator('#downChart meter').count(),5);assert.equal(await page.locator('#upChart meter').count(),4);
   assert.ok((await page.locator('#routes').innerText()).includes('5 / 7'));assert.ok((await page.locator('#routes').innerText()).includes('地址族不匹配'));assert.ok((await page.locator('#routes').innerText()).includes('请求限流'));
   assert.ok((await page.locator('#env').innerText()).includes('192.0.2.53'));assert.ok(seen.includes('bash.ws'));
   const event=page.waitForEvent('download');await page.locator('#export').click();const raw=await readFile(await (await event).path(),'utf8');const full=JSON.parse(raw);
   assert.equal(full.mode,'full');assert.equal(full.paths.length,7);assert.equal(full.paths.filter(x=>x.ok).length,5);assert.equal(full.paths.find(x=>x.source==='IPv6 · ipify').failure,'family-mismatch');
   assert.equal(full.paths.find(x=>x.source==='Cloudflare · trace').failure,'rate-limited');assert.equal(full.quality.downSamples[0].failure,'unavailable');assert.equal(full.environment.dnsResolverCount,1);
   for(const privateValue of ['203.0.113.7','203.0.113.8','2001:db8::1','192.0.2.53','fixture limit','Fixture ISP'])assert.ok(!raw.includes(privateValue),privateValue);
  }
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('Chromium 桌面、360px/320px 移动端：真实本地 API、未授权无外联、授权探测固定响应、进阶测速、失败分类、脱敏导出及取消流程通过');
}finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
