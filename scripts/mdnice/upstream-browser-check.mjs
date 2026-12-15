import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.argv[2]);
const headers=await readFile(root+'/_headers','utf8');
const csp=headers.match(/Content-Security-Policy: ([^\n]+)/)?.[1];
assert.ok(csp);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.png':'image/png'};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost');const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));
 if(!path.startsWith(root+sep))throw Error('path');
 const data=await readFile(path);res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');
 res.setHeader('Content-Security-Policy',csp);res.end(data);
 }catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch();
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{if(!route.request().url().startsWith(origin+'/')){external.push(route.request().url());return route.abort()}return route.continue()});
 await page.goto(origin+'/');
 await page.locator('#nice-md-editor .CodeMirror').waitFor();
 await page.locator('#nice').waitFor();
 await page.locator('#nice-md-editor .CodeMirror').evaluate(el=>{const cm=el.CodeMirror;cm.focus()});
 // Give React the focus event before setting editor content.
 await page.locator('#nice-md-editor .CodeMirror').evaluate(el=>el.CodeMirror.setValue('# RHMath upstream\n\n**正文**\n\n$x^2$\n\n<script>alert(1)</script>'));
 await page.locator('#nice h1').getByText('RHMath upstream').waitFor();
 await page.locator('#nice strong').getByText('正文').waitFor();
 await page.locator('#nice mjx-container svg').waitFor();
 assert.equal(await page.locator('#nice script').count(),0);
 await page.reload();await page.locator('#nice h1').getByText('RHMath upstream').waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('GPL 上游独立构建：真实 Chromium 编辑、公式 SVG、保存恢复及外网隔离检查通过');
 await context.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
