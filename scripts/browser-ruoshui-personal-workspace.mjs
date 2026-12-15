// Independent Chromium verification of the real public files; no production credentials.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {build} from 'esbuild';
const workerBundles=new Map();
for(const name of ['math','research']){
 const built=await build({entryPoints:[fileURLToPath(new URL('../cloudflare-rh/src/latex-'+name+'-worker.js',import.meta.url))],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false});
 workerBundles.set('/static/latex/'+name+'-worker.js',built.outputFiles[0].contents);
}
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
  if(workerBundles.has(pathname)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'none'"});res.end(workerBundles.get(pathname));return}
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
 // Wait for the specific asynchronous dialog and its handler to finish.
 // A click alone does not await the IndexedDB lookup preceding confirm().
 async function confirmClick(p,selector,accept,expected,action=()=>p.locator(selector).click()){
  let listener,timer;
  const handled=new Promise((resolve,reject)=>{
   listener=async dialog=>{
    try{assert.equal(dialog.type(),'confirm');assert.ok(dialog.message().includes(expected),dialog.message());await (accept?dialog.accept():dialog.dismiss());resolve()}
    catch(e){try{await dialog.dismiss()}catch{}reject(e)}
   };
   p.once('dialog',listener);
   timer=setTimeout(()=>reject(Error('Expected confirm did not appear: '+expected)),10000);
  });
  try{await Promise.all([handled,action()]);await p.waitForFunction(()=>!document.getElementById('fileRefLoad').disabled)}
  finally{clearTimeout(timer);p.off('dialog',listener)}
 }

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
 const importPlan=async candidate=>{
  await page.locator('#planImportFile').setInputFiles({name:'plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(candidate))});
  await page.locator('#planImport').click();
  await page.waitForFunction(()=>!document.getElementById('fileRefLoad').disabled&&document.getElementById('planImportFile').files.length===0);
 };
 const candidate={schema:'rhmath-project-batch-plan/1',projectId,revision:4,taskIds:tasks};
 for(const bad of [{...candidate,revision:3},{...candidate,projectId:'9'.repeat(32)},{...candidate,taskIds:[tasks[1]]},{...candidate,extra:'do not execute'}]){
  await importPlan(bad);await waitText(page,'planStatus','计划导入失败');assert.equal(await page.locator('#planRun').isDisabled(),true);
 }
 await importPlan({...candidate,taskIds:[...tasks].reverse()});await waitText(page,'planStatus','已导入并核验同版本候选计划');
 assert.equal(await page.locator('#planRun').isEnabled(),true);assert.equal(await page.locator('#planResultExport').isDisabled(),true);
 assert.equal(await page.locator('#planReply').inputValue(),JSON.stringify({taskIds:tasks}));
 assert.equal(await page.locator('#workflowLevels .workflow-level').count(),2);
 assert.equal(await page.locator('#workflowLevels [data-selected="true"]').count(),2);
 await waitText(page,'workflowSummary','2 项候选');
 assert.match(await page.locator('#workflowLevels [data-task="'+tasks[1]+'"]').innerText(),/前序：#1/);
 await page.locator('#planImportFile').setInputFiles({name:'new-plan.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 assert.equal(await page.locator('#planRun').isDisabled(),true);
 assert.equal(await page.locator('#workflowLevels [data-selected="true"]').count(),0);
 await importPlan(candidate);await waitText(page,'planStatus','已导入并核验同版本候选计划');
 await waitText(page,'fileRefSummary','版本 4');
 await page.locator('#planGoal').fill('清除导入计划');assert.equal(await page.locator('#planRun').isDisabled(),true);
 console.log('个人工作台候选计划导入：严格项目/版本/依赖/字段拒绝，正确计划只核验不执行');
 // Manual selection is only a draft until the same project validator succeeds.
 const choice=id=>page.locator('[data-workflow-choice="'+id+'"]');
 await choice(tasks[1]).check();
 assert.equal(await page.locator('#planRun').isDisabled(),true);
 assert.equal(await page.locator('#workflowLevels [data-draft="true"]').count(),1);
 await page.locator('#workflowValidate').click();
 await page.waitForFunction(()=>!document.getElementById('fileRefLoad').disabled);
 await waitText(page,'planStatus','候选计划不符合');
 assert.equal(await page.locator('#planRun').isDisabled(),true);
 assert.equal(await choice(tasks[1]).isChecked(),true);
 await choice(tasks[0]).check();
 await page.locator('#workflowValidate').click();
 await page.waitForFunction(()=>!document.getElementById('fileRefLoad').disabled);
 await waitText(page,'workflowDraftStatus','已核验 2 项候选');
 assert.equal(await page.locator('#planRun').isEnabled(),true);
 assert.equal(await page.locator('#workflowLevels [data-selected="true"]').count(),2);
 assert.equal(await page.locator('#workflowLevels [data-draft="true"]').count(),0);
 await page.locator('#planRunFiles').setInputFiles(fixture);
 await choice(tasks[0]).uncheck();
 assert.equal(await page.locator('#planRun').isDisabled(),true);
 assert.equal(await page.locator('#planRunFiles').evaluate(el=>el.files.length),0);
 assert.equal(await page.locator('#workflowLevels [data-draft="true"]').count(),1);
 await page.locator('#workflowClear').click();
 assert.equal(await page.locator('#planReply').inputValue(),'');
 assert.equal(await page.locator('#workflowLevels input:checked').count(),0);
 assert.equal(await page.locator('#workflowValidate').isDisabled(),true);
 await waitText(page,'fileRefSummary','版本 4');
 const unchanged=await page.evaluate(async id=>{
  const {openProjects,getProject}=await import('/research-project-store.mjs');
  const db=await openProjects();try{return await getProject(db,id)}finally{db.close()}
 },projectId);
 assert.equal(unchanged.revision,4);assert.ok(unchanged.tasks.every(t=>!t.receipt));
 console.log('交互候选工作流：手动勾选、缺失前序拒绝、明确核验、变更失效、原件清除及不写入不执行通过');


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

 // Execute a separate valid three-module project with the real bundled workers.
 const executionId='abcdef1234567890abcdef1234567890',executionTasks=['33333333333333333333333333333333','44444444444444444444444444444444','55555555555555555555555555555555'];
 const inputs=[{op:'expand',expression:'(x+1)^3'},{op:'balance_reaction',equation:'H2 + O2 -> H2O'},{variables:[{name:'m',value:2,unit:'kg',u:.1},{name:'v',value:3,unit:'m/s',u:.2}],expression:{op:'mul',left:.5,right:{op:'mul',left:{var:'m'},right:{op:'pow',arg:{var:'v'},power:2}}},outputUnit:'J',correlation:null,coverageFactor:2}];
 const names=['math.json','research.json','measurement.json'];
 await page.evaluate(async ({id,ids,inputs,names})=>{
  const {openProjects,createProject,commitProject}=await import('/research-project-store.mjs');
  const {newProject,fileReference}=await import('/research-project-core.mjs');
  const db=await openProjects();try{
   let p=await createProject(db,newProject(id,'真实跨学科执行验收'));
   for(let i=0;i<inputs.length;i++){
    const ref=await fileReference(new File([JSON.stringify(inputs[i])],names[i]));
    p=await commitProject(db,id,p.revision,{type:'add-file',file:ref});
    p=await commitProject(db,id,p.revision,{type:'add-task',task:{id:ids[i],module:['math','research','measurement'][i],title:'真实任务 '+(i+1),inputs:[ref.sha256],dependsOn:i?[ids[i-1]]:[]}});
   }
  }finally{db.close()}
 },{id:executionId,ids:executionTasks,inputs,names});
 await page.locator('#fileRefLoad').click();await waitText(page,'fileRefStatus','本机项目列表已读取');
 await page.locator('#fileRefProject').selectOption(executionId);await waitText(page,'fileRefSummary','版本 6');
 const prepareExecution=async()=>{
  await page.locator('#planReply').fill(JSON.stringify({taskIds:[...executionTasks].reverse()}));
  await page.locator('#planValidate').click();await waitText(page,'planStatus','未执行任何任务');
 };
 await prepareExecution();
 const originals=inputs.map((input,i)=>({name:names[i],mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input))}));
 // Missing original must reject the whole preflight, without starting a task.
 await page.locator('#planRunFiles').setInputFiles(originals.slice(0,2));
 await confirmClick(page,'#planRun',true,'明确执行 3 项');await waitText(page,'planRunStatus','执行未完成');
 await waitText(page,'fileRefSummary','版本 6');
 assert.equal(await page.locator('#planResultExport').isDisabled(),true);
 await prepareExecution();
 await page.locator('#planRunFiles').setInputFiles(originals);
 await confirmClick(page,'#planRun',false,'明确执行 3 项');await waitText(page,'fileRefSummary','版本 6');
 assert.equal(await page.locator('#planRun').isEnabled(),true);
 assert.equal(await page.locator('#planResultExport').isDisabled(),true);
 await confirmClick(page,'#planRun',true,'明确执行 3 项');await waitText(page,'planRunStatus','已提交 3/3 项');
 await waitText(page,'fileRefSummary','版本 9');
 await page.waitForFunction(()=>!document.getElementById('fileRefLoad').disabled);
 await waitText(page,'workflowSummary','3 项直接执行回执');
 assert.equal(await page.locator('#workflowLevels [data-receipt="direct"]').count(),3);
 assert.equal(await page.locator('#workflowLevels [data-selected="true"]').count(),0);
 const resultDownload=page.waitForEvent('download');await confirmClick(page,'#planResultExport',true,'下载本机结果包');
 const bundle=JSON.parse(await readFile(await (await resultDownload).path(),'utf8'));
 assert.equal(bundle.schema,'rhmath-project-batch-result/1');assert.equal(bundle.failure,null);assert.equal(bundle.revision,9);
 assert.deepEqual(bundle.records.map(x=>x.id),executionTasks);
 assert.equal(JSON.parse(bundle.records[2].recordJson).result.value,9);
 assert.deepEqual(bundle.records.map(x=>x.receipt.kind),['math-local-executed/1','research-local-executed/1','measurement-local-executed/1']);
 const verified=await page.evaluate(async ({id,bundle})=>{
  const {openProjects,getProject}=await import('/research-project-store.mjs');
  const {verifyProjectResultBundle}=await import('/research-project-core.mjs');
  const db=await openProjects();try{
   const p=await getProject(db,id);
   await verifyProjectResultBundle(p,new File([JSON.stringify(bundle)],'result.json'));
   return p.tasks.every(t=>!!t.receipt);
  }finally{db.close()}
 },{id:executionId,bundle});
 assert.equal(verified,true);
 // Reloading project metadata cannot silently discard a completed result.
 await page.locator('#fileRefLoad').click();await waitText(page,'fileRefStatus','本机项目列表已读取');
 assert.equal(await page.locator('#planResultExport').isEnabled(),true);
 await waitText(page,'planResultInfo',executionId+' · v9 · 3 项');
 // Refuse a cross-project switch: preserve both selection and historical result.
 await confirmClick(page,'#fileRefProject',false,'切换项目',()=>page.locator('#fileRefProject').selectOption(projectId));
 assert.equal(await page.locator('#fileRefProject').inputValue(),executionId);
 assert.equal(await page.locator('#planResultExport').isEnabled(),true);
 await confirmClick(page,'#planResultDiscard',false,'清除当前页面内存');
 assert.equal(await page.locator('#planResultExport').isEnabled(),true);
 // A complete result is not a resumable partial result.
 await page.locator('#planResumeFile').setInputFiles({name:'full.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await page.locator('#planResume').click();await waitText(page,'planRunStatus','未通过');
 assert.equal(await page.locator('#planRun').isDisabled(),true);
 await confirmClick(page,'#planResultDiscard',true,'清除当前页面内存');
 assert.equal(await page.locator('#planResultExport').isDisabled(),true);
 await waitText(page,'planResultInfo','当前页面无待保存结果包');
 console.log('个人空间真实跨学科执行：全批原件预检拒绝、确认取消、数学/科研Worker与测量、三项真实回执、结果包重新核验通过');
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
