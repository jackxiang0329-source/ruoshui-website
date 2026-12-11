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

 // Explicitly seed the existing project store, not a new personal-file database.
 const projectId='1234567890abcdef1234567890abcdef';
 await page.evaluate(async id=>{
  const {openProjects,createProject}=await import('/research-project-store.mjs');
  const {newProject}=await import('/research-project-core.mjs');
  const db=await openProjects();try{await createProject(db,newProject(id,'本机文件验收项目'))}finally{db.close()}
 },projectId);
 assert.equal(await page.locator('#fileRefProject').isDisabled(),true);
 await page.locator('#fileRefLoad').click();
 await waitText(page,'fileRefStatus','本机项目列表已读取');
 await page.locator('#fileRefProject').selectOption(projectId);
 await waitText(page,'fileRefSummary','版本 0');
 const fixture={name:'原始资料.txt',mimeType:'text/plain',buffer:Buffer.from('abc')};
 await page.locator('#fileRefInput').setInputFiles(fixture);
 await page.locator('#fileRefRegister').click();
 await waitText(page,'fileRefStatus','已登记文件名称');
 await waitText(page,'fileRefSummary','版本 1');
 await waitText(page,'fileRefList','ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
 await page.locator('#fileRefInput').setInputFiles({...fixture,name:'不同文件名.txt'});
 await page.locator('#fileRefRegister').click();
 await waitText(page,'fileRefStatus','未新增重复引用');
 await waitText(page,'fileRefSummary','版本 1');
 await page.locator('#fileRefSearch').fill('不存在的资料');assert.equal(await page.locator('#fileRefList article').count(),0);
 await page.locator('#fileRefSearch').fill('原始资料');assert.equal(await page.locator('#fileRefList article').count(),1);
 await page.locator('#fileRefOriginals').setInputFiles([fixture,{...fixture,name:'不匹配.txt',buffer:Buffer.from('wrong')}]);
 await page.locator('#fileRefVerify').click();await waitText(page,'fileRefAudit','匹配 1；未匹配 0；未登记 1');
 // Cross-tab project revision change rejects stale writes without replacing existing content.
 await second.evaluate(async id=>{
  const {openProjects,getProject,commitProject}=await import('/research-project-store.mjs');
  const db=await openProjects();try{const p=await getProject(db,id);await commitProject(db,id,p.revision,{type:'rename',title:'已在其他标签修改'})}finally{db.close()}
 },projectId);
 await page.locator('#fileRefInput').setInputFiles({...fixture,name:'不得写入.txt',buffer:Buffer.from('stale')});
 await page.locator('#fileRefRegister').click();await waitText(page,'fileRefStatus','本机操作未完成');
 await page.locator('#fileRefLoad').click();await waitText(page,'fileRefStatus','本机项目列表已读取');
 await page.locator('#fileRefProject').selectOption(projectId);await waitText(page,'fileRefSummary','版本 2');
 const stored=await page.evaluate(async id=>{const {openProjects,getProject}=await import('/research-project-store.mjs');const db=await openProjects();try{return await getProject(db,id)}finally{db.close()}},projectId);
 assert.equal(stored.title,'已在其他标签修改');assert.equal(stored.files.length,1);assert.deepEqual(Object.keys(stored.files[0]).sort(),['bytes','name','sha256']);
 assert.ok(!(JSON.stringify(await readState(page))).includes('原始资料'));
 console.log('统一文件引用真实浏览器：复用项目库、原件摘要、去重、检索、错件识别、版本冲突及无正文存储通过');

 const tasks=['11111111111111111111111111111111','22222222222222222222222222222222'];
 await page.evaluate(async ({id,tasks})=>{
  const {openProjects,getProject,commitProject}=await import('/research-project-store.mjs');
  const db=await openProjects();try{
   let p=await getProject(db,id);
   for(let i=0;i<tasks.length;i++)p=await commitProject(db,id,p.revision,{type:'add-task',task:{id:tasks[i],module:'math',title:'测试任务 '+(i+1),inputs:[p.files[0].sha256],dependsOn:i?[tasks[0]]:[]}});
  }finally{db.close()}
 },{id:projectId,tasks});
 await page.locator('#fileRefLoad').click();await waitText(page,'fileRefStatus','本机项目列表已读取');
 await page.locator('#fileRefProject').selectOption(projectId);await waitText(page,'fileRefSummary','版本 4');
 await page.locator('#planGoal').fill('完成两项任务');
 await page.locator('#planPrepare').click();await waitText(page,'planStatus','已生成本机规划请求');
 const messages=JSON.parse(await page.locator('#planMessages').inputValue());
 assert.equal(messages.length,2);assert.equal(JSON.parse(messages[1].content).tasks.length,2);
 await page.locator('#planReply').fill(JSON.stringify({taskIds:[tasks[1]]}));
 await page.locator('#planValidate').click();await waitText(page,'planStatus','候选计划不符合');
 assert.equal(await page.locator('#planExport').isDisabled(),true);
 await page.locator('#planReply').fill(JSON.stringify({taskIds:[tasks[1],tasks[0]]}));
 await page.locator('#planValidate').click();await waitText(page,'planStatus','未执行任何任务');
 const planDownload=page.waitForEvent('download');await page.locator('#planExport').click();
 const planFile=await planDownload;
 assert.deepEqual(JSON.parse(await readFile(await planFile.path(),'utf8')),{schema:'rhmath-project-batch-plan/1',projectId,revision:4,taskIds:tasks});
 await page.locator('#planGoal').fill('修改目标');assert.equal(await page.locator('#planExport').isDisabled(),true);
 // Shared profile writes the exact existing key and never handles credentials or performs requests.
 await page.locator('#modelEndpoint').fill('https://api.example.com/v1/chat/completions?key=fixture-secret');
 await page.locator('#modelId').fill('test-model');
 await page.locator('#modelProfileSave').click();await waitText(page,'modelProfileStatus','操作未完成');
 assert.equal(await page.evaluate(()=>localStorage.getItem('rhmath-model-profile-v1')),null);
 await page.locator('#modelEndpoint').fill('https://api.example.com/v1/chat/completions');
 page.once('dialog',d=>d.dismiss());await page.locator('#modelProfileSave').click();
 assert.equal(await page.evaluate(()=>localStorage.getItem('rhmath-model-profile-v1')),null);
 page.once('dialog',d=>d.accept());await page.locator('#modelProfileSave').click();await waitText(page,'modelProfileStatus','已保存共享配置');
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('rhmath-model-profile-v1'))),{protocol:'openai',endpoint:'https://api.example.com/v1/chat/completions',model:'test-model'});
 await second.locator('#modelProfileLoad').click();await waitText(second,'modelProfileStatus','已载入共享非密钥配置');
 assert.equal(await second.locator('#modelId').inputValue(),'test-model');
 page.once('dialog',d=>d.accept());await page.locator('#modelProfileClear').click();await waitText(page,'modelProfileStatus','已删除共享配置');
 await waitText(second,'modelProfileStatus','其他标签页已修改共享配置');
 assert.equal(await second.locator('#modelId').inputValue(),'');
 assert.equal(await page.evaluate(()=>localStorage.getItem('rhmath-model-profile-v1')),null);
 console.log('统一模型及任务规划：共享非密钥配置、拒绝含密钥地址、确认与清除、依赖排序、候选清单导出及无自动执行通过');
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
