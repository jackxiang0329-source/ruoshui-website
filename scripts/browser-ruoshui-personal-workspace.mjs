// Independent Chromium verification of the real public files; no production credentials.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=await realpath(fileURLToPath(new URL('../cloudflare-rh/public/',import.meta.url)));
const source=await readFile(resolve(root,'_headers'),'utf8');
const rules=[];
for(const line of source.split(/\r?\n/)){
 if(!line.trim()||line.trimStart().startsWith('#'))continue;
 if(!/^\s/.test(line)){rules.push({path:line.trim(),headers:{}});continue}
 const m=line.trim().match(/^([^:]+):\s*(.*)$/);if(m&&rules.length)rules.at(-1).headers[m[1]]=m[2];
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
 try{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const raw=decodeURIComponent(pathname);
  let file=await realpath(resolve(root,'.'+raw));if(!file.startsWith(root+sep)&&file!==root)throw Error('outside fixture');
  if((await stat(file)).isDirectory())file=await realpath(resolve(file,'index.html'));
  if(!file.startsWith(root+sep))throw Error('outside fixture');
  const headers=Object.assign({},...rules.filter(x=>x.path===pathname||x.path.endsWith('*')&&pathname.startsWith(x.path.slice(0,-1))).map(x=>x.headers));
  res.writeHead(200,{...headers,'Content-Type':mime[extname(file)]||'application/octet-stream'});
  res.end(req.method==='HEAD'?undefined:await readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
let browser;
const key='ruoshui.personal.v1';
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
 const external=[],errors=[],violations=[];
 await ctx.route('**/*',route=>{if(new URL(route.request().url()).origin!==origin){external.push(route.request().url());return route.abort()}return route.continue()});
 await ctx.addInitScript(()=>{window.__workspaceCsp=[];document.addEventListener('securitypolicyviolation',e=>window.__workspaceCsp.push(e.violatedDirective))});
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(String(e)));
 const personal=origin+'/personal-workspace.html';
 const waitText=(p,id,t)=>p.waitForFunction(([id,t])=>document.getElementById(id)?.textContent.includes(t),[id,t]);
 const readState=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
 await page.goto(origin+'/');
 await page.locator('#rhUnifiedQuery').fill('ＰＤＦ 合并');
 await page.locator('#rhUnifiedResults a[href="/toolbox/?tool=pdf-merge"]').waitFor();
 violations.push(...await page.evaluate(()=>window.__workspaceCsp));
 await page.goto(origin+'/research-hub.html');
 await page.locator('#rhUnifiedQuery').fill('图片 压缩');
 await page.locator('#rhUnifiedResults a[href="/toolbox/?tool=image-compress"]').waitFor();
 violations.push(...await page.evaluate(()=>window.__workspaceCsp));
 await page.goto(personal);await waitText(page,'workspaceStatus','项登记入口');
 assert.equal(await page.locator('#rememberLaunches').isChecked(),false);
 await page.keyboard.press('Control+k');
 assert.equal(await page.locator('#workspaceSearch').evaluate(el=>document.activeElement===el),true);
 await page.locator('#workspaceSearch').fill('PDF 合并');
 const card=page.locator('#workspaceDirectory article').filter({has:page.locator('a[href="/toolbox/?tool=pdf-merge"]')});
 await card.getByRole('button',{name:/^收藏 /}).click();
 await page.locator('#favorites a[href="/toolbox/?tool=pdf-merge"]').waitFor();
 assert.deepEqual(await readState(page),{schema:1,favorites:['tool-pdf-merge'],remember:false,recent:[]});
 await page.reload();await page.locator('#favorites a[href="/toolbox/?tool=pdf-merge"]').waitFor();
 const second=await ctx.newPage();await second.goto(personal);await second.locator('#favorites a[href="/toolbox/?tool=pdf-merge"]').waitFor();
 await page.locator('#rememberLaunches').check();
 await second.waitForFunction(()=>document.getElementById('rememberLaunches').checked);
 await page.locator('#favorites a[href="/toolbox/?tool=pdf-merge"]').click();
 await page.waitForURL(origin+'/toolbox/?tool=pdf-merge');
 await page.goto(personal);await page.locator('#recent a[href="/toolbox/?tool=pdf-merge"]').waitFor();
 assert.deepEqual((await readState(page)).recent,['tool-pdf-merge']);
 await second.locator('#rememberLaunches').uncheck();
 await waitText(page,'recent','启动历史未开启');
 assert.deepEqual((await readState(page)).recent,[]);
 await page.locator('#categoryFilter').selectOption('科研');
 assert.equal(await page.locator('#workspaceDirectory article').count()>0,true);
 assert.equal(await page.locator('#workspaceDirectory article small').evaluateAll(nodes=>nodes.every(n=>n.textContent==='科研')),true);
 for(const width of [320,390,768]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'page overflow at '+width);
 }
 await page.emulateMedia({colorScheme:'dark'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-color-scheme: dark)').matches),true);
 page.once('dialog',d=>d.accept());await page.locator('#clearPreferences').click();await waitText(page,'favorites','尚无收藏');
 await waitText(second,'favorites','尚无收藏');
 assert.deepEqual(await readState(page),{schema:1,favorites:[],remember:false,recent:[]});
 violations.push(...await page.evaluate(()=>window.__workspaceCsp));
 // Existing local preference key may be malformed; storage denied must not break tools.
 const restricted=await browser.newContext({serviceWorkers:'block'});
 await restricted.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('denied','SecurityError')}}));
 const denied=await restricted.newPage();denied.on('pageerror',e=>errors.push(String(e)));
 await denied.goto(personal);await waitText(denied,'workspaceStatus','项登记入口');
 await denied.locator('#workspaceSearch').fill('PDF 合并');
 await denied.locator('#workspaceDirectory article').filter({has:denied.locator('a[href="/toolbox/?tool=pdf-merge"]')}).getByRole('button',{name:/^收藏 /}).click();
 await waitText(denied,'storageStatus','浏览器存储不可用');
 await denied.locator('#favorites a[href="/toolbox/?tool=pdf-merge"]').waitFor();
 assert.deepEqual(external,[]);assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);
 await restricted.close();await ctx.close();
 console.log('弱水个人工作台真实 Chromium：首页与科研搜索、收藏持久化、启动历史同意与撤销、跨标签页同步、分类、Ctrl+K、320/390/768px布局、暗色模式、存储拒绝及 CSP 零违规通过');
}finally{await browser?.close();await new Promise(r=>server.close(r))}
