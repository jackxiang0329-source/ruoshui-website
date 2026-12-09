import assert from 'node:assert/strict';
import {addProfile,readProfile,validateProfile,mainProfile,quickEngine,PROFILE_PATH,PROFILE_LIMIT,handoffFromProfile,validateHandoff,portableSettings,handoffBlock,profileScope,requireRootProfile,advancedExportSettings,publicationTemplate} from './project-profile.mjs';
const enc=new TextEncoder();
const files=[['main.tex',enc.encode('中文正文')],['sections/proof.tex',enc.encode('证明')],['image.png',Uint8Array.of(0,255,2)]];
const cfg={main:'main.tex',mode:'tex',engine:'xelatex',template:'book',advanced:{collection:'extra',biber:true,bibtex:false,index:true}};
const exported=addProfile(files,cfg);
assert.equal(exported.length,4);
const read=readProfile(exported);
assert.deepEqual(read.entries,files);
assert.deepEqual(read.profile.advanced,cfg.advanced);
assert.equal(read.profile.engine,'xelatex');
assert.equal(readProfile(files).profile,null);
assert.equal(mainProfile(read.profile,'sections/proof.tex'),null);
assert.equal(mainProfile(read.profile,'main.tex').engine,'xelatex');
assert.match(mainProfile({...read.profile,engine:'lualatex'},'main.tex').warning,/LuaLaTeX/);
assert.equal(quickEngine('lualatex'),'lua');
assert.equal(quickEngine('auto'),null);
assert.throws(()=>addProfile(files,{...cfg,main:'missing.tex'}));
assert.throws(()=>addProfile(files,{...cfg,advanced:{...cfg.advanced,bibtex:true}}));
assert.throws(()=>addProfile(files,{...cfg,shellEscape:true}));
assert.throws(()=>addProfile([...files,['RHMATH-PROJECT.JSON',enc.encode('x')]],cfg));
assert.throws(()=>readProfile([...files,[PROFILE_PATH,enc.encode('{')]]));
assert.throws(()=>readProfile([...files,[PROFILE_PATH,Uint8Array.of(255)]]));
assert.throws(()=>readProfile([...files,[PROFILE_PATH,new Uint8Array(PROFILE_LIMIT+1)]]));
assert.throws(()=>validateProfile({...read.profile,version:2},files.map(x=>x[0])));
assert.throws(()=>addProfile(files,{...cfg,mode:'markdown'}));
console.log('Portable RHMath profile validation and byte-preserving migration passed.');

const luaProfile={...read.profile,engine:'lualatex'};
const handoff=handoffFromProfile(luaProfile);
assert.equal(handoff.lua,true);
assert.deepEqual(handoff.advanced,cfg.advanced);
assert.equal(portableSettings({...cfg,engine:'auto'},handoff).engine,'lualatex');
assert.deepEqual(portableSettings({...cfg,engine:'auto'},handoff).advanced,cfg.advanced);
assert.match(handoffBlock(handoff),/LuaLaTeX/);
assert.match(handoffBlock({...handoff,lua:false}),/文献或索引/);
assert.equal(handoffBlock({lua:false,advanced:{collection:'extra',biber:false,bibtex:false,index:false}}),'');
assert.equal(handoffFromProfile({...read.profile,advanced:undefined,engine:'auto'}),null);
assert.equal(validateHandoff(null),null);
assert.throws(()=>validateHandoff({lua:'true'}));
assert.throws(()=>validateHandoff({lua:true,shellEscape:true}));
assert.throws(()=>validateHandoff({lua:false,advanced:{...cfg.advanced,bibtex:true}}));
assert.equal(quickEngine('constructor'),null);
const renamed=addProfile([['renamed.tex',files[0][1]],...files.slice(1)],portableSettings({main:'renamed.tex',mode:'tex',engine:'auto',template:'book'},handoff));
assert.equal(readProfile(renamed).profile.main,'renamed.tex');
assert.equal(readProfile(renamed).profile.engine,'lualatex');
assert.deepEqual(readProfile(renamed).profile.advanced,cfg.advanced);
console.log('Advanced handoff preserves LuaLaTeX and bibliography/index settings across main-site round trips.');

const nested=[['book/main.tex',enc.encode('中文书稿')],['book/sections/proof.tex',enc.encode('证明')],['README.txt',Uint8Array.of(0,255)]];
const nestedConfig={...cfg,main:'book/main.tex',advanced:{...cfg.advanced,scope:'main'}};
const nestedArchive=addProfile(nested,nestedConfig);
const nestedRead=readProfile(nestedArchive);
assert.deepEqual(nestedRead.entries,nested);
assert.equal(profileScope(nestedRead.profile),'main');
assert.equal(profileScope(read.profile),'project');
assert.equal(profileScope(null),'project');
assert.throws(()=>requireRootProfile(nestedRead.profile),/嵌套主文件/);
assert.doesNotThrow(()=>requireRootProfile(read.profile));
assert.doesNotThrow(()=>requireRootProfile(null));
assert.throws(()=>addProfile(nested,{...nestedConfig,advanced:{...nestedConfig.advanced,scope:'../outside'}}));
assert.throws(()=>addProfile(nested,{...nestedConfig,advanced:{...nestedConfig.advanced,scope:null}}));
assert.equal(handoffFromProfile(nestedRead.profile).advanced.scope,'main');
assert.equal(validateHandoff(handoffFromProfile(nestedRead.profile)).advanced.scope,'main');
assert.equal(portableSettings(cfg,handoffFromProfile(nestedRead.profile)).advanced.scope,'main');
const rootCompatible=addProfile(files,{...cfg,advanced:{...cfg.advanced,scope:'main'}});
assert.equal(profileScope(readProfile(rootCompatible).profile),'main');
assert.equal(profileScope(readProfile(addProfile(files,portableSettings(cfg,handoffFromProfile(readProfile(rootCompatible).profile)))).profile),'main');
console.log('Portable compilation root, legacy defaults and nested main protection passed.');

const traditional={...cfg,advanced:{collection:'extra',biber:false,bibtex:true,index:false}};
const traditionalProfile=readProfile(addProfile(files,traditional)).profile;
const traditionalHandoff=handoffFromProfile(traditionalProfile);
assert.equal(handoffBlock(traditionalHandoff),'');
assert.match(mainProfile(traditionalProfile,'main.tex').warning,/自动检测/);
assert.equal(portableSettings(cfg,traditionalHandoff).advanced.bibtex,true);
assert.match(handoffBlock({...traditionalHandoff,lua:true}),/LuaLaTeX/);
assert.match(handoffBlock({lua:false,advanced:{...traditional.advanced,index:true}}),/索引/);
assert.match(mainProfile(read.profile,'main.tex').warning,/Biber/);

import {suggestProjectProfile,importedSettings} from './policy.mjs';
const advancedBase={main:'main.tex',mode:'tex',engine:'lualatex',template:'book'};
const inferred=advancedExportSettings(advancedBase,null,suggestProjectProfile('\\documentclass{book}\\usepackage{biblatex}',['\\directlua{print(1)}','\\makeindex']));
assert.equal(inferred.settings.engine,'lualatex');
assert.deepEqual(inferred.settings.advanced,{collection:'extra',biber:true,bibtex:false,index:true});
assert.equal(inferred.preserved,false);
const restoredAdvanced=readProfile(addProfile(files,inferred.settings)).profile;
assert.deepEqual(importedSettings('sample',restoredAdvanced),{scope:'project',engine:'lua',collection:'extra',biber:true,bibtex:false,index:true});
const explicit=advancedExportSettings({...advancedBase,engine:'pdflatex'},traditionalHandoff,suggestProjectProfile('\\usepackage{biblatex}\\makeindex'));
assert.equal(explicit.settings.engine,'pdflatex');
assert.deepEqual(explicit.settings.advanced,traditional.advanced);
assert.equal(explicit.preserved,true);
const conflict=advancedExportSettings(advancedBase,null,suggestProjectProfile('\\usepackage[backend=biber]{biblatex}',['\\usepackage[backend=bibtex]{biblatex}','\\makeindex']));
assert.equal(conflict.conflict,true);
assert.equal(conflict.settings.advanced.biber,false);
assert.equal(conflict.settings.advanced.bibtex,false);
assert.equal(conflict.settings.advanced.index,true);
const luaRestored=advancedExportSettings({...advancedBase,engine:'auto'},handoff,suggestProjectProfile('English'));
assert.equal(luaRestored.settings.engine,'lualatex');
assert.deepEqual(luaRestored.settings.advanced,cfg.advanced);
assert.throws(()=>advancedExportSettings(advancedBase,null,{collection:'unknown',biber:false,bibtex:false,index:false}));
console.log('Advanced compile ZIP suggestions, explicit overrides and profile round-trip passed.');

assert.equal(publicationTemplate(undefined),'paper');
for(const template of ['paper','book','notes','exercises','minimal']){
 assert.equal(publicationTemplate(template),template);
 const profile=readProfile(addProfile(files,{...cfg,template,advanced:{...cfg.advanced,scope:'project'}})).profile;
 assert.equal(publicationTemplate(profile.template),template);
 assert.equal(profileScope(profile),'project');
}
for(const invalid of [null,'','constructor','__proto__','unknown',{},42])assert.throws(()=>publicationTemplate(invalid),/模板标记/);
console.log('Inert publication template metadata and legacy default validated.');

// Unified BusyTeX may represent Lua explicitly; old Siglum and advanced workflows remain guarded.
{
 const lua={format:'rhmath-latex-project',version:1,main:'main.tex',mode:'tex',engine:'lualatex',template:'book'};
 const saved=handoffFromProfile(lua);
 assert.equal(mainProfile(lua,'main.tex').engine,'auto');
 assert.equal(mainProfile(lua,'main.tex',{allowLua:true}).engine,'lualatex');
 assert.match(handoffBlock(saved),/LuaLaTeX/);
 assert.equal(handoffBlock(saved,{allowLua:true}),'');
 for(const extra of [{biber:true,index:false},{biber:false,index:true}]){
  const advanced={collection:'extra',bibtex:false,...extra};
  assert.match(handoffBlock(handoffFromProfile({...lua,advanced}),{allowLua:true}),/文献或索引/);
 }
 assert.equal(portableSettings({engine:'auto'},saved).engine,'lualatex');
}
