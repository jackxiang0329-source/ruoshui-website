import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,sep} from 'node:path';
import {chromium,firefox,webkit} from 'playwright';
// Report the actual product rejection rather than a generic 30s preview timeout.
async function requireDiagramPreview(page){
 const input=await page.locator('#diagramSource').inputValue();
 await page.locator('#diagramRun').click();
 await page.waitForFunction(()=>{
  const status=document.getElementById('diagramStatus')?.textContent||'';
  return status.startsWith('图表生成失败：')||status.startsWith('图表已生成；');
 },null,{timeout:30000});
 const status=await page.locator('#diagramStatus').textContent();
 assert.ok(status.startsWith('图表已生成；'),'Diagram '+input.split(/\r?\n/)[0]+' rejected: '+status);
 await page.locator('#diagramPreview:not([hidden])').waitFor();
 await page.waitForFunction(()=>{const image=document.getElementById('diagramPreview');return image.complete&&image.naturalWidth>0});
 assert.equal(await page.locator('#diagramDownload').isEnabled(),true);
}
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
 // WebKit reports same-origin blob loads as routed requests. They are
 // in-memory browser resources, not outgoing HTTP. Keep origin checks exact.
 function isLocalRequest(value){
  try{
   const u=new URL(value);
   return (u.protocol==='http:'||u.protocol==='blob:')&&u.origin===origin&&!u.username&&!u.password;
  }catch{return false}
 }
 assert.equal(isLocalRequest(origin+'/toolbox/mdnice.html'),true);
 assert.equal(isLocalRequest('blob:'+origin+'/fixture'),true);
 for(const value of ['https://example.org/a','blob:https://example.org/a','blob:null/a',origin+'0/a',origin.replace('127.0.0.1','localhost')+'/a','file:///tmp/a','javascript:void(0)'])assert.equal(isLocalRequest(value),false,value);
try{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 const context=await browser.newContext({viewport,acceptDownloads:true});
 const page=await context.newPage();const errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const url=route.request().url();if(!isLocalRequest(url)){external.push(url);return route.abort()}return route.continue()});
 await page.goto(origin+'/toolbox/mdnice.html');
 assert.equal(await page.locator('#upstreamPanel').evaluate(el=>el.open),false);
 await page.locator('#workbenchNav a[href="#formulaPanel"]').click();
 assert.equal(await page.locator('#formulaPanel').evaluate(el=>el.open),true);
 await page.locator('#formulaPanel summary').click();
 await page.locator('#workbenchNav a[href="#editPanel"]').click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'workbench overflow at startup');
 await page.locator('[data-insert=bold]').click();await page.locator('#preview strong').filter({hasText:'文字'}).waitFor();
 await page.locator('#source').fill('甲乙甲');await page.locator('#source').evaluate(el=>el.setSelectionRange(0,0));await page.locator('#findPanel summary').click();
 await page.locator('#findQuery').fill('甲');await page.locator('#findNext').click();
 assert.equal(await page.locator('#source').evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),'甲');
 await page.locator('#replaceText').fill('丙');await page.locator('#replaceOne').click();
 assert.equal(await page.locator('#source').inputValue(),'丙乙甲');
 page.once('dialog',d=>d.accept());await page.locator('#replaceAll').click();assert.equal(await page.locator('#source').inputValue(),'丙乙丙');
 assert.match(await page.locator('#editorStats').textContent(),/3 字符/);
 await page.locator('#source').evaluate(el=>el.setSelectionRange(0,3));
 await page.locator('[data-insert=table]').click();assert.match(await page.locator('#source').inputValue(),/^丙乙丙\n\n\| 列1/);
 await page.locator('#findPanel summary').click();
 await page.locator('#source').fill('输入前');
 await page.locator('#preview').getByText('输入前').waitFor();
 await page.locator('#source').evaluate(el=>{el.dispatchEvent(new CompositionEvent('compositionstart'));el.value='输入中';el.dispatchEvent(new InputEvent('input',{isComposing:true}))});
 assert.equal(await page.locator('#html').isDisabled(),true);
 assert.equal(await page.locator('#preview').textContent(),'输入前');
 await page.locator('[data-insert=bold]').evaluate(el=>el.click());
 assert.equal(await page.locator('#source').inputValue(),'输入中');
 assert.match(await page.locator('#findStatus').textContent(),/先完成输入法/);
 await page.locator('#replaceAll').evaluate(el=>el.click());
 assert.equal(await page.locator('#source').inputValue(),'输入中');
 await page.locator('#source').evaluate(el=>{el.value='输入完成';el.dispatchEvent(new CompositionEvent('compositionend'))});
 await page.locator('#preview').getByText('输入完成').waitFor();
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
 await page.locator('#source').fill('# 第一节\n\n引用[^a]。再次引用[^a]。\n\n[^a]: 数学资料\n\n| A | B |\n|:---|---:|\n|1|2|');
 await page.locator('#profile').selectOption('csdn');await page.locator('#toc').check();
 await page.locator('#preview a[href="#rh-h-1"]').waitFor();
 await page.locator('#preview a[href="#rh-mdnice-note-1"]').first().waitFor();
 assert.equal(await page.locator('#preview a[href="#rh-mdnice-note-1"]').count(),2);
 assert.equal(await page.locator('#preview #rh-mdnice-note-1').count(),1);
 assert.equal(await page.locator('#preview td[align="right"]').count(),1);
 await page.locator('#profile').selectOption('zhihu');await page.locator('#toc').uncheck();
 await page.locator('#source').fill('$$\n'+Array.from({length:22},(_,i)=>'x_{'+(i+1)+'}^{2}').join('+')+'\n$$');
 const longFormula=page.locator('#preview [data-rh-formula][data-rh-display="1"]');
 await longFormula.waitFor();
 await longFormula.locator('math').waitFor();
 await page.waitForFunction(()=>!!document.querySelector('#preview [data-rh-display="1"][data-rh-fit]'));
 const fit=await longFormula.getAttribute('data-rh-fit');
 assert.ok(['scaled','scroll'].includes(fit));
 if(fit==='scaled')assert.ok(await longFormula.evaluate(el=>el.querySelector('math').getBoundingClientRect().width<=el.clientWidth+1));
 else assert.ok(await longFormula.evaluate(el=>el.scrollWidth>el.clientWidth));
 const fitDownload=page.waitForEvent('download');await page.locator('#html').click();const fitFile=await fitDownload;
 assert.doesNotMatch(await readFile(await fitFile.path(),'utf8'),/data-rh-fit=|zoom:/);
 await page.locator('#source').fill(original+'\n\n[文献](https://example.org/article)');
 await page.locator('#preview h1').filter({hasText:'标题'}).waitFor();
 await page.locator('#preview a[href="https://example.org/article"]').waitFor();
 // Select an explicit insertion point rather than relying on fill() focus semantics.
 await page.locator('#source').evaluate(el=>{el.focus();el.setSelectionRange(el.value.length,el.value.length)});
 const beforeImage=await page.locator('#source').inputValue();
 await page.locator('#localImage').setInputFiles({name:'tiny.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOUS5nGwMDAxMDAwMDAAAAM0gEceluHigAAAABJRU5ErkJggg==','base64')});
 await page.waitForFunction(()=>{
  const status=document.getElementById('status')?.textContent||'';
  return status.startsWith('图片插入失败：')||status.startsWith('排版失败：')||!!document.querySelector('#preview img[src^="data:image/jpeg;base64,"]');
 },null,{timeout:30000});
 const imageStatus=await page.locator('#status').textContent();
 assert.ok(!/^(图片插入失败|排版失败)：/.test(imageStatus),name+' '+viewport.width+' local raster: '+imageStatus);
 const inserted=await page.locator('#source').inputValue();
 assert.ok(inserted.startsWith(beforeImage+'\n![本地图片](data:image/jpeg;base64,'),'local raster must append without changing original article');
 const localImage=page.locator('#preview img[src^="data:image/jpeg;base64,"]');
 await localImage.waitFor();
 await page.waitForFunction(()=>{const el=document.querySelector('#preview img[src^="data:image/jpeg;base64,"]');return el?.complete&&el.naturalWidth===2&&el.naturalHeight===2});
 await page.reload();await localImage.waitFor();
 assert.equal(await page.locator('#source').inputValue(),inserted);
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
 await page.locator('#assetsPanel > summary').click();
 await page.locator('#assetFile').setInputFiles({name:'素材.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOUS5nGwMDAxMDAwMDAAAAM0gEceluHigAAAABJRU5ErkJggg==','base64')});
 await page.locator('#assetSelect option').filter({hasText:'素材.png'}).waitFor({state:'attached'});
 await page.locator('#assetSelect').selectOption({label:'素材.png'});
 await page.locator('#assetName').fill('科研插图');await page.locator('#assetRename').click();
 await page.locator('#assetSelect option').filter({hasText:'科研插图'}).waitFor({state:'attached'});
 await page.locator('#assetInsert').click();await page.locator('#preview img[alt="科研插图"]').waitFor();
 let published=null,imagePuts=0;
 await page.route('**/api/mdnice/v1/images/status',route=>route.fulfill({json:{configured:true,slots:20,maxBytes:27000}}));
 await page.route('**/api/mdnice/v1/images/1',async route=>{
  const req=route.request();assert.equal(req.headers().authorization,'Bearer rhmath-sync-'+'s'.repeat(43));
  if(req.method()==='GET')return published?route.fulfill({json:published}):route.fulfill({status:404,json:{error:'empty_slot'}});
  assert.equal(route.request().method(),'POST');imagePuts++;assert.equal(req.headers()['if-none-match'],'*');assert.equal(req.headers()['content-type'],'image/jpeg');
  if(published)return route.fulfill({status:412,json:{error:'slot_occupied'}});
  const bytes=req.postDataBuffer();assert.equal(bytes[0],255);assert.equal(bytes[1],216);
  const sha256=createHash('sha256').update(bytes).digest('hex');published={slot:1,sha256,url:origin+'/api/mdnice/v1/images/1/'+sha256+'.jpg'};
  return route.fulfill({status:201,json:published});
 });
 await page.locator('#imageHostPanel summary').click();await page.locator('#imageHostCheck').click();
 await page.locator('#imageHostStatus').getByText('图床已配置',{exact:false}).waitFor();
 await page.locator('#imageHostToken').fill('rhmath-sync-'+'s'.repeat(43));assert.equal(imagePuts,0);
 page.once('dialog',d=>d.accept());await page.locator('#imageHostPublish').click();
 await page.locator('#imageHostStatus').getByText('图片已公开发布',{exact:false}).waitFor();
 assert.equal(await page.locator('#imageHostUrl').inputValue(),published.url);
 page.once('dialog',d=>d.accept());await page.locator('#imageHostPublish').click();
 await page.locator('#imageHostStatus').getByText('位置已被占用',{exact:false}).waitFor();
 await page.locator('#imageHostLookup').click();await page.locator('#imageHostStatus').getByText('已读取公开图片链接',{exact:false}).waitFor();
 assert.equal(await page.locator('#imageHostUrl').inputValue(),published.url);
 await page.locator('#imageHostClear').click();assert.equal(await page.locator('#imageHostToken').inputValue(),'');
 await page.locator('#imageHostPanel summary').click();
 page.once('dialog',d=>d.accept());await page.locator('#assetDelete').click();
 await page.locator('#assetCount').getByText('0/20',{exact:false}).waitFor();
 await page.locator('#preview img[alt="科研插图"]').waitFor();
 await page.locator('#assetsPanel > summary').click();
 await page.locator('#docQuery').fill('外部文章');assert.equal(await page.locator('#documents option').count(),2);
 await page.locator('#docQuery').fill('');
 const download=page.waitForEvent('download');await page.locator('#html').click();assert.equal((await download).suggestedFilename(),'rhmath-article.html');
 page.once('dialog',d=>d.accept());
 await page.locator('#file').setInputFiles({name:'import.md',mimeType:'text/markdown',buffer:Buffer.from('# 导入成功')});
 await page.locator('#preview h1').filter({hasText:'导入成功'}).waitFor();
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
 await page.waitForFunction(()=>/^(已登记快照摘要|项目操作失败：|相同快照已登记)/.test(document.getElementById('projectStatus').textContent),null,{timeout:30000});
 assert.match(await page.locator('#projectStatus').textContent(),/^已登记快照摘要/,name+' '+viewport.width+' project registration');
 assert.equal(await page.locator('#projectSnapshot').isEnabled(),true);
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
 await page.locator('#preview h1').filter({hasText:'导入成功'}).waitFor();
 await page.locator('#aiClear').click();assert.equal(await page.locator('#aiToken').inputValue(),'');
 await page.locator('#aiPanel summary').click();
 let cloudRaw=null,cloudEtag='"v1"',syncPuts=0 ,syncFault='';
 await page.route('**/api/mdnice/v1/status',route=>route.fulfill({json:{configured:true,scope:'single-private-workspace'}}));
 await page.route('**/api/mdnice/v1/library',async route=>{
  const req=route.request();assert.equal(req.headers().authorization,'Bearer rhmath-sync-'+'s'.repeat(43));
  if(req.method()==='GET'){
   if(syncFault==='unknown404')return route.fulfill({status:404,json:{error:'unknown_route'}});
   return cloudRaw===null?route.fulfill({status:404,json:{error:'no_snapshot'}}):route.fulfill({status:200,headers:{ETag:cloudEtag,'Content-Type':'application/json'},body:cloudRaw});
  }
  assert.equal(req.method(),'POST');syncPuts++;const h=req.headers();
  if(syncFault==='invalidAck')return route.fulfill({status:200,headers:{ETag:'"false-success"'},json:{ok:false}});
  if(cloudRaw===null? h['if-none-match']!=='*':h['if-match']!==cloudEtag)return route.fulfill({status:412,json:{error:'snapshot_conflict'}});
  cloudRaw=req.postData();cloudEtag='"v2"';return route.fulfill({status:200,headers:{ETag:cloudEtag},json:{ok:true}});
 });
 await page.locator('#syncPanel summary').click();await page.locator('#syncCheck').click();
 await page.locator('#syncStatus').getByText('私有工作区已配置',{exact:false}).waitFor();
 await page.locator('#syncToken').fill('rhmath-sync-'+'s'.repeat(43));
 assert.equal(await page.locator('#syncPush').isDisabled(),true);assert.equal(syncPuts,0);
 await page.locator('#syncRead').click();await page.locator('#syncStatus').getByText('远端尚无快照',{exact:false}).waitFor();
 page.once('dialog',d=>d.accept());await page.locator('#syncPush').click();await page.locator('#syncStatus').getByText('已上传点击时',{exact:false}).waitFor();
 assert.equal(syncPuts,1);assert.ok(JSON.parse(cloudRaw).docs.some(d=>d.body==='# 导入成功'));
 cloudEtag='"external"';
 page.once('dialog',d=>d.accept());await page.locator('#syncPush').click();await page.locator('#syncStatus').getByText('远端已被其他设备更新',{exact:false}).waitFor();
 assert.equal(await page.locator('#syncPush').isDisabled(),true);
 // A generic 404 does not authorize initial creation, and a nominal HTTP
 // success with an explicit negative acknowledgement must revoke write eligibility.
 syncFault='unknown404';
 await page.locator('#syncRead').click();await page.locator('#syncStatus').getByText('无法确认远端为空',{exact:false}).waitFor();
 assert.equal(await page.locator('#syncPush').isDisabled(),true);assert.equal(syncPuts,2);
 cloudRaw=null;syncFault='';
 await page.locator('#syncRead').click();await page.locator('#syncStatus').getByText('远端尚无快照',{exact:false}).waitFor();
 syncFault='invalidAck';
 page.once('dialog',d=>d.accept());await page.locator('#syncPush').click();await page.locator('#syncStatus').getByText('上传回执无效',{exact:false}).waitFor();
 assert.equal(await page.locator('#syncPush').isDisabled(),true);assert.equal(syncPuts,3);
 assert.equal(cloudRaw,null);assert.equal(await page.locator('#source').inputValue(),'# 导入成功');
 await page.locator('#syncClear').click();assert.equal(await page.locator('#syncToken').inputValue(),'');
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('rhmath-sync-')),false);
 await page.locator('#syncPanel summary').click();
 if(name==='chromium'){
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  await page.locator('#copy').click();
  await page.locator('#status').getByText('已复制富文本',{exact:false}).waitFor();
  const copied=await page.evaluate(async()=>{const items=await navigator.clipboard.read();const html=items.find(x=>x.types.includes('text/html'));if(!html)throw Error('缺少富文本 MIME');return (await html.getType('text/html')).text()});
  assert.match(copied,/<h1[^>]*>导入成功<\/h1>/);
 }
 await page.locator('#publicationPanel summary').click();
 await page.locator('#publishCheck').click();
 assert.match(await page.locator('#publishSummary').textContent(),/HTML \d+ KiB/);
 await page.locator('#publishManual').click();
 assert.match(await page.locator('#manualCopyText').inputValue(),/导入成功/);
 await page.locator('#publishVersion').selectOption('batch');
 assert.equal(await page.locator('#manualCopyText').isHidden(),true);
 await page.locator('#publishCheck').click();
 assert.match(await page.locator('#publishSummary').textContent(),/尚未生成/);
 await page.locator('#publishVersion').selectOption('native');
 await page.locator('#publicationPanel summary').click();
 await page.locator('#formulaPanel summary').click();
 await page.locator('#formulaSource').fill('\\frac{1}{2}+\\sqrt{x}');
 await page.locator('#formulaRun').click();await page.locator('#formulaPreview:not([hidden])').waitFor();
 const svgDownload=page.waitForEvent('download');await page.locator('#formulaDownload').click();const svgFile=await svgDownload;assert.equal(svgFile.suggestedFilename(),'rhmath-formula.svg');
 const saved=await svgFile.path();const svg=await readFile(saved,'utf8');assert.match(svg,/<path\b/);assert.doesNotMatch(svg,/<script|<foreignObject|href=/i);
 await page.locator('#formulaSource').fill('\\href{https://example.org}{x}');await page.locator('#formulaRun').click();await page.locator('#formulaStatus').getByText('公式生成失败',{exact:false}).waitFor();
 assert.equal(await page.locator('#formulaDownload').isDisabled(),true);
 await page.locator('#source').fill('行内 $x^2$\n\n$$\n\\frac{1}{2}\n$$\n\n`$notmath$`');
 await page.waitForFunction(()=>document.querySelectorAll('#preview [data-rh-formula]').length===2);
 assert.equal(await page.locator('#preview [data-rh-formula]').count(),2);
 await page.locator('#batchRun').click();
 await page.waitForFunction(()=>/^(已转换 2 条公式|转换失败：|请先等待文章预览完成)/.test(document.getElementById('batchStatus').textContent),null,{timeout:30000});
 assert.match(await page.locator('#batchStatus').textContent(),/^已转换 2 条公式/,name+' '+viewport.width+' formula conversion');
 assert.equal(await page.locator('#batchDownload').isEnabled(),true);
 assert.equal(await page.locator('#batchCancel').isDisabled(),true);
 const batchDownload=page.waitForEvent('download');await page.locator('#batchDownload').click();const batchFile=await batchDownload;
 assert.equal(batchFile.suggestedFilename(),'rhmath-article-svg.html');
 const batchHtml=await readFile(await batchFile.path(),'utf8');assert.equal((batchHtml.match(/data:image\/svg\+xml;charset=utf-8,/g)||[]).length,2);assert.doesNotMatch(batchHtml,/<math\b/);assert.match(batchHtml,/\$notmath\$/);
 await page.locator('#batchFormat').selectOption('png');assert.equal(await page.locator('#batchDownload').isDisabled(),true);
 await page.locator('#batchRun').click();
 await page.waitForFunction(()=>/^(已转换 2 条公式|转换失败：|请先等待文章预览完成)/.test(document.getElementById('batchStatus').textContent),null,{timeout:30000});
 assert.match(await page.locator('#batchStatus').textContent(),/^已转换 2 条公式/,name+' '+viewport.width+' formula conversion');
 assert.equal(await page.locator('#batchDownload').isEnabled(),true);
 const pngBatchDownload=page.waitForEvent('download');await page.locator('#batchDownload').click();const pngBatchFile=await pngBatchDownload;
 assert.equal(pngBatchFile.suggestedFilename(),'rhmath-article-png.html');
 const pngBatchHtml=await readFile(await pngBatchFile.path(),'utf8');assert.equal((pngBatchHtml.match(/data:image\/png;base64,/g)||[]).length,2);assert.doesNotMatch(pngBatchHtml,/<math\b/);
 await page.locator('#source').fill('修改正文');assert.equal(await page.locator('#batchDownload').isDisabled(),true);
 await page.locator('#diagramPanel summary').click();
 await page.locator('#diagramSource').fill('flowchart LR\nA[开始] --> B{判断}\nB --> C[结束]');
 await requireDiagramPreview(page);
 const graphDownload=page.waitForEvent('download');await page.locator('#diagramDownload').click();const graphFile=await graphDownload;
 assert.equal(graphFile.suggestedFilename(),'rhmath-flowchart.svg');const graphSvg=await readFile(await graphFile.path(),'utf8');
 assert.match(graphSvg,/<svg\b/);assert.doesNotMatch(graphSvg,/<script|<foreignObject|<iframe|href="https?:/i);
 await page.locator('#diagramInsert').click();await page.locator('#preview img[alt="流程图"]').waitFor();
 await page.locator('#diagramSource').fill('flowchart TD\nclick A href "https://example.org"');await page.locator('#diagramRun').click();
 await page.locator('#diagramStatus').getByText('图表生成失败',{exact:false}).waitFor();
 assert.equal(await page.locator('#diagramDownload').isDisabled(),true);
 // A sequence symbol is static geometry, not permission to accept active content.
 const symbolChecks=await page.evaluate(async()=>{
  const {sanitizeDiagramSvg}=await import('/toolbox/mdnice-diagram.mjs');
  const svg=body=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">'+body+'</svg>';
  const valid='<defs><symbol id="actor" viewBox="0 0 10 10"><path d="M0 0L10 10"/></symbol></defs><use href="#actor"/>';
  const clean=sanitizeDiagramSvg(svg(valid));
  const rejected=[
   '<symbol><script>void(0)</script></symbol>',
   '<symbol><foreignObject/></symbol>',
   '<symbol onload="void(0)"/>',
   '<symbol><use href="https://example.org/icon.svg#actor"/></symbol>',
   '<symbol><path style="fill:url(https://example.org/p.svg)"/></symbol>',
   '<symbol><g xmlns="urn:foreign"/></symbol>'
  ].map(body=>{try{sanitizeDiagramSvg(svg(body));return false}catch{return true}});
  return {symbol:clean.includes('<symbol'),reference:clean.includes('href="#actor"'),rejected};
 });
 assert.deepEqual(symbolChecks,{symbol:true,reference:true,rejected:[true,true,true,true,true,true]});
 await page.locator('#diagramExample').selectOption('sequence');
 await requireDiagramPreview(page);
 const sequenceDownload=page.waitForEvent('download');await page.locator('#diagramDownload').click();
 const sequenceFile=await sequenceDownload;assert.equal(sequenceFile.suggestedFilename(),'rhmath-sequence.svg');
 const sequenceSvg=await readFile(await sequenceFile.path(),'utf8');assert.match(sequenceSvg,/<svg\b/);assert.doesNotMatch(sequenceSvg,/<script|<foreignObject|<iframe/i);
 await page.locator('#diagramExample').selectOption('pie');await requireDiagramPreview(page);
 const pieDownload=page.waitForEvent('download');await page.locator('#diagramDownload').click();const pieFile=await pieDownload;
 assert.equal(pieFile.suggestedFilename(),'rhmath-pie.svg');assert.match(await readFile(await pieFile.path(),'utf8'),/60\.0%/);
 await page.locator('#diagramExample').selectOption('bar');await page.locator('#diagramRun').click();
 await page.locator('#diagramPreview:not([hidden])').waitFor();
 const barDownload=page.waitForEvent('download');await page.locator('#diagramDownload').click();const barFile=await barDownload;
 assert.equal(barFile.suggestedFilename(),'rhmath-bar.svg');assert.match(await readFile(await barFile.path(),'utf8'),/<desc/);
 await page.locator('#diagramInsert').click();await page.locator('#preview img[alt="条形图"]').waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal page overflow');
 // Real cross-tab storage event: preserve the current unsaved editor and the other tab's original bytes.
 await page.locator('#source').fill('窗口 A 原稿');await page.locator('#preview').getByText('窗口 A 原稿').waitFor();
 const other=await context.newPage();
 await other.goto(origin+'/toolbox/mdnice.html');
 await other.locator('#preview').getByText('窗口 A 原稿').waitFor();
 const remoteRaw=await other.evaluate(()=>{
  const key='rhmath.markdown.library.v2',raw=JSON.parse(localStorage.getItem(key));
  raw.revision++;raw.docs.find(d=>d.id===raw.active).body='窗口 B 新稿';
  const result=JSON.stringify(raw);localStorage.setItem(key,result);return result;
 });
 await page.locator('#libraryStatus').getByText('另一窗口已更新文章库',{exact:false}).waitFor();
 await page.locator('#source').fill('窗口 A 未保存草稿');
 assert.equal(await page.locator('#recoveryPanel').evaluate(el=>el.open),true);
 const emergencyDownload=page.waitForEvent('download');await page.locator('#recoveryDraft').click();
 const emergencyFile=await emergencyDownload;
 assert.equal(emergencyFile.suggestedFilename(),'rhmath-mdnice-emergency.json');
 const emergency=JSON.parse(await readFile(await emergencyFile.path(),'utf8'));
 assert.equal(emergency.reason,'storage-conflict');assert.equal(emergency.draft.body,'窗口 A 未保存草稿');
 const originalDownload=page.waitForEvent('download');await page.locator('#recoveryRaw').click();
 const originalFile=await originalDownload;
 assert.equal(await readFile(await originalFile.path(),'utf8'),remoteRaw);
 assert.equal(await page.evaluate(()=>localStorage.getItem('rhmath.markdown.library.v2')),remoteRaw);
 await other.close();
 // The conflict tab may not overwrite storage. A healthy tab imports only the draft as a new document.
 await page.reload();await page.locator('#preview').getByText('窗口 B 新稿').waitFor();
 await page.locator('#recoveryPanel summary').click();
 page.once('dialog',d=>d.accept());
 await page.locator('#recoveryImport').setInputFiles({name:'emergency.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(emergency))});
 await page.locator('#recoveryStatus').getByText('草稿已另存为新文章并保存',{exact:false}).waitFor();
 assert.equal(await page.locator('#source').inputValue(),'窗口 A 未保存草稿');
 assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('rhmath.markdown.library.v2')).docs.some(d=>d.body==='窗口 B 新稿')));
 assert.deepEqual(errors,[],name+' '+viewport.width+' page errors');assert.deepEqual(external,[],name+' '+viewport.width+' nonlocal requests');
 console.log(name,viewport.width,'真实浏览器排版、文章、公式、导入、导出及安全回归通过');
 await context.close();
 }
 }finally{await browser.close()}
 }
}finally{await new Promise(r=>server.close(r))}
