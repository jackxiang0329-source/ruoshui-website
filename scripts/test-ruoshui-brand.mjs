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
eq(routePath('home'),'/open-math.html');eq(Object.keys(pages).length,25);eq(new Set(Object.keys(pages).map(routePath)).size,25);
for(const key of Object.keys(pages))eq(routeFor(routePath(key)),key);
for(const hash of ['','#channels','#search','#about','#popular'])eq(legacyHomeTarget('',hash),null);
eq(legacyHomeTarget('?problem=Erdos5.erdos_5','#detail'),'/open-math.html?problem=Erdos5.erdos_5#detail');
eq(legacyHomeTarget('','#compression'),'/open-math/archive/#compression');eq(legacyHomeTarget('','#research'),'/open-math/archive/#research');eq(legacyHomeTarget('','#problems'),'/open-math/problems/#problems');eq(legacyHomeTarget('','#catalog'),'/open-math/problems/#catalog');eq(legacyHomeTarget('?source=Lean',''),'/open-math.html?source=Lean');eq(legacyHomeTarget('','#__proto__'),'/open-math.html#__proto__');ok(legacyHomeTarget('?x=https://example.org','').startsWith('/open-math.html?'));
const build=read('scripts/build-rh.mjs'),deploy=read('.github/workflows/deploy-rh-observatory.yml'),headers=read(root+'_headers');
ok(!build.includes("writeFile('dist-rh/index.html',template)"));ok(build.includes("homepage:'ruoshui-toolbox'"));ok(build.includes("runNode(['scripts/test-ruoshui-brand.mjs']);"));ok(deploy.includes('d.homepage!=="ruoshui-toolbox"'));ok(deploy.includes('cmp /tmp/rhmath-home.html dist-rh/index.html'));ok(deploy.includes('cmp /tmp/ruoshui-brand.json dist-rh/ruoshui-brand.json'));ok(deploy.includes('--project-name rhmath --branch main'));ok(headers.includes("/index.html\n  Cache-Control: no-cache\n  Content-Security-Policy:"));ok(headers.includes('manifest-src \'self\''));
const sha='a'.repeat(40),identity={ref:'refs/heads/main',event:'push',sha,checkout:sha,release:{revision:sha,openMathSchema:'0006',homepage:'ruoshui-toolbox',rhCollection:'retired'}};
eq(verifyProductionIdentity(identity,true),true);assert.throws(()=>verifyProductionIdentity({...identity,release:{...identity.release,homepage:'open-math'}},true));count++;
for(const p of ['README.md','docs/RHMATH-CURRENT.zh-CN.md','docs/RHMATH-REQUIREMENTS.zh-CN.md','docs/DEPLOY.zh-CN.md','docs/RHMATH-NETWORK-LAB.zh-CN.md','docs/BRAND.zh-CN.md'])ok(read(p).includes(brand.name),p);
console.log('弱水百宝箱品牌、目录、路由与发布身份：'+count+' 项检查通过');
