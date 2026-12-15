import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
export function validateGroups(groups){
 if(!groups||typeof groups!=='object'||Array.isArray(groups)||Object.keys(groups).length===0)throw Error('巡检清单不能为空或非对象');
 const seen=new Set();
 for(const [group,commands] of Object.entries(groups)){
  if(!/^[a-z][a-z0-9-]*$/.test(group)||!Array.isArray(commands)||!commands.length)throw Error('无效测试分组');
  for(const args of commands){
   if(!Array.isArray(args)||!args.length||args.some(x=>typeof x!=='string'))throw Error('无效测试参数');
   // The approval manifest is the only allowed non-script path, with an exact command.
   const approvalCheck=JSON.stringify(args)===JSON.stringify(['scripts/preview-ruoshui-catalog-import.mjs','--check','data/catalog/approved-manifest.json']);
   const paths=args.filter(x=>!x.startsWith('--'));
   if(!approvalCheck&&(paths.length!==1||! /^(?:scripts|cloudflare-rh)\/[a-zA-Z0-9_./-]+\.(?:mjs|js|py)$/.test(paths[0])||paths[0].split('/').some(x=>x==='..'||x==='.')))throw Error('无效测试路径');
   // Separate interpreter flags from script arguments; never allow arbitrary Node options.
   const file=paths[0],index=args.indexOf(file),before=args.slice(0,index),after=args.slice(index+1);
   if(!approvalCheck){
   if(new Set(args).size!==args.length||before.some(x=>!['--check','--experimental-sqlite','--unhandled-rejections=strict'].includes(x))||after.length>1)throw Error('无效测试选项');
   if(file.endsWith('.py')&&before.length)throw Error('Python 参数无效');
   if(before.includes('--check')&&(before.length!==1||after.length))throw Error('语法检查参数无效');
   if(after.length&&after[0]!=='--self-test'&&!(after[0]==='--worker'&&['scripts/test-ruoshui-catalog-gateway.mjs','scripts/test-ruoshui-catalog-http-loopback.mjs'].includes(file)))throw Error('无效脚本参数');
   }
   const key=JSON.stringify(args);if(seen.has(key))throw Error('重复测试：'+key);seen.add(key);
  }
 }
 return seen.size;
}
export function runChecks(groups,{run=spawnSync,timeout=180000,cwd=root,output=console.log}={}){
 validateGroups(groups);const results=[];
 for(const [group,commands] of Object.entries(groups))for(const args of commands){
  const start=Date.now(),file=args.find(x=>!x.startsWith('--')),program=file.endsWith('.py')?'python3':process.execPath;
  output('开始 '+group+' '+args.join(' '));
  let result;try{result=run(program,args,{cwd,timeout,stdio:'inherit',shell:false,killSignal:'SIGKILL',env:Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(?:PATH|HOME|USERPROFILE|SYSTEMROOT|TMPDIR|TEMP|TMP|LANG|LC_[A-Z_]+|TZ|CI|NODE_PATH|PYTHONPATH)$/.test(k)))})}catch(e){result={error:e}}
  const status=result.error?.code==='ETIMEDOUT'?'timeout':result.error?'error':result.status===0&&!result.signal?'passed':'failed';
  results.push({group,args,status,exitCode:result.status??null,signal:result.signal??null,elapsedMs:Date.now()-start});
  output(status+' '+args.join(' '));
 }
 return results;
}
function selfTest(){
 for(const invalid of [null,undefined,{},[],true,0,'',{'site':[]}]){
  assert.throws(()=>validateGroups(invalid));
  assert.throws(()=>runChecks(invalid,{run:()=>assert.fail('无效清单不得启动子进程'),output:()=>{}}),/无效测试分组|巡检清单不能为空或非对象/);
 }
 const group={one:[['scripts/a.mjs'],['--experimental-sqlite','scripts/b.mjs'],['scripts/c.mjs','--self-test'],['scripts/d.mjs'],['scripts/e.py','--self-test']]};
 let n=0;const outputs=[{status:0},{status:1},{error:{code:'ETIMEDOUT'}},{error:{code:'ENOENT'}},{status:0}];
 const results=runChecks(group,{run:(program,args,options)=>{assert.equal(options.shell,false);assert.equal(options.timeout,180000);assert.equal(program,args[0].endsWith('.py')?'python3':process.execPath);return outputs[n++]},output:()=>{}});
 assert.deepEqual(results.map(x=>x.status),['passed','failed','timeout','error','passed']);assert.equal(n,5);
 for(const bad of [[['../evil.mjs']],[['scripts/../evil.mjs']],[['scripts/a.mjs','--eval']],[['scripts/a.mjs'],['scripts/a.mjs']],[['scripts/a.mjs','scripts/b.mjs']]])assert.throws(()=>validateGroups({bad}));
 const worker=['--experimental-sqlite','--unhandled-rejections=strict','scripts/test-ruoshui-catalog-gateway.mjs','--worker'];
 assert.equal(validateGroups({worker:[worker,['--unhandled-rejections=strict','scripts/a.mjs'],['scripts/test-ruoshui-catalog-http-loopback.mjs','--worker']]}),3);
 for(const bad of [['--worker','scripts/test-ruoshui-catalog-gateway.mjs'],['scripts/a.mjs','--worker'],['scripts/a.mjs','--unhandled-rejections=strict'],['--unhandled-rejections=strict','scripts/a.py'],['--check','scripts/a.mjs','--self-test'],['--check','--experimental-sqlite','scripts/a.mjs'],['--experimental-sqlite','--experimental-sqlite','scripts/a.mjs'],['scripts/a.mjs','--self-test','--self-test'],['--self-test','scripts/a.mjs'],['--require','scripts/a.mjs'],['scripts/a.mjs','--check']])assert.throws(()=>validateGroups({bad:[bad]}));
 const approval=['scripts/preview-ruoshui-catalog-import.mjs','--check','data/catalog/approved-manifest.json'];
 assert.equal(validateGroups({approval:[approval]}),1);
 for(const bad of [[...approval,'--self-test'],[approval[0],approval[1],'data/catalog/other.json'],[approval[0],'--compare',approval[2]],['scripts/a.mjs',approval[1],approval[2]],[approval[0],approval[2],approval[1]]])assert.throws(()=>validateGroups({bad:[bad]}));
 const real=runChecks({syntax:[['--check','scripts/run-ruoshui-checks.mjs']]},{output:()=>{}});assert.equal(real[0].status,'passed');
 console.log('统一巡检器自检通过：真实子进程、失败/超时/缺失继续运行、参数限制和去重');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const arg=process.argv[2]||'all';if(arg==='--self-test'){selfTest();process.exit(0)}
 const manifest=JSON.parse(readFileSync(new URL('./ruoshui-checks.json',import.meta.url),'utf8'));const total=validateGroups(manifest.groups);
 if(arg==='--list'){console.log(JSON.stringify({total,groups:manifest.groups},null,2));process.exit(0)}
 if(arg!=='all'&&!Object.hasOwn(manifest.groups,arg))throw Error('未知测试分组');
 const groups=arg==='all'?manifest.groups:{[arg]:manifest.groups[arg]};
 const results=runChecks(groups);const counts={passed:0,failed:0,timeout:0,error:0};for(const r of results)counts[r.status]++;
 const report={revision:process.env.GITHUB_SHA||null,group:arg,counts,results};const file=resolve(root,'test-results','ruoshui-'+arg+'.json');mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify(report,null,2)+'\n');
 const summary=['## 弱水百宝箱巡检：'+arg,'','通过 '+counts.passed+' / 失败 '+counts.failed+' / 超时 '+counts.timeout+' / 错误 '+counts.error,'','| 测试 | 状态 |','| --- | --- |',...results.map(r=>'| `'+r.args.join(' ')+'` | '+r.status+' |')].join('\n')+'\n';
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);console.log(summary);if(counts.passed!==results.length)process.exitCode=1;
}
