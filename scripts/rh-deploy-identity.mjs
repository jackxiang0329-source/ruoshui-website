import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const shaPattern=/^[a-f0-9]{40}$/;
export function verifyProductionIdentity({ref,event,sha,checkout,release},requireRelease=false){
 if(ref!=='refs/heads/main'||!['push','workflow_dispatch'].includes(event))throw Error('仅允许 main 推送或 main 手动触发生产部署。');
 if(typeof sha!=='string'||!shaPattern.test(sha)||checkout!==sha)throw Error('检出提交与生产部署触发提交不一致。');
 if(requireRelease&&(!release||release.revision!==sha||release.openMathSchema!=='0006'||release.homepage!=='ruoshui-toolbox'||release.rhCollection!=='retired'))throw Error('发布清单与生产构建提交或发布规范不一致。');
 return true;
}
// Require an exact, fresh remote ref rather than a potentially stale tracking ref.
export function verifyRemoteMain(sha,output){
 if(typeof sha!=='string'||!shaPattern.test(sha)||typeof output!=='string'||output.trim()!==sha+'\trefs/heads/main')throw Error('远端 main 已变化或无法确认，停止本次生产部署。');
 return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv[2]==='--self-test'){
  const sha='a'.repeat(40),base={ref:'refs/heads/main',event:'push',sha,checkout:sha};
  const release={revision:sha,openMathSchema:'0006',homepage:'ruoshui-toolbox',rhCollection:'retired'};
  const valid=[['main push',base,false],['main dispatch',{...base,event:'workflow_dispatch'},false],['release',{...base,release},true]];
  const invalid=[['feature branch',{...base,ref:'refs/heads/feature'},false],['tag',{...base,ref:'refs/tags/v1'},false],['PR',{...base,event:'pull_request'},false],['empty sha',{...base,sha:''},false],['malformed sha',{...base,sha:'main',checkout:'main'},false],['checkout mismatch',{...base,checkout:'b'.repeat(40)},false],['missing release',base,true],['stale revision',{...base,release:{...release,revision:'b'.repeat(40)}},true],['wrong schema',{...base,release:{...release,openMathSchema:'0005'}},true],['wrong homepage',{...base,release:{...release,homepage:'old'}},true],['wrong collection',{...base,release:{...release,rhCollection:'active'}},true]];
  for(const [name,v,required] of valid){assert.equal(verifyProductionIdentity(v,required),true,name);console.log('PASS',name)}
  for(const [name,v,required] of invalid){assert.throws(()=>verifyProductionIdentity(v,required),name);console.log('PASS rejects',name)}
  assert.equal(verifyRemoteMain(sha,sha+'\trefs/heads/main\n'),true);
  for(const output of ['',null,'b'.repeat(40)+'\trefs/heads/main',sha+'\trefs/heads/other',sha+'\trefs/heads/main\n'+sha+'\trefs/heads/main',sha+' refs/heads/main'])assert.throws(()=>verifyRemoteMain(sha,output));
  console.log('RHMath deploy identity: '+(valid.length+invalid.length+7)+' cases passed');
 }else{
  const mode=process.argv[2];
  if(!['--checkout','--release','--fresh-release'].includes(mode)||process.argv.length!==3)throw Error('Expected --checkout, --release or --fresh-release');
  const checkout=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const release=mode!=='--checkout'?JSON.parse(await readFile('dist-rh/open-math-release.json','utf8')):undefined;
  verifyProductionIdentity({ref:process.env.GITHUB_REF,event:process.env.GITHUB_EVENT_NAME,sha:process.env.GITHUB_SHA,checkout,release},mode!=='--checkout');
  if(mode==='--fresh-release'){
   let remote;try{remote=execFileSync('git',['ls-remote','--exit-code','origin','refs/heads/main'],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','ignore'],env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})}catch{throw Error('无法读取远端 main，停止生产部署。')}
   verifyRemoteMain(process.env.GITHUB_SHA,remote);
  }
  console.log('RHMath production identity verified: '+mode);
 }
}
