import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {pages,routeFor,routePath} from '../cloudflare-rh/public/open-math-pages.js';
import {legacyHomeTarget} from '../cloudflare-rh/public/ruoshui-home.js';
import {verifyProductionIdentity} from './rh-deploy-identity.mjs';
let count=0;const eq=(a,b,msg)=>{assert.deepEqual(a,b,msg);count++};const ok=(x,msg)=>{assert.ok(x,msg);count++};const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const root='cloudflare-rh/public/';
const brand=JSON.parse(read(root+'ruoshui-brand.json')),home=read(root+'index.html'),manifest=JSON.parse(read(root+'site.webmanifest'));
eq(brand.name,'弱水百宝箱');eq(brand.englishName,'RUOSHUI TOOLBOX');eq(brand.tagline,'万千工具，一站即达。');eq(brand.mathBrand,'RHMath');eq(brand.home,'/');eq(brand.mathHome,'/open-math.html');eq(brand.domain,'rhmath.pages.dev');eq(brand.deploymentProject,'rhmath');eq(brand.domainMigration,{target:'rsbox.pages.dev',projectCandidate:'rsbox',status:'pending-availability-and-deployment',preserveLegacyOrigin:true});eq(brand.sourceDirectory,'cloudflare-rh');eq(brand.outputDirectory,'dist-rh');
eq(brand.channels.length,9);eq(new Set(brand.channels.map(x=>x.brand)).size,9);eq(new Set(brand.channels.map(x=>x.name)).size,9);
for(const x of brand.channels){ok(home.includes('>'+x.brand+'</small>'),x.brand);ok(home.includes('href="'+x.href+'">'+x.name+'</a>'),x.name);ok(home.includes(x.description));}
for(const href of [...home.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map(m=>m[1])){const p=href.split(/[?#]/)[0];ok(existsSync(new URL('../'+root+p.slice(1)+(p.endsWith('/')?'index.html':''),import.meta.url)),href);}
eq(manifest.start_url,'/');eq(manifest.scope,'/');eq(manifest.short_name,brand.name);eq(manifest.icons[0].src,'/ruoshui-logo.svg');ok(manifest.name.includes(brand.englishName));ok(home.includes(brand.tagline));ok(home.includes('id="rhUnifiedQuery"'));ok(!home.includes('http-equiv="refresh"'));
for(const p of ['open-math.html','research-hub.html','research-projects.html','research-compute.html','research-review.html','research-measurement.html','latex.html','toolbox/index.html','toolbox/media-local.html','toolbox/media-subtitles.html','network-lab.html','pdf-collector/index.html','exam/index.html','exam-ai/index.html','exam-live/index.html','open-math-admin.html'])ok(read(root+p).match(/<title>[^<]*弱水百宝箱[^<]*<\/title>/),p);
eq(routePath('home'),'/open-math.html');eq(Object.keys(pages).length,26);eq(new Set(Object.keys(pages).map(routePath)).size,26);eq(routePath('discovery'),'/open-math/discovery/');
for(const key of Object.keys(pages))eq(routeFor(routePath(key)),key);
for(const hash of ['','#channels','#search','#about','#popular'])eq(legacyHomeTarget('',hash),null);
eq(legacyHomeTarget('?problem=Erdos5.erdos_5','#detail'),'/open-math.html?problem=Erdos5.erdos_5#detail');
eq(legacyHomeTarget('','#compression'),'/open-math/archive/#compression');eq(legacyHomeTarget('','#research'),'/open-math/archive/#research');eq(legacyHomeTarget('','#problems'),'/open-math/problems/#problems');eq(legacyHomeTarget('','#catalog'),'/open-math/problems/#catalog');eq(legacyHomeTarget('?source=Lean',''),'/open-math.html?source=Lean');eq(legacyHomeTarget('','#__proto__'),'/open-math.html#__proto__');ok(legacyHomeTarget('?x=https://example.org','').startsWith('/open-math.html?'));
const build=read('scripts/build-rh.mjs'),deploy=read('.github/workflows/deploy-rh-observatory.yml'),headers=read(root+'_headers');
ok(!build.includes("writeFile('dist-rh/index.html',template)"));ok(build.includes("homepage:'ruoshui-toolbox'"));ok(build.includes("runNode(['scripts/test-ruoshui-brand.mjs']);"));ok(deploy.includes('d.homepage!=="ruoshui-toolbox"'));ok(deploy.includes('cmp /tmp/rhmath-home.html dist-rh/index.html'));ok(deploy.includes('cmp /tmp/ruoshui-brand.json dist-rh/ruoshui-brand.json'));ok(deploy.includes('--project-name rhmath --branch main'));ok(headers.includes("/index.html\n  Cache-Control: no-cache\n  Content-Security-Policy:"));ok(headers.includes('manifest-src \'self\''));
const sha='a'.repeat(40),identity={ref:'refs/heads/main',event:'push',sha,checkout:sha,release:{revision:sha,openMathSchema:'0009',homepage:'ruoshui-toolbox',rhCollection:'retired'}};
eq(verifyProductionIdentity(identity,true),true);assert.throws(()=>verifyProductionIdentity({...identity,release:{...identity.release,homepage:'open-math'}},true));count++;
for(const p of ['README.md','docs/RHMATH-CURRENT.zh-CN.md','docs/RHMATH-REQUIREMENTS.zh-CN.md','docs/DEPLOY.zh-CN.md','docs/RHMATH-NETWORK-LAB.zh-CN.md','docs/BRAND.zh-CN.md'])ok(read(p).includes(brand.name),p);
console.log('弱水百宝箱品牌、目录、路由与发布身份：'+count+' 项检查通过');


// The shared registry reuses actual toolbox IDs; it must never include input defaults.
const {registryEntries,registrySearchEntries,validRegistryHref}=await import('../cloudflare-rh/public/ruoshui-tool-registry.mjs');
const {ALL_TOOLS}=await import('../cloudflare-rh/public/toolbox/toolbox-catalog.js');
const {resolveToolDirectoryEntry}=await import('../cloudflare-rh/public/toolbox/toolbox-navigation.js');
const {searchEntries}=await import('../cloudflare-rh/public/rh-unified-search.js');
const {STORAGE_KEY,normalizePersonal,loadPersonal,savePersonal,toggleFavorite,recordLaunch,setRemember,searchRegistry}=await import('../cloudflare-rh/public/ruoshui-personal-core.mjs');
const rows=registryEntries(),byId=new Map(rows.map(r=>[r.id,r]));
assert.equal(rows.length,ALL_TOOLS.length+25);
assert.equal(byId.get('mdnice')?.href,'/toolbox/mdnice.html');
assert.equal(byId.get('mdnice')?.mode,'mixed');
assert.equal(byId.get('media-download')?.href,'/toolbox/media.html');
assert.equal(byId.get('media-download')?.mode,'service');
assert.ok(searchRegistry(rows,'Markdown 排版').some(r=>r.id==='mdnice'));
assert.ok(searchRegistry(rows,'授权 视频').some(r=>r.id==='media-download'));
for(const [name,path] of [['mdnice','toolbox/mdnice.html'],['media-download','toolbox/media.html']])assert.ok(read(root+'toolbox/index.html').includes('href="/'+path+'"'),name);
assert.equal(byId.size,rows.length);
assert.equal(byId.get('short-links')?.href,'/toolbox/short-links.html');
assert.equal(byId.get('short-links-review')?.href,'/toolbox/short-links-review.html');
assert.ok(searchRegistry(rows,'短链 二维码').some(r=>r.id==='short-links'));
for(const [id,href] of [['gameanything','/gameanything.html'],['disk-time-machine','/disk-time-machine/'],['public-catalog','/public-catalog.html']])assert.equal(byId.get(id)?.href,href);
assert.equal(new Set(rows.map(r=>r.href)).size,rows.length);
for(const row of rows){
 assert.ok(validRegistryHref(row.href));
 const u=new URL(row.href,'https://rhmath.pages.dev');
 assert.ok(existsSync(new URL('../'+root+u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''),import.meta.url)),row.href);
 assert.deepEqual(Object.keys(row).sort(),['availability','category','description','href','id','keywords','mode','name']);
 if(row.id.startsWith('tool-')){
  const t=resolveToolDirectoryEntry(ALL_TOOLS,u.search);assert.equal(t?.id,row.id.slice(5));assert.equal(row.name,t.title);assert.equal(row.mode,t.private?'service':'browser');
 }
}
for(const href of ['//evil.example/','/\\evil.example/','javascript:alert(1)','https://evil.example/','/a\nb','/a b'])assert.equal(validRegistryHref(href),false);
const match=searchRegistry(rows,'ＰＤＦ 合并');
assert.ok(match.some(r=>r.id==='tool-pdf-merge'));
assert.ok(searchEntries(registrySearchEntries(rows),'PDF 合并').rows.some(r=>r.href==='/toolbox/?tool=pdf-merge'));
assert.ok(searchRegistry(rows,'图片 压缩').some(r=>r.id==='tool-image-compress'));
assert.ok(searchRegistry(rows,'','科研').every(r=>r.category==='科研'));
assert.equal(searchRegistry(rows,'___no_match___').length,0);
let state=normalizePersonal({schema:999,favorites:['math','math','unknown','tool-pdf-merge'],remember:false,recent:['math'],token:'secret',query:'private'},rows);
assert.deepEqual(state,{schema:1,favorites:['math','tool-pdf-merge'],remember:false,recent:[]});
state=recordLaunch(state,'math',rows);assert.deepEqual(state.recent,[]);
state=setRemember(state,true,rows);state=recordLaunch(state,'math',rows);state=recordLaunch(state,'tool-pdf-merge',rows);state=recordLaunch(state,'math',rows);
assert.deepEqual(state.recent,['math','tool-pdf-merge']);
state=toggleFavorite(state,'math',rows);assert.deepEqual(state.favorites,['tool-pdf-merge']);
assert.deepEqual(toggleFavorite(state,'https://evil.example/',rows),state);
assert.deepEqual(setRemember(state,false,rows).recent,[]);
let saved;
const storage={getItem:key=>{assert.equal(key,STORAGE_KEY);return saved},setItem:(key,value)=>{assert.equal(key,STORAGE_KEY);saved=value}};
assert.equal(savePersonal(storage,{...state,secret:'never-save',file:'never-save'},rows),true);
assert.deepEqual(loadPersonal(storage,rows),state);assert.ok(!saved.includes('never-save'));
saved='{bad';assert.deepEqual(loadPersonal(storage,rows),normalizePersonal(null,rows));
saved='x'.repeat(32769);assert.deepEqual(loadPersonal(storage,rows),normalizePersonal(null,rows));
assert.equal(savePersonal(null,state,rows),false);
assert.deepEqual(loadPersonal(null,rows),normalizePersonal(null,rows));
assert.ok(home.includes('href="/personal-workspace.html"'));
assert.ok(read(root+'account-center.html').includes('href="/personal-workspace.html"'));
assert.match(headers,/\/personal-workspace\.html\n[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*connect-src 'none'/);
console.log('弱水统一注册中心：'+rows.length+' 项真实目录入口、深链接、检索、本机收藏及可选历史回归通过');
