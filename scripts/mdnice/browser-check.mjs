import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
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
 await page.locator('[data-insert=bold]').click();await page.locator('#preview strong').getByText('文字').waitFor();
 await page.locator('#source').fill('# 标题\n\n公式 $x^2$\n\n| A | B |\n|---|---|\n|1|2|\n\n<script>alert(1)</script>\n\n![remote](https://example.org/image.png)');
 await page.locator('#preview h1').waitFor();await page.locator('#preview math').waitFor();
 assert.equal(await page.locator('#preview script').count(),0);
 assert.equal(await page.locator('#preview img').count(),0);
 const original=await page.locator('#source').inputValue();
 await page.locator('#source').fill(original+'\n\n[文献](https://example.org/article)');
 await page.locator('#profile').selectOption('wechat');
 await page.locator('#preview').getByText('外部链接').waitFor();
 assert.equal(await page.locator('#preview a').count(),0);
 await page.locator('#profile').selectOption('zhihu');
 await page.locator('#preview a[href="https://example.org/article"]').waitFor();
 await page.locator('#toc').check();await page.locator('#preview').getByText('目录',{exact:true}).waitFor();
 await page.locator('#toc').uncheck();
 await page.locator('#localImage').setInputFiles({name:'tiny.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOUS5nGwMDAxMDAwMDAAAAM0gEceluHigAAAABJRU5ErkJggg==','base64')});
 await page.locator('#preview img[src^="data:image/jpeg;base64,"]').waitFor();
 await page.reload();await page.locator('#preview img[src^="data:image/jpeg;base64,"]').waitFor();
 await page.locator('#theme').selectOption('rose');
 await page.locator('#preview h1[style*="#8e3f63"]').waitFor();
 await page.locator('#stylePanel summary').click();
 await page.locator('#customAccent').check();
 await page.locator('#accent').fill('#123456');
 await page.locator('#font').fill('20');await page.locator('#font').press('Tab');
 await page.locator('#preview h1[style*="#123456"]').waitFor();
 await page.locator('#articleCss').fill('h1 { color: #336699; font-size: 22px; }');await page.locator('#applyCss').click();await page.locator('#preview h1[style*="#336699"]').waitFor();
 await page.locator('#presetName').fill('科研主题');await page.locator('#presetSave').click();
 await page.locator('#presetSelect option').filter({hasText:'科研主题'}).waitFor({state:'attached'});
 await page.locator('#resetStyle').click();await page.locator('#preview h1[style*="#8e3f63"]').waitFor();
 await page.locator('#presetSelect').selectOption({label:'科研主题'});await page.locator('#presetApply').click();
 await page.locator('#preview h1[style*="#336699"]').waitFor();
 const themeDownload=page.waitForEvent('download');await page.locator('#presetExport').click();
 const themeFile=await themeDownload;assert.equal(themeFile.suggestedFilename(),'rhmath-themes.json');
 assert.equal(JSON.parse(await readFile(await themeFile.path(),'utf8')).presets[0].name,'科研主题');
 await page.locator('#viewPreview').click();assert.equal(await page.locator('#editPanel').isVisible(),false);
 await page.locator('#viewBoth').click();assert.equal(await page.locator('#editPanel').isVisible(),true);
 await page.locator('#stylePanel summary').click();
 await page.locator('#title').fill('测试文章');await page.locator('#folder').fill('数学');
 await page.locator('#checkpoint').click();await page.locator('#source').fill('更新版本');
 await page.locator('#preview').getByText('更新版本').waitFor();
 await page.locator('#history').selectOption('0');await page.locator('#restore').click();
 await page.locator('#preview h1').waitFor();
 await page.locator('#newDoc').click();await page.locator('#source').fill('第二篇');
 await page.locator('#preview').getByText('第二篇').waitFor();
 await page.reload();await page.locator('#preview').getByText('第二篇').waitFor();
 assert.equal(await page.locator('#documents option').count(),2);
 const imported={version:2,revision:0,active:'external-doc',docs:[{id:'external-doc',title:'外部文章',folder:'导入',body:'备份正文',theme:'classic',updated:1,history:[]}]};
 page.once('dialog',d=>d.accept());
 await page.locator('#backupFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))});
 await page.locator('#documents option').filter({hasText:'外部文章'}).waitFor({state:'attached'});
 assert.equal(await page.locator('#documents option').count(),3);
 await page.locator('#assetsPanel summary').click();
 await page.locator('#assetFile').setInputFiles({name:'素材.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOUS5nGwMDAxMDAwMDAAAAM0gEceluHigAAAABJRU5ErkJggg==','base64')});
 await page.locator('#assetSelect option').filter({hasText:'素材.png'}).waitFor({state:'attached'});
 await page.locator('#assetSelect').selectOption({label:'素材.png'});
 await page.locator('#assetName').fill('科研插图');await page.locator('#assetRename').click();
 await page.locator('#assetSelect option').filter({hasText:'科研插图'}).waitFor({state:'attached'});
 await page.locator('#assetInsert').click();await page.locator('#preview img[alt="科研插图"]').waitFor();
 page.once('dialog',d=>d.accept());await page.locator('#assetDelete').click();
 await page.locator('#assetCount').getByText('0/20',{exact:false}).waitFor();
 await page.locator('#preview img[alt="科研插图"]').waitFor();
 await page.locator('#assetsPanel summary').click();
 await page.locator('#docQuery').fill('外部文章');assert.equal(await page.locator('#documents option').count(),2);
 await page.locator('#docQuery').fill('');
 const download=page.waitForEvent('download');await page.locator('#html').click();assert.equal((await download).suggestedFilename(),'rhmath-article.html');
 await page.locator('#file').setInputFiles({name:'import.md',mimeType:'text/markdown',buffer:Buffer.from('# 导入成功')});
 await page.locator('#preview h1').getByText('导入成功').waitFor();
 // Real browser IndexedDB, shared project API and exact downloaded bytes.
 const projectId='0123456789abcdef0123456789abcdef';
 await page.evaluate(async id=>{
  const core=await import('/research-project-core.mjs'),store=await import('/research-project-store.mjs'),db=await store.openProjects();
  try{await store.createProject(db,core.newProject(id,'排版测试项目'))}finally{db.close()}
 },projectId);
 await page.locator('#projectPanel summary').click();await page.locator('#projectRefresh').click();
 await page.locator('#projectSelect option').filter({hasText:'排版测试项目'}).waitFor({state:'attached'});
 await page.locator('#projectSelect').selectOption(projectId);
 page.once('dialog',d=>d.accept());await page.locator('#projectRegister').click();
 await page.locator('#projectStatus').getByText('已登记快照摘要',{exact:false}).waitFor();
 const snapshotDownload=page.waitForEvent('download');await page.locator('#projectSnapshot').click();const snapshot=await snapshotDownload;
 const bytes=await readFile(await snapshot.path());
 assert.equal(bytes.toString('utf8'),'# 导入成功');
 const project=await page.evaluate(async id=>{
  const store=await import('/research-project-store.mjs'),db=await store.openProjects();
  try{return await store.getProject(db,id)}finally{db.close()}
 },projectId);
 assert.equal(project.files.length,1);assert.equal(project.files[0].sha256,createHash('sha256').update(bytes).digest('hex'));
 assert.equal(project.files[0].name,snapshot.suggestedFilename());assert.equal(project.files[0].bytes,bytes.length);
 assert.equal(Object.hasOwn(project.files[0],'body'),false);
 page.once('dialog',d=>d.accept());await page.locator('#projectRegister').click();
 await page.locator('#projectStatus').getByText('相同快照已登记',{exact:false}).waitFor();
 await page.locator('#projectPanel summary').click();
 // Mock only the fixed pilot endpoints; no live token or upstream AI billing.
 let aiCalls=0,finish='stop',answer='改写正文';
 await page.route('**/api/ai/v1/status',route=>route.fulfill({json:{configured:true}}));
 await page.route('**/api/ai/v1/chat/completions',async route=>{
  aiCalls++;const request=route.request(),data=request.postDataJSON();
  assert.equal(request.headers().authorization,'Bearer rhmath-pilot-'+ 'a'.repeat(32));
  assert.equal(data.model,'rhmath-auto');assert.equal(data.stream,false);
  assert.match(data.messages[1].content,/导入成功/);
  await route.fulfill({json:{model:'mock-route',choices:[{message:{content:answer},finish_reason:finish}]}});
 });
 await page.locator('#aiPanel summary').click();
 await page.locator('#aiCheck').click();await page.locator('#aiStatus').getByText('托管服务已配置',{exact:false}).waitFor();
 await page.locator('#aiToken').fill('rhmath-pilot-'+'a'.repeat(32));
 await page.locator('#aiScope').selectOption('document');await page.locator('#aiPrepare').click();
 assert.equal(await page.locator('#aiPayload').textContent(),'# 导入成功');
 assert.equal(await page.locator('#aiSend').isDisabled(),true);assert.equal(aiCalls,0);
 await page.locator('#aiConsent').check();await page.locator('#aiSend').click();
 await page.locator('#aiAnswer').getByText('改写正文').waitFor();assert.equal(aiCalls,1);
 assert.equal(await page.locator('#source').inputValue(),'# 导入成功');
 assert.equal(await page.locator('#aiReceipt').textContent(),'请求模式：rhmath-auto · 实际路由：mock-route · 完整结束');
 assert.equal(await page.locator('#aiApply').isDisabled(),false);
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('rhmath-pilot-')),false);
 finish='length';await page.locator('#aiConsent').check();await page.locator('#aiSend').click();
 await page.locator('#aiReceipt').getByText('输出已截断',{exact:false}).waitFor();
 assert.equal(await page.locator('#aiApply').isDisabled(),true);
 finish='stop';await page.locator('#aiConsent').check();await page.locator('#aiSend').click();
 await page.locator('#aiReceipt').getByText('完整结束',{exact:false}).waitFor();
 await page.locator('#source').fill('修改后原稿');assert.equal(await page.locator('#aiApply').isDisabled(),true);
 assert.equal(await page.locator('#aiSend').isDisabled(),true);
 await page.locator('#source').fill('# 导入成功');await page.locator('#aiPrepare').click();await page.locator('#aiConsent').check();await page.locator('#aiSend').click();
 await page.locator('#aiReceipt').getByText('完整结束',{exact:false}).waitFor();
 page.once('dialog',d=>d.accept());await page.locator('#aiApply').click();
 await page.locator('#preview').getByText('改写正文').waitFor();assert.equal(await page.locator('#source').inputValue(),'改写正文');
 await page.locator('#history').selectOption('0');await page.locator('#restore').click();
 await page.locator('#preview h1').getByText('导入成功').waitFor();
 await page.locator('#aiClear').click();assert.equal(await page.locator('#aiToken').inputValue(),'');
 await page.locator('#aiPanel summary').click();
 if(name==='chromium'){
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  await page.locator('#copy').click();
  await page.locator('#status').getByText('已复制富文本',{exact:false}).waitFor();
  const copied=await page.evaluate(async()=>{const items=await navigator.clipboard.read();const html=items.find(x=>x.types.includes('text/html'));if(!html)throw Error('缺少富文本 MIME');return (await html.getType('text/html')).text()});
  assert.match(copied,/<h1[^>]*>导入成功<\/h1>/);
 }
 await page.locator('#formulaPanel summary').click();
 await page.locator('#formulaSource').fill('\\frac{1}{2}+\\sqrt{x}');
 await page.locator('#formulaRun').click();await page.locator('#formulaPreview:not([hidden])').waitFor();
 const svgDownload=page.waitForEvent('download');await page.locator('#formulaDownload').click();const svgFile=await svgDownload;assert.equal(svgFile.suggestedFilename(),'rhmath-formula.svg');
 const saved=await svgFile.path();const svg=await readFile(saved,'utf8');assert.match(svg,/<path\b/);assert.doesNotMatch(svg,/<script|<foreignObject|href=/i);
 await page.locator('#formulaSource').fill('\\href{https://example.org}{x}');await page.locator('#formulaRun').click();await page.locator('#formulaStatus').getByText('公式生成失败',{exact:false}).waitFor();
 assert.equal(await page.locator('#formulaDownload').isDisabled(),true);
 await page.locator('#source').fill('行内 $x^2$\n\n$$\n\\frac{1}{2}\n$$\n\n`$notmath$`');
 await page.locator('#preview [data-rh-formula]').first().waitFor();
 assert.equal(await page.locator('#preview [data-rh-formula]').count(),2);
 await page.locator('#batchRun').click();await page.locator('#batchStatus').getByText('已转换 2 条公式',{exact:false}).waitFor();
 const batchDownload=page.waitForEvent('download');await page.locator('#batchDownload').click();const batchFile=await batchDownload;
 assert.equal(batchFile.suggestedFilename(),'rhmath-article-svg.html');
 const batchHtml=await readFile(await batchFile.path(),'utf8');assert.equal((batchHtml.match(/data:image\/svg\+xml;charset=utf-8,/g)||[]).length,2);assert.doesNotMatch(batchHtml,/<math\b/);assert.match(batchHtml,/\$notmath\$/);
 await page.locator('#source').fill('修改正文');assert.equal(await page.locator('#batchDownload').isDisabled(),true);
 await page.locator('#diagramPanel summary').click();
 await page.locator('#diagramSource').fill('flowchart LR\nA[开始] --> B{判断}\nB --> C[结束]');
 await page.locator('#diagramRun').click();await page.locator('#diagramPreview:not([hidden])').waitFor();
 const graphDownload=page.waitForEvent('download');await page.locator('#diagramDownload').click();const graphFile=await graphDownload;
 assert.equal(graphFile.suggestedFilename(),'rhmath-flowchart.svg');const graphSvg=await readFile(await graphFile.path(),'utf8');
 assert.match(graphSvg,/<svg\b/);assert.doesNotMatch(graphSvg,/<script|<foreignObject|<iframe|href="https?:/i);
 await page.locator('#diagramInsert').click();await page.locator('#preview img[alt="流程图"]').waitFor();
 await page.locator('#diagramSource').fill('flowchart TD\nclick A href "https://example.org"');await page.locator('#diagramRun').click();
 await page.locator('#diagramStatus').getByText('图表生成失败',{exact:false}).waitFor();
 assert.equal(await page.locator('#diagramDownload').isDisabled(),true);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal page overflow');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(name,viewport.width,'真实浏览器排版、文章、公式、导入、导出及安全回归通过');
 await context.close();
 }
 }finally{await browser.close()}
 }
}finally{await new Promise(r=>server.close(r))}
