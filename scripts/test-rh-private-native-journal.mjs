import assert from 'node:assert/strict';
import {createPrivateJournal,validatePrivateJournal,withPrivateJournalLock,PRIVATE_JOURNAL_KEY,PRIVATE_JOURNAL_LOCK} from '../cloudflare-rh/src/latex-private-journal.js';

const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
const first=createPrivateJournal(storage),second=createPrivateJournal(storage);
const record={schema:1,jobId:'a'.repeat(32),createdAt:Date.now(),releaseOnly:false,
 expected:{main:'main.tex',engine:'xelatex',projectSha256:'b'.repeat(64)}};
assert.equal(first.read(),null);
assert.deepEqual(first.write({...record,token:'secret',source:'secret',pdf:'secret',expected:{...record.expected,token:'secret'}},null),record);
assert.deepEqual(second.read(),record);
assert.equal(values.get(PRIVATE_JOURNAL_KEY).includes('secret'),false);
assert.throws(()=>second.write({...record,jobId:'c'.repeat(32)},null),/其他页面/);
assert.throws(()=>second.write({...record,jobId:'c'.repeat(32)},record.jobId),/其他页面/);
assert.throws(()=>second.remove('c'.repeat(32)),/其他页面/);
assert.throws(()=>second.removeInvalid(),/记录有效/);
assert.deepEqual(first.read(),record);
const release={...record,releaseOnly:true};
assert.deepEqual(second.write(release,record.jobId),release);
assert.deepEqual(createPrivateJournal(storage).read(),release);
first.remove(record.jobId);assert.equal(second.read(),null);
for(const invalid of [
 {...record,jobId:[record.jobId]}, {...record,createdAt:0}, {...record,createdAt:1.5}, {...record,releaseOnly:1},
 {...record,expected:{...record.expected,main:'../main.tex'}},
 {...record,expected:{...record.expected,main:['main.tex']}},
 {...record,expected:{...record.expected,engine:'other'}},
 {...record,expected:{...record.expected,projectSha256:[record.expected.projectSha256]}},
 {...record,expected:{...record.expected,projectSha256:'bad'}}
])assert.throws(()=>validatePrivateJournal(invalid),/格式无效/);
for(const raw of ['{', 'x'.repeat(2049),'null']){
 values.set(PRIVATE_JOURNAL_KEY,raw);
 assert.throws(()=>first.read());
 assert.throws(()=>first.write(record,null));
 first.removeInvalid();assert.equal(first.read(),null);
}
let removed=false;
const blocked=createPrivateJournal({getItem(){throw Error('blocked')},removeItem(){removed=true}});
assert.throws(()=>blocked.removeInvalid(),/blocked/);assert.equal(removed,false);
const quota=createPrivateJournal({...storage,setItem(){throw Error('quota')}});
assert.throws(()=>quota.write(record,null),/quota/);assert.equal(first.read(),null);
let held=false,unlock;
const locks={request:async(name,opts,callback)=>{
 assert.equal(name,PRIVATE_JOURNAL_LOCK);assert.deepEqual(opts,{mode:'exclusive',ifAvailable:true});
 if(held)return callback(null);held=true;
 try{return await callback({name})}finally{held=false}
}};
const task=withPrivateJournalLock(locks,()=>new Promise(resolve=>unlock=resolve));
assert.equal((await withPrivateJournalLock(locks,()=>{throw Error('must not run')})).acquired,false);
unlock('done');assert.deepEqual(await task,{acquired:true,persistent:true,value:'done'});
assert.equal((await withPrivateJournalLock(locks,()=>42)).value,42);
await assert.rejects(()=>withPrivateJournalLock(locks,()=>{throw Error('failed')}),/failed/);
assert.equal((await withPrivateJournalLock(locks,()=>true)).acquired,true);
assert.deepEqual(await withPrivateJournalLock(null,()=>1),{acquired:true,persistent:false,value:1});
console.log('Private task journal: validation, cross-page state, privacy, quota, corruption and exclusive lock tests passed.');

const locked={...record,expected:{...record.expected,minted:true,tlpdbSha256:'d'.repeat(64)}};
assert.deepEqual(first.write(locked,null),locked);
assert.deepEqual(createPrivateJournal(storage).read(),locked);
const lockedRelease={...locked,releaseOnly:true};
assert.deepEqual(second.write(lockedRelease,locked.jobId),lockedRelease);
assert.deepEqual(first.read(),lockedRelease);
first.remove(locked.jobId);
const disabled={...record,expected:{...record.expected,minted:false}};
assert.deepEqual(first.write(disabled,null),disabled);
assert.equal(second.read().expected.minted,false);
first.remove(disabled.jobId);
const chunked={...locked,upload:{sha256:'e'.repeat(64),size:1024}};
assert.deepEqual(first.write(chunked,null),chunked);
assert.deepEqual(second.read(),chunked);
first.remove(chunked.jobId);
for(const extra of [
 {minted:'true'},{minted:0},{minted:null},{minted:true,engine:'latex-dvips'},
 {tlpdbSha256:'bad'},{tlpdbSha256:'A'.repeat(64)},{tlpdbSha256:null},{tlpdbSha256:['d'.repeat(64)]}
])assert.throws(()=>validatePrivateJournal({...record,expected:{...record.expected,...extra}}),/格式无效/);
assert.deepEqual(validatePrivateJournal(record),record); // legacy schema 1 stays readable
console.log('Private recovery preserves explicit Minted and environment lock constraints.');

const {nativeMainPath}=await import('../cloudflare-rh/src/latex-private-journal.js');
for(const path of ['main.tex','book/main.tex','vol-1/chapter_2/main.tex','a'.repeat(240)+'/main.tex',Array(19).fill('a').join('/')+'/main.tex']){
 assert.equal(nativeMainPath(path),true,path);
 assert.equal(validatePrivateJournal({...record,expected:{...record.expected,main:path}}).expected.main,path);
}
for(const path of ['/main.tex','../main.tex','book/../main.tex','./main.tex','book//main.tex','book./main.tex','-book/main.tex','book/-main.tex','book\\main.tex','中文/main.tex','book/main.tex\n','a'.repeat(241)+'/main.tex',Array(20).fill('a').join('/')+'/main.tex',Array(3).fill('a'.repeat(200)).join('/')+'/main.tex']){
 assert.equal(nativeMainPath(path),false,path);
 assert.throws(()=>validatePrivateJournal({...record,expected:{...record.expected,main:path}}),/格式无效/);
}

const indexGlossaryRecord={...record,expected:{...record.expected,index:'xindy-german-duden',glossaries:true}};
assert.deepEqual(first.write(indexGlossaryRecord,null),indexGlossaryRecord);
assert.deepEqual(second.read(),indexGlossaryRecord);
const indexGlossaryRelease={...indexGlossaryRecord,releaseOnly:true};
assert.deepEqual(second.write(indexGlossaryRelease,record.jobId),indexGlossaryRelease);
first.remove(record.jobId);
for(const extra of [{index:'custom'},{index:null},{index:['makeindex']},{glossaries:'yes'},{glossaries:null}]){
 assert.throws(()=>validatePrivateJournal({...record,expected:{...record.expected,...extra}}),/格式无效/);
}
assert.equal(validatePrivateJournal({...record,expected:{...record.expected,index:'makeindex',glossaries:false}}).expected.glossaries,false);

const graphicRecord={...record,expected:{...record.expected,main:'book/main.tex',graphics:['curve.mp','diagram.svg','figure.asy','plot.eps']}};
assert.deepEqual(first.write(graphicRecord,null),graphicRecord);
assert.deepEqual(second.read(),graphicRecord);
first.remove(record.jobId);
for(const graphics of [null,'curve.mp',['../curve.mp'],['curve.mp\n'],['curve.mp','CURVE.svg'],['main.svg'],Array.from({length:13},(_,i)=>'f'+i+'.mp')]){
 assert.throws(()=>validatePrivateJournal({...graphicRecord,expected:{...graphicRecord.expected,graphics}}),/绘图/);
}
const maxPath='a'.repeat(240)+'/'+'b'.repeat(240)+'/main.tex';
const maxRecord={...record,expected:{...record.expected,main:maxPath,minted:true,index:'makeindex',glossaries:true,tlpdbSha256:'c'.repeat(64),graphics:Array.from({length:12},(_,i)=>String(i).padStart(2,'0')+'a'.repeat(78)+'.svg')},upload:{size:1024,sha256:'d'.repeat(64)}};
assert.deepEqual(first.write(maxRecord,null),maxRecord);
assert.deepEqual(second.read(),maxRecord);
first.remove(record.jobId);
