// Real Chromium against a loopback HTTPS server, actual handler and SQLite D1 adapter.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';
import {shortLinks} from '../cloudflare-rh/src/short-links.mjs';
import {createMemberAccount,issueAccountSession} from '../cloudflare-rh/src/account-core.mjs';
import {apiSecurityGate} from '../cloudflare-rh/src/api-security-gate.mjs';
const root=new URL('../cloudflare-rh/public/',import.meta.url);
const migrations=new URL('../cloudflare-rh/short-links-migrations/',import.meta.url);
const db=new DatabaseSync(':memory:'),accounts=new DatabaseSync(':memory:');
for(const f of readdirSync(migrations).filter(x=>/^\d{4}_.+\.sql$/.test(x)).sort())db.exec(readFileSync(new URL(f,migrations),'utf8'));
accounts.exec(readFileSync(new URL('../cloudflare-rh/account-migrations/0001_accounts.sql',import.meta.url),'utf8'));
const adapter=sql=>({prepare(q){const s=sql.prepare(q);return {bind(...a){return {async first(){return s.get(...a)||null},async all(){return {results:s.all(...a)}},async run(){return {meta:{changes:Number(s.run(...a).changes)}}}}}}}});
const accountDb=adapter(accounts),now=Date.now();
const alice=await createMemberAccount(accountDb,now),bob=await createMemberAccount(accountDb,now);
const aliceSession=await issueAccountSession(accountDb,alice.id,{now,ttl:3600000}),bobSession=await issueAccountSession(accountDb,bob.id,{now,ttl:3600000});
const admin='fixture-admin-'+ 'a'.repeat(40),moderator='fixture-mod-'+ 'b'.repeat(40);
const limiter={limit:async()=>({success:true})};
const env={RUOSHUI_SHORT_LINKS:'1',RUOSHUI_SHORT_LINK_MEMBERS:'1',RUOSHUI_ACCOUNT_SESSION_API:'1',RUOSHUI_SHORT_LINK_MODERATION:'1',RUOSHUI_API_GATE:'1',SHORT_LINK_DB:adapter(db),ACCOUNT_DB:accountDb,SHORT_LINK_ADMIN_TOKEN:admin,SHORT_LINK_MODERATOR_TOKEN:moderator,SHORT_LINK_PASSWORD_LIMITER:limiter,SHORT_LINK_REPORT_LIMITER:limiter,RUOSHUI_READ_LIMITER:limiter,RUOSHUI_WRITE_LIMITER:limiter,RUOSHUI_SENSITIVE_LIMITER:limiter};
const tmp=mkdtempSync(join(tmpdir(),'ruoshui-short-browser-'));
let browser,server,origin;
const staticFiles=new Set(['index.html','research-hub.html','rh-unified-search.js','ruoshui-home.css','ruoshui-home.js','ruoshui-logo.svg','site.webmanifest','toolbox/short-links.html','toolbox/short-links.js','toolbox/short-links-core.mjs','toolbox/short-links-qr.mjs','toolbox/short-links-challenge.mjs','toolbox/short-links-review.html','toolbox/short-links-review.mjs','toolbox/vendor/qrcode-generator.mjs','short-link-challenge.html','short-link-challenge.mjs']);
// The merged home/hub lazily import the shared registry; serve its real graph.
for(const file of ['ruoshui-tool-registry.mjs','rh-directory-query.js','toolbox/toolbox-catalog.js','toolbox/toolbox-navigation.js','toolbox/toolbox-core.js','toolbox/toolbox-extra.js','toolbox/toolbox-region-data.js','toolbox/toolbox-food-data.js','toolbox/toolbox-postal-data.js'])staticFiles.add(file);
const headersSource=readFileSync(new URL('_headers',root),'utf8');
const headerRules=headersSource.split(/\r?\n/).reduce((a,line)=>{if(!line.trim()||line.startsWith('#'))return a;if(!/^\s/.test(line)){a.push({path:line.trim(),headers:{}});return a}const m=line.trim().match(/^([^:]+):\s*(.*)$/);if(m&&a.length)a.at(-1).headers[m[1]]=m[2];return a},[]);
function staticHeaders(path){return Object.assign({},...headerRules.filter(x=>x.path===path||x.path.endsWith('*')&&path.startsWith(x.path.slice(0,-1))).map(x=>x.headers));}
async function serve(req,res){
 try{
  const u=new URL(req.url,origin),path=u.pathname;
  if(path.startsWith('/api/short-links/')||path.startsWith('/s/')){
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>20000){res.writeHead(413);res.end();return}chunks.push(chunk);}
   const headers=new Headers(req.headers);headers.set('CF-Connecting-IP','192.0.2.1');
   const request=new Request(u,{method:req.method,headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})});
   const out=await apiSecurityGate(request,env)||await shortLinks(request,env);
   res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));return;
  }
  const file=path==='/'?'index.html':path.slice(1);
  if(!staticFiles.has(file)){res.writeHead(404);res.end();return}
  const type=file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.webmanifest')?'application/manifest+json':'text/javascript; charset=utf-8';
  res.writeHead(200,{...staticHeaders(path),'Content-Type':type});res.end(readFileSync(new URL(file,root)));
 }catch(e){res.writeHead(500);res.end('fixture error');console.error(e)}
}
const waitText=async(page,id,fragment)=>page.waitForFunction(([id,fragment])=>document.getElementById(id)?.textContent.includes(fragment),[id,fragment]);
const waitValue=async(page,id,value)=>page.waitForFunction(([id,value])=>document.getElementById(id)?.value===value,[id,value]);
// Independent decoder, not the generator's own matrix or image header.
function decodeQr(path,expected){
 const raw=execFileSync('zbarimg',['--quiet','--raw','--set','*.disable','--set','qrcode.enable',path],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']});
 assert.equal(raw,expected+'\n','decoded QR payload must match exactly');
}
async function downloadQr(page,id,path){
 const pending=page.waitForEvent('download');
 await page.locator('#'+id).click();
 const d=await pending;await d.saveAs(path);
}
const checkWidth=async page=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'horizontal page overflow');
try{
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',join(tmp,'key.pem'),'-out',join(tmp,'cert.pem'),'-days','1','-subj','/CN=localhost'],{stdio:'ignore'});
 server=createServer({key:readFileSync(join(tmp,'key.pem')),cert:readFileSync(join(tmp,'cert.pem'))},serve);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='https://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,acceptDownloads:true,viewport:{width:1280,height:900}});
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(origin+'/toolbox/short-links.html');
 await page.locator('#refresh').click();await waitText(page,'status','登录');
 await ctx.addCookies([{name:'__Host-ruoshui-session',value:aliceSession.token,url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 await page.locator('#target').fill('https://example.com/demo?q=1');
 await page.locator('#slug').fill('browser-alice');
 await page.locator('#submit').click();await waitValue(page,'short',origin+'/s/browser-alice');
 await page.locator('#refresh').click();await waitText(page,'list','browser-alice');
 await waitText(page,'stats','今日额度 1/20');
 await page.locator('#qrFromResult').click();await waitText(page,'qrStatus','本地生成完成');
 assert.ok(await page.locator('#qrCanvas').isVisible());
 for(const [id,ext] of [['qrPng','png'],['qrSvg','svg']]){
  const pending=page.waitForEvent('download');await page.locator('#'+id).click();const d=await pending;
  assert.ok(d.suggestedFilename().endsWith('.'+ext));await d.saveAs(join(tmp,'qr.'+ext));
 }
 assert.deepEqual([...readFileSync(join(tmp,'qr.png')).subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.match(readFileSync(join(tmp,'qr.svg'),'utf8'),/^<svg /);
 const expectedQr=origin+'/s/browser-alice';
 decodeQr(join(tmp,'qr.png'),expectedQr);
 execFileSync('rsvg-convert',['-o',join(tmp,'qr-raster.png'),join(tmp,'qr.svg')],{timeout:10000});
 decodeQr(join(tmp,'qr-raster.png'),expectedQr);
 // Every supported combination, including the smallest 4 px/module and high correction.
 let decoded=0;
 for(const level of ['M','Q','H'])for(const ink of ['black','green','blue'])for(const scale of ['4','8','12','16']){
  // A fresh context avoids Chromium's per-origin multiple-download permission
  // carrying over from unrelated cases; both exports still use real UI clicks.
  const label=level+'-'+ink+'-'+scale;
  const qrContext=await browser.newContext({ignoreHTTPSErrors:true,acceptDownloads:true,viewport:{width:390,height:844}});
  try{
   await qrContext.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const qrPage=await qrContext.newPage(),qrErrors=[];
   qrPage.on('pageerror',e=>qrErrors.push(String(e)));
   await qrPage.goto(origin+'/toolbox/short-links.html');
   await qrPage.locator('#qrInput').fill(expectedQr);
   await qrPage.locator('#qrLevel').selectOption(level);
   await qrPage.locator('#qrInk').selectOption(ink);
   await qrPage.locator('#qrScale').selectOption(scale);
   await qrPage.locator('#qrGenerate').click();
   await waitText(qrPage,'qrStatus','本地生成完成');
   const png=join(tmp,label+'.png'),svg=join(tmp,label+'.svg'),raster=join(tmp,label+'-raster.png');
   await downloadQr(qrPage,'qrPng',png);await downloadQr(qrPage,'qrSvg',svg);
   decodeQr(png,expectedQr);execFileSync('rsvg-convert',['-o',raster,svg],{timeout:10000});decodeQr(raster,expectedQr);
   assert.equal(qrErrors.length,0,qrErrors.join('\n'));decoded+=2;
   console.log('QR '+label+': PNG and SVG decoded');
  }catch(e){throw new Error('二维码组合 '+label+' 验收失败',{cause:e})}
  finally{await qrContext.close()}
 }
 assert.equal(decoded,72);
 console.log('弱水短链接：36 种二维码参数组合，72 份实际 PNG/SVG 独立 ZBar 解码通过。');
 await page.locator('#resolveInput').fill('browser-alice');await page.locator('#resolve').click();await waitText(page,'resolveResult','https://example.com/demo?q=1');
 assert.equal((await ctx.request.get(origin+'/s/browser-alice',{maxRedirects:0})).status(),302);
 await page.locator('#refresh').click();await waitText(page,'stats','累计访问 1');
 await page.locator('#importCsv').setInputFiles({name:'batch.csv',mimeType:'text/csv',buffer:Buffer.from('url\nhttps://example.com/one\nhttps://example.com/one\nhttps://example.com/two\n')});
 await waitText(page,'status','已导入 3 条');await page.locator('#batch').click();await waitText(page,'status','2 / 3 成功');
 await page.locator('#accountMode').selectOption('admin');assert.equal(await page.locator('#list').innerText(),'');
 await page.locator('#token').fill(admin);
 await page.locator('#target').fill('https://example.com/private');await page.locator('#slug').fill('browser-password');await page.locator('#accessPassword').fill('fixture-pass-123');
 await page.locator('#submit').click();await waitValue(page,'short',origin+'/s/browser-password');
 const passwordPage=await ctx.request.get(origin+'/s/browser-password',{maxRedirects:0});assert.equal(passwordPage.status(),200);assert.ok(!(await passwordPage.text()).includes('example.com/private'));
 const pass=await ctx.request.post(origin+'/s/browser-password',{form:{password:'fixture-pass-123'},headers:{Origin:origin},maxRedirects:0});assert.equal(pass.status(),303);
 await ctx.clearCookies();await ctx.addCookies([{name:'__Host-ruoshui-session',value:bobSession.token,url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 await page.locator('#accountMode').selectOption('member');await page.locator('#refresh').click();await waitText(page,'list','没有匹配');assert.ok(!(await page.locator('#list').innerText()).includes('browser-alice'));
 await page.locator('#resolveInput').fill('browser-alice');await page.locator('#resolve').click();await waitText(page,'status','不存在');
 await page.setViewportSize({width:390,height:844});await checkWidth(page);await page.setViewportSize({width:320,height:700});await checkWidth(page);
 await page.goto(origin+'/toolbox/short-links-review.html');await checkWidth(page);
 await page.locator('#reportSlug').fill('browser-alice');await page.locator('#report').click();await waitText(page,'reportStatus','已受理');
 await page.locator('#token').fill(moderator);await page.locator('#refresh').click();await waitText(page,'reports','browser-alice');
 await page.locator('#modSlug').fill('browser-alice');page.once('dialog',d=>d.accept());const blockedResponse=page.waitForResponse(r=>r.url().endsWith('/api/short-links/mod/link')&&r.request().method()==='POST');await page.locator('#block').click();assert.equal((await blockedResponse).status(),200);
 assert.equal((await ctx.request.get(origin+'/s/browser-alice',{maxRedirects:0})).status(),404);
 await page.goto(origin+'/research-hub.html');await page.locator('#rhUnifiedQuery').fill('二维码');await waitText(page,'rhUnifiedResults','弱水短链接');
 await page.locator('#rhUnifiedQuery').fill('短链 二维码');
 await page.locator('#rhUnifiedResults a[href="/toolbox/short-links.html"]').waitFor();
 assert.equal(errors.length,0,errors.join('\n'));await ctx.close();
 console.log('弱水短链接真实 Chromium：账户隔离、生成、还原、访问计数、PNG/SVG、CSV、密码、举报封禁、320/390px 手机布局与统一检索通过。');
}finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));db.close();accounts.close();rmSync(tmp,{recursive:true,force:true});}
