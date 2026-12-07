import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PROFILE_KEY,validateModelProfile,saveModelProfile,readModelProfile,clearModelProfile,mountModelProfile,bindModelEdits} from '../cloudflare-rh/src/latex-ai-shared-profile.js';
const presets=JSON.parse(readFileSync(new URL('../src/services/deviceApiPresets.json',import.meta.url),'utf8'));
for(const [id,p] of Object.entries(presets)){const v=validateModelProfile({protocol:p.protocol,endpoint:p.endpoint,model:p.model||'actual-model'});assert.equal(v.endpoint,p.endpoint,id)}
const p={protocol:'openai',endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-chat'};
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
assert.equal(readModelProfile(storage),null);assert.deepEqual(saveModelProfile(storage,p),p);assert.deepEqual(readModelProfile(storage),p);
for(const bad of [{...p,key:'secret'},{...p,vision:true},{...p,endpoint:'http://api.example.com/v1/chat/completions'},{...p,endpoint:'https://secret@api.example.com/v1/chat/completions'},{...p,endpoint:'https://api.example.com/v1/chat/completions?key=secret'},{...p,endpoint:'https://api.example.com/secret/v1/chat/completions'},{...p,endpoint:'https://api.example.com/v1/chat/completions#secret'},{...p,protocol:'responses'},{...p,model:''},{...p,model:'has space'}])assert.throws(()=>saveModelProfile(storage,bad));
assert.deepEqual(readModelProfile(storage),p);
data.set(PROFILE_KEY,JSON.stringify({...p,key:'secret'}));assert.throws(()=>readModelProfile(storage));clearModelProfile(storage);assert.equal(readModelProfile(storage),null);
let applied=null,allowed=true,approved=false;const buttons={save:{},load:{},clear:{},status:{}};
mountModelProfile({...buttons,read:()=>p,apply:v=>{applied=v},canChange:()=>allowed,storage:()=>storage,approve:()=>approved});
buttons.save.onclick();assert.equal(readModelProfile(storage),null);approved=true;buttons.save.onclick();assert.deepEqual(readModelProfile(storage),p);
allowed=false;buttons.load.onclick();assert.equal(applied,null);allowed=true;buttons.load.onclick();assert.deepEqual(applied,p);
buttons.clear.onclick();assert.equal(readModelProfile(storage),null);
console.log('13个现有预设、四协议非密钥共享合同、非法路径与凭据拒绝、显式确认及执行期间阻断通过');

let invalidations=0;const inputs=[new EventTarget(),new EventTarget()];bindModelEdits(inputs,()=>invalidations++);inputs[0].dispatchEvent(new Event('input'));inputs[1].dispatchEvent(new Event('input'));inputs[0].dispatchEvent(new Event('change'));assert.equal(invalidations,2);
