import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialLibrary,activeDocument,editDocument,checkpoint,restoreCheckpoint,addDocument,removeDocument,encodeLibrary,validateLibrary,persistLibrary,LIBRARY_KEY,mergeBackup,normalizeStyle,DEFAULT_STYLE,savePreset,removePreset,applyPreset,mergePresets,validatePresets,validateAssets,addAsset,renameAsset,removeAsset,assetMarkdown,mergeAssets,recoverEmergencyDraft,importMarkdownDraft} from '../cloudflare-rh/public/toolbox/mdnice-library.js';
test('multi article, folder, theme and version restore preserve current draft',()=>{
 let x=initialLibrary('a','original',1);
 x=editDocument(x,{title:'论文',folder:'数学',body:'第一版',theme:'blue'},2);
 x=checkpoint(x);
 x=editDocument(x,{title:'论文',folder:'数学',body:'第二版',theme:'rose'},3);
 x=restoreCheckpoint(x,0,4);
 assert.equal(activeDocument(x).body,'第一版');
 assert.equal(activeDocument(x).history[0].body,'第二版');
 x=addDocument(x,'b','other',5);assert.equal(activeDocument(x).body,'other');
 x=removeDocument(x,'b','unused');assert.equal(activeDocument(x).body,'第一版');
 assert.deepEqual(validateLibrary(encodeLibrary(x)),x);
});
test('reject malformed library, unknown theme, oversize, duplicate and conflict',()=>{
 const x=initialLibrary('a');
 assert.throws(()=>validateLibrary('{"version":2}'));
 assert.throws(()=>encodeLibrary({...x,active:'missing'}));
 assert.throws(()=>encodeLibrary({...x,docs:[...x.docs,...x.docs]}));
 assert.throws(()=>encodeLibrary({...x,docs:[{...x.docs[0],body:'a'.repeat(50001)}]}));
 assert.throws(()=>encodeLibrary({...x,docs:[{...x.docs[0],theme:'constructor'}]}));
 const map=new Map();const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const saved=persistLibrary(storage,null,x);assert.equal(saved.next.revision,1);
 assert.throws(()=>persistLibrary(storage,null,x),/另一窗口/);
 assert.equal(map.get(LIBRARY_KEY),saved.raw);
});

test('non-destructive backup merge, same-id conflicts, legacy style migration',()=>{
 const x=initialLibrary('a','old',1),other=initialLibrary('a','new',2);
 const result=mergeBackup(x,encodeLibrary(other),()=> 'new-id');
 assert.equal(result.added,1);assert.equal(result.next.docs[0].body,'old');assert.equal(result.next.docs[1].body,'new');
 assert.equal(mergeBackup(x,encodeLibrary(x),()=> 'unused').added,0);
 assert.throws(()=>mergeBackup(x,encodeLibrary(other),()=> 'a'));
 const legacy=JSON.parse(encodeLibrary(x));delete legacy.docs[0].style;
 assert.deepEqual(validateLibrary(JSON.stringify(legacy)).docs[0].style,DEFAULT_STYLE);
 assert.throws(()=>normalizeStyle({...DEFAULT_STYLE,accent:'red;url(https://x)'}));
 assert.throws(()=>normalizeStyle({...DEFAULT_STYLE,font:100}));
 const custom={accent:'#123456',font:20,line:2,width:750};
 const changed=editDocument(x,{...activeDocument(x),style:custom});
 assert.deepEqual(activeDocument(changed).style,custom);
 assert.deepEqual(activeDocument(restoreCheckpoint(editDocument(checkpoint(changed),{...activeDocument(changed),style:DEFAULT_STYLE}),0)).style,custom);
});

test('custom CSS is preserved in backup and history',()=>{
 let x=initialLibrary('css','正文',1);
 const style={...DEFAULT_STYLE,css:'h2 {color:#123456;}'};
 x=editDocument(x,{...activeDocument(x),style},2);
 x=checkpoint(x);x=editDocument(x,{...activeDocument(x),style:DEFAULT_STYLE},3);
 x=restoreCheckpoint(x,0,4);
 assert.equal(activeDocument(validateLibrary(encodeLibrary(x))).style.css,style.css);
});

test('named themes, backup merge and per-article publishing settings',()=>{
 let x=initialLibrary('a','正文',1);
 const theme={id:'p1',name:'学术',theme:'blue',style:{...DEFAULT_STYLE,css:'h2 {color:#123456;}'}};
 x=savePreset(x,theme);
 x=applyPreset(checkpoint(x),'p1',2);
 assert.equal(activeDocument(x).theme,'blue');
 assert.equal(activeDocument(x).style.css,theme.style.css);
 x=editDocument(x,{...activeDocument(x),publish:{profile:'wechat',toc:true}},3);
 assert.deepEqual(activeDocument(validateLibrary(encodeLibrary(x))).publish,{profile:'wechat',toc:true});
 const merged=mergePresets(x.presets,[{...theme,theme:'rose'}],()=> 'p2');
 assert.equal(merged.added,1);assert.equal(merged.presets[1].name,'学术 (2)');
 assert.equal(mergePresets(x.presets,[theme],()=> 'unused').added,0);
 assert.throws(()=>savePreset(x,{...theme,id:'p3'}));
 assert.throws(()=>validatePresets([{...theme,style:{...DEFAULT_STYLE,css:'body {color:#fff}'}}]));
 const incoming=savePreset(initialLibrary('b'),{...theme,id:'p3',name:'论文'});
 const result=mergeBackup(x,encodeLibrary(incoming),()=> 'newid');
 assert.equal(result.presetsAdded,1);
 x=removePreset(x,'p1');assert.equal(x.presets.length,0);assert.equal(activeDocument(x).theme,'blue');
});

test('local image catalog deduplication, rename, safe insertion and backup',()=>{
 const a={id:'img1',name:'图[1]',data:'data:image/png;base64,AAAA'};
 let x=addAsset(initialLibrary('a'),a);
 assert.equal(x.assets.length,1);x=addAsset(x,{...a,id:'img2'});assert.equal(x.assets.length,1);
 x=renameAsset(x,'img1','新的图片');assert.match(assetMarkdown(x.assets[0]),/!\[新的图片\]/);
 const body=assetMarkdown(a);x=editDocument(x,{...activeDocument(x),body});x=removeAsset(x,'img1');assert.equal(activeDocument(x).body,body);
 assert.equal(x.assets.length,0);assert.throws(()=>validateAssets([{...a,data:'data:image/svg+xml;base64,AAAA'}]));
 assert.throws(()=>validateAssets([{...a,data:'https://example.org/x.png'}]));
 const other=addAsset(initialLibrary('b'),a);assert.equal(mergeBackup(x,encodeLibrary(other),()=> 'unused').assetsAdded,1);
 assert.equal(mergeAssets([a],[{...a,id:'new'}],()=> 'unused').added,0);
});

test('repeated merge of same conflicting article does not create additional copies',()=>{
 const local=initialLibrary('a','本机',1),remote=initialLibrary('a','远端',2);
 const first=mergeBackup(local,encodeLibrary(remote),()=> 'clone');
 assert.equal(first.added,1);assert.equal(first.next.docs.length,2);
 const second=mergeBackup(first.next,encodeLibrary(remote),()=> 'clone2');
 assert.equal(second.added,0);assert.equal(second.next.docs.length,2);
});

test('CSDN publishing profile round trips through backup',()=>{
 const x=initialLibrary('csdn','正文',1),d=activeDocument(x);
 const edited=editDocument(x,{...d,publish:{profile:'csdn',toc:true}},2);
 assert.equal(activeDocument(validateLibrary(encodeLibrary(edited))).publish.profile,'csdn');
});

test('emergency recovery creates a new bounded article, preserving existing records',()=>{
 const current=initialLibrary('a','本机原文',1);
 const payload={format:'rhmath-mdnice-recovery-v1',reason:'storage-conflict',library:{invalid:true},draft:{id:'a',title:'论文',folder:'数学',body:'未保存正文',theme:'rose',style:DEFAULT_STYLE,publish:{profile:'csdn',toc:true}}};
 const raw=JSON.stringify(payload),next=recoverEmergencyDraft(current,raw,'b',2);
 assert.equal(next.docs.length,2);assert.deepEqual(next.docs[0],current.docs[0]);
 assert.equal(activeDocument(next).body,'未保存正文');assert.equal(activeDocument(next).title,'恢复 · 论文');
 assert.equal(activeDocument(next).publish.profile,'csdn');assert.equal(current.active,'a');
 assert.throws(()=>recoverEmergencyDraft(current,raw,'a',2));
 assert.throws(()=>recoverEmergencyDraft(current,JSON.stringify({...payload,format:'unknown'}),'b'));
 assert.throws(()=>recoverEmergencyDraft(current,JSON.stringify({...payload,draft:{...payload.draft,body:'x'.repeat(50001)}}),'b'));
 assert.throws(()=>recoverEmergencyDraft(current,JSON.stringify({...payload,draft:{...payload.draft,theme:'constructor'}}),'b'));
});
test('Markdown import checkpoints original, refuses oversize and skips unchanged content',()=>{
 const x=initialLibrary('a','旧稿',1),y=importMarkdownDraft(x,'新稿',2);
 assert.equal(activeDocument(y).body,'新稿');assert.equal(activeDocument(y).history[0].body,'旧稿');
 assert.equal(activeDocument(restoreCheckpoint(y,0,3)).body,'旧稿');
 assert.equal(importMarkdownDraft(x,'旧稿',2),x);
 assert.throws(()=>importMarkdownDraft(x,'x'.repeat(50001)));
});
