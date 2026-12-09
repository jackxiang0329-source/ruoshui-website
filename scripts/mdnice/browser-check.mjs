import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium,firefox,webkit} from 'playwright';
const root=resolve(process.argv[2]||'.mdnice-browser-dist');
const headers=await readFile(root+'/_headers','utf8');
const csp=headers.match(/\/toolbox\/\*\n(?:[^\n]+\n)*?  Content-Security-Policy: ([^\n]+)/)?.[1];
assert.ok(csp,'missing actual toolbox CSP');
const server=createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost');
 let path=resolve(root,'.'+decodeURIComponent(url.pathname));
 if(!path.startsWith(root+sep))throw Error('bad path');
 if(url.pathname.endsWith('/'))path+='index.html';
 const data=await readFile(path);
 res.setHeader('Content-Type',path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.json')?'application/json':'text/javascript; charset=utf-8');
 if(url.pathname.startsWith('/toolbox/'))res.setHeader('Content-Security-Policy',csp);
 res.end(data);
 }catch{res.statusCode=404;res.end('not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
try{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 const context=await browser.newContext({viewport,acceptDownloads:true});
 const page=await context.newPage();const errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{if(!route.request().url().startsWith(origin+'/')){external.push(route.request().url());return route.abort()}return route.continue()});
 await page.goto(origin+'/toolbox/mdnice.html');
 await page.locator('#source').fill('# 标题\n\n公式 $x^2$\n\n| A | B |\n|---|---|\n|1|2|\n\n<script>alert(1)</script>\n\n![remote](https://example.org/image.png)');
 await page.locator('#preview h1').waitFor();await page.locator('#preview math').waitFor();
 assert.equal(await page.locator('#preview script').count(),0);
 assert.equal(await page.locator('#preview img').count(),0);
 await page.locator('#theme').selectOption('rose');
 await page.locator('#preview h1[style*="#8e3f63"]').waitFor();
 await page.locator('#title').fill('测试文章');await page.locator('#folder').fill('数学');
 await page.locator('#checkpoint').click();await page.locator('#source').fill('更新版本');
 await page.locator('#preview').getByText('更新版本').waitFor();
 await page.locator('#history').selectOption('0');await page.locator('#restore').click();
 await page.locator('#preview h1').waitFor();
 await page.locator('#newDoc').click();await page.locator('#source').fill('第二篇');
 await page.locator('#preview').getByText('第二篇').waitFor();
 await page.reload();await page.locator('#preview').getByText('第二篇').waitFor();
 assert.equal(await page.locator('#documents option').count(),2);
 const download=page.waitForEvent('download');await page.locator('#html').click();assert.equal((await download).suggestedFilename(),'rhmath-article.html');
 await page.locator('#file').setInputFiles({name:'import.md',mimeType:'text/markdown',buffer:Buffer.from('# 导入成功')});
 await page.locator('#preview h1').getByText('导入成功').waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal page overflow');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(name,viewport.width,'真实浏览器排版、文章、公式、导入、导出及安全回归通过');
 await context.close();
 }
 }finally{await browser.close()}
 }
}finally{await new Promise(r=>server.close(r))}
