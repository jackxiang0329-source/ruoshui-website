// 真实 Chromium 页面交互；所有媒体 API 为明确的同源模拟，无外部媒体下载。
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const require=createRequire(join(process.env.RHMATH_MEDIA_BROWSER_DEPS||process.cwd(),'package.json'));
const {chromium}=require('playwright');
const files=new Map([['/toolbox/media.html','text/html'],['/toolbox/media.js','text/javascript'],['/toolbox/media-queue.js','text/javascript']]);
const calls=[];let configured=true,mode='normal';
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const json=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 if(files.has(path)){res.writeHead(200,{'Content-Type':files.get(path)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'"});res.end(await readFile(new URL('../cloudflare-rh/public'+path,import.meta.url)));return}
 if(path==='/api/media/config')return json({enabled:configured,accessRequired:true});
 if(path==='/api/media/probe')return json({reachable:true,version:'test-only',services:['youtube','bilibili']});
 if(path==='/api/media/resolve'){
  const chunks=[];for await(const c of req)chunks.push(c);const body=JSON.parse(Buffer.concat(chunks));calls.push(body);
  if(req.headers['x-rhmath-media-access']!=='test-access')return json({error:'wrong access'},401);
  if(mode==='limited')return json({error:'rate limit',retryAfter:5},429);
  if(body.url.endsWith('fail')&&mode==='normal')return json({error:'sample failed'},400);
  if(mode==='slow'){setTimeout(()=>{if(!res.destroyed)json({status:'redirect',url:'https://media.example.org/test',filename:'demo.mp4'})},700);return}
  return json({status:'redirect',url:'https://media.example.org/test',filename:'demo.mp4'});
 }
 res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;try{
 browser=await chromium.launch({headless:true});
 const base='http://127.0.0.1:'+server.address().port+'/toolbox/media.html';
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  calls.length=0;mode='normal';configured=true;
  const page=await browser.newPage({viewport});await page.route('**/*',route=>route.request().url().startsWith(base.replace('/toolbox/media.html','')+'/')?route.continue():route.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForFunction(()=>!document.getElementById('resolve').disabled);
  await page.locator('#access').fill('test-access');await page.locator('#consent').check();
  await page.locator('#probe').click();await page.waitForFunction(()=>document.getElementById('probeStatus').textContent.includes('test-only'));
  await page.locator('#url').fill('https://youtube.com/watch?v=one\nhttps://youtube.com/watch?v=one#dup\nhttps://youtube.com/watch?v=fail\nhttps://youtube.com/watch?v=three');
  await page.locator('#resolve').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('本次解析结束'));
  assert.equal(calls.length,3);assert.equal(await page.locator('#results a').count(),2);assert.equal(await page.locator('#results article').count(),3);
  mode='retry';await page.locator('#retry').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('3/3'));assert.equal(calls.length,4);assert.equal(await page.locator('#results a').count(),3);
  await page.getByRole('button',{name:'重新解析此项'}).first().click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('3/3'));assert.equal(calls.length,5);
  mode='limited';await page.locator('#url').fill('https://youtube.com/watch?v=limited\nhttps://youtube.com/watch?v=next');await page.locator('#resolve').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('暂停'));assert.equal(calls.length,6);assert.ok((await page.locator('#results').innerText()).includes('5 秒'));
  // 限流不只提示，必须阻止全部入口；清空仅删除任务，不清除冷却。
  assert.equal(await page.locator('#resolve').isDisabled(),true);
  assert.equal(await page.locator('#retry').isDisabled(),true);
  assert.equal(await page.locator('#probe').isDisabled(),true);
  assert.match(await page.locator('#cooldownStatus').innerText(),/等待 \d+ 秒/);
  await page.evaluate(()=>document.getElementById('mediaForm').dispatchEvent(new Event('submit',{cancelable:true})));
  assert.equal(calls.length,6);
  await page.waitForFunction(()=>!document.getElementById('retry').disabled,{},{timeout:10000});
  assert.equal(calls.length,6,'冷却结束不得自动重试');
  mode='slow';await page.locator('#retry').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('队列解析中'));await page.locator('#cancel').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('队列已停止'));assert.equal(await page.locator('#results a').count(),0);
  await page.locator('#retry').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('队列解析中'));await page.locator('#consent').uncheck();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('队列已停止'));assert.equal(await page.locator('#results a').count(),0);
  await page.locator('#consent').check();await page.locator('#retry').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('队列解析中'));await page.locator('#clear').click();await page.waitForFunction(()=>!document.getElementById('resolve').disabled);assert.equal(await page.locator('#results article').count(),0);assert.equal(await page.locator('#access').inputValue(),'');assert.equal(await page.locator('#status').textContent(),'');assert.equal(await page.locator('#probeStatus').textContent(),'');
  await page.locator('#access').fill('test-access');await page.locator('#consent').check();
  mode='limited';await page.locator('#url').fill('https://youtube.com/watch?v=clear-cooldown');await page.locator('#resolve').click();
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('暂停'));
  const countBeforeClear=calls.length;
  await page.locator('#clear').click();
  await page.locator('#access').fill('test-access');await page.locator('#consent').check();
  await page.locator('#url').fill('https://youtube.com/watch?v=after-clear');
  assert.equal(await page.locator('#resolve').isDisabled(),true);
  await page.evaluate(()=>document.getElementById('mediaForm').dispatchEvent(new Event('submit',{cancelable:true})));
  assert.equal(calls.length,countBeforeClear);
  await page.waitForFunction(()=>!document.getElementById('resolve').disabled,{},{timeout:10000});
  assert.equal(calls.length,countBeforeClear,'清空及冷却结束不得自动发起请求');
  await page.locator('#clear').click();assert.equal(await page.locator('#results article').count(),0);assert.equal(await page.locator('#access').inputValue(),'');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
  await page.close();
 }
 configured=false;const page=await browser.newPage();await page.goto(base);await page.waitForFunction(()=>document.getElementById('availability').textContent.includes('尚未配置'));assert.equal(await page.locator('#resolve').isDisabled(),true);await page.close();
 console.log('真实 Chromium 桌面/390px 移动视口：批量去重、部分失败、重试、单项刷新、限流、取消、清空、禁用及无横向溢出通过（模拟上游）');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
