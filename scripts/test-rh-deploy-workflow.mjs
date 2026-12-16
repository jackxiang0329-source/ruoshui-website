import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { RELEASE_ASSETS, ORIGIN, verifyAsset, verifyAssetWithRetry } from './ruoshui-release-readback.mjs';

export function verifyDeploymentWorkflow(source) {
  assert.equal(typeof source, 'string');
  assert.match(source, /^permissions:\s*\n\s+contents:\s*read\s*$/m,
    '部署工作流必须遵循最小 contents:read 权限');
  assert.match(source, /concurrency:\s*\n\s+group:\s*rhmath-pages-production\s*\n\s+cancel-in-progress:\s*false/,
    '生产部署必须串行，不能取消正在执行的部署');
  assert.match(source, /'scripts\/test-rh-deploy-workflow\.mjs'/,
    '部署工作流必须在该测试文件变化时重新运行');

  const testStep = source.indexOf('- name: Verify production deployment safety contract');
  const authStart = source.indexOf('- name: Verify account authorization and production project');
  const migrationStart = source.indexOf('- name: Verify and migrate explicitly bound production database');
  const publishStart = source.indexOf('- name: Publish production');
  assert.ok(testStep >= 0 && authStart > testStep && migrationStart > authStart && publishStart > migrationStart,
    '部署安全测试、生产项目授权、数据库核验、部署必须按顺序执行');
  assert.match(source.slice(testStep, authStart), /run: node scripts\/test-rh-deploy-workflow\.mjs/,
    '部署前必须执行生产部署安全契约测试');
  const gateContract = "  acceptance:\n    if: ${{ github.ref == 'refs/heads/main' }}\n    uses: ./.github/workflows/rhmath-main-latex-acceptance.yml\n  publication:\n    if: ${{ github.ref == 'refs/heads/main' }}\n    uses: ./.github/workflows/rhmath-latex-staged-acceptance.yml\n    with:\n      release_gate: true\n  research:\n    if: ${{ github.ref == 'refs/heads/main' }}\n    uses: ./.github/workflows/rhmath-restored-research-compatibility.yml\n  deploy:\n    if: ${{ github.ref == 'refs/heads/main' && needs.acceptance.result == 'success' && needs.publication.result == 'success' && needs.research.result == 'success' }}\n    needs: [acceptance, publication, research]";
  assert.ok(source.includes(gateContract+'\n'), '必须在同提交完整验收成功后才允许 main 部署，禁止继承生产密钥');
  assert.doesNotMatch(source.slice(source.indexOf('jobs:'),testStep), /continue-on-error:\s*true|secrets:\s*inherit/);
  assert.match(source.slice(0,testStep), /node scripts\/rh-deploy-identity\.mjs --checkout/,
    '生产任务必须验证实际检出提交');
  assert.match(source.slice(testStep,authStart), /node scripts\/rh-deploy-identity\.mjs --fresh-release/,
    '生产授权前必须核对最新 main');
  const schemaGate=source.indexOf('- name: Verify live research schema cannot regress before production authorization');
  assert.ok(schemaGate>testStep&&schemaGate<authStart,'公网研究 schema 防降级检查必须先于授权及所有生产写入');
  const schemaStep=source.slice(schemaGate,authStart);
  assert.match(schemaStep,/run: node scripts\/preflight-rh-public-schema\.mjs --verify-production\s*$/);
  assert.doesNotMatch(schemaStep,/continue-on-error:|if:|secrets\./);
  const auth = source.slice(authStart, migrationStart);
  assert.match(auth, /test -n "\$CLOUDFLARE_API_TOKEN"/,
    '部署前必须检查 Cloudflare API Token');
  assert.match(auth, /test -n "\$CLOUDFLARE_ACCOUNT_ID"/,
    '部署前必须检查 Cloudflare Account ID');
  assert.match(auth, /pages\/projects\/rhmath/,
    '必须查询既有 rhmath Pages 项目');
  assert.match(auth, /200\)\s*;;/,
    '只有已存在的项目才允许继续部署');
  assert.match(auth, /404\)[^\n]*::error::[^\n]*exit 1[^\n]*;;/,
    '项目不存在时必须明确失败并停止');
  assert.doesNotMatch(auth, /pages project create/i,
    '不得自动创建或替换用户的生产 Pages 项目');
  assert.match(auth, /d\.result\?\.name!=="rhmath"/,
    '必须核对精确项目名');
  assert.match(auth, /d\.result\?\.production_branch!=="main"/,
    '必须核对生产分支');
  assert.match(auth, /d\.result\?\.subdomain!=="rhmath\.pages\.dev"/,
    '必须核对正式站点域名');

  const capacityGate=source.indexOf('- name: Verify capacity preview isolation before production writes');
  const shortGate=source.indexOf('- name: Verify short link activation and isolated bindings before production writes');
  assert.ok(capacityGate>authStart&&capacityGate<shortGate&&shortGate<migrationStart,'预览隔离门禁必须在所有生产写入之前');
  const capacityStep=source.slice(capacityGate,shortGate);
  assert.match(capacityStep,/run: node scripts\/preflight-rh-capacity-preview-deploy\.mjs\s*$/);
  assert.doesNotMatch(capacityStep,/continue-on-error:|if:|secrets\.|CLOUDFLARE_API_TOKEN/);
  assert.ok(shortGate>authStart&&shortGate<migrationStart,'短链只读检查必须在生产写入之前');
  assert.match(source.slice(shortGate,migrationStart),/run: node scripts\/preflight-ruoshui-short-links-deploy\.mjs/);
  const dbGate=source.indexOf('- name: Verify complete production research database before publication');
  assert.ok(dbGate>migrationStart&&dbGate<publishStart,'必须在迁移后、发布前验证完整D1结构');
  const dbStep=source.slice(dbGate,publishStart);
  assert.match(dbStep,/run: node scripts\/preflight-rh-research-d1\.mjs\s*$/);
  assert.doesNotMatch(dbStep,/continue-on-error:|\bif:/);
  const migration = source.slice(migrationStart, dbGate);
  assert.match(migration, /ENABLE_OPEN_MATH_D1_MIGRATIONS/,
    'D1 迁移必须显式启用');
  assert.match(migration,/node scripts\/preflight-rh-research-d1\.mjs --binding-only\s*\n\s+if \[ "\$ENABLE_OPEN_MATH_D1_MIGRATIONS"/,'任何迁移模式先检查生产绑定');
  const migrations = [
    '0002_open_math.sql',
    '0003_open_math_verification.sql',
    '0004_open_math_collaboration.sql',
    '0005_open_math_credits.sql',
    '0006_open_math_targets.sql',
    '0007_open_math_discussion.sql',
    '0008_open_math_follows.sql',
    '0009_open_math_sources.sql',
  ];
  const loop = migration.match(/^\s*for file in ([^\n]+); do\s*\n\s+node scripts\/rh-deploy-identity\.mjs --fresh-release\s*\n\s+npx --yes wrangler@4 d1 execute "\$RHMATH_D1_DATABASE_ID" --remote --file "\$file"\s*\n\s+done\s*$/m);
  assert.ok(loop, '每个 D1 迁移前必须重新核验远端 main，且迁移命令不可跳过');
  assert.deepEqual(loop[1].split(/\s+/), migrations.map(name=>'cloudflare-rh/migrations/'+name),
    '迁移必须严格按照固定顺序且无重复执行');

  const publish = source.slice(publishStart);
  assert.match(publish, /node scripts\/rh-deploy-identity\.mjs --fresh-release\s*\n\s+npx --yes wrangler@4 pages deploy/,
    '发布前必须再次核对最新 main');
  assert.match(publish, /wrangler@4 pages deploy dist-rh --project-name rhmath --branch main --commit-hash "\$GITHUB_SHA"/,
    '只能向 rhmath/main 部署当前提交产物');
  assert.match(publish, /https:\/\/rhmath\.pages\.dev/,
    '部署后必须核验正式域名');
  const health=source.slice(source.indexOf('- name: Verify open math release and independent service'));
  assert.match(health,/https:\/\/rhmath\.pages\.dev\/api\/open-math\/local\/health/);
  assert.match(health,/d\.ok!==true\|\|d\.schema!=="0009"\|\|d\.storage!==true/);
  assert.doesNotMatch(health,/ENABLE_OPEN_MATH_D1_MIGRATIONS|continue-on-error:|\bif:/);
  return { result: 'passed' };
}

function deploymentMutations(source){
 const change=(name,old,replacement)=>{
  assert.ok(source.includes(old), '缺少反例替换点：'+name);
  return [name,source.replace(old,replacement)];
 };
 return [
  change('非 main 部署',"github.ref == 'refs/heads/main'","github.ref == 'refs/heads/preview'"),
  change('省略完整验收依赖','needs: [acceptance, publication, research]','needs: []'),
  change('错误验收状态',"needs.acceptance.result == 'success'","needs.acceptance.result != 'success'"),
  change('省略中文出版依赖','needs: [acceptance, publication, research]','needs: [acceptance]'),
  change('省略研究验收依赖','needs: [acceptance, publication, research]','needs: [acceptance, publication]'),
  change('错误研究验收状态',"needs.research.result == 'success'","needs.research.result != 'success'"),
  change('错误中文出版状态',"needs.publication.result == 'success'","needs.publication.result != 'success'"),
  change('关闭中文出版完整矩阵','release_gate: true','release_gate: false'),
  change('替换中文出版验收','uses: ./.github/workflows/rhmath-latex-staged-acceptance.yml','uses: ./.github/workflows/untrusted.yml'),
  change('替换验收工作流','uses: ./.github/workflows/rhmath-main-latex-acceptance.yml','uses: ./.github/workflows/untrusted.yml'),
  change('继承生产密钥','uses: ./.github/workflows/rhmath-main-latex-acceptance.yml','uses: ./.github/workflows/rhmath-main-latex-acceptance.yml\n    secrets: inherit'),
  change('缺少检出检查','node scripts/rh-deploy-identity.mjs --checkout','echo checkout'),
  change('授权前无版本核验','run: node scripts/rh-deploy-identity.mjs --fresh-release','run: echo stale'),
  change('单次迁移前无版本核验','node scripts/rh-deploy-identity.mjs --fresh-release\n            npx --yes wrangler@4 d1 execute','echo stale\n            npx --yes wrangler@4 d1 execute'),
  change('迁移顺序或重复项错误','cloudflare-rh/migrations/0003_open_math_verification.sql','cloudflare-rh/migrations/0002_open_math.sql'),
  change('省略来源迁移',' cloudflare-rh/migrations/0009_open_math_sources.sql',''),
  change('删除公网schema门禁','run: node scripts/preflight-rh-public-schema.mjs --verify-production','run: echo skipped'),
  change('跳过公网schema门禁','- name: Verify live research schema cannot regress before production authorization','- name: Verify live research schema cannot regress before production authorization\n        if: false'),
  change('删除预览隔离预检','run: node scripts/preflight-rh-capacity-preview-deploy.mjs','run: echo skipped'),
  change('跳过预览隔离预检','- name: Verify capacity preview isolation before production writes','- name: Verify capacity preview isolation before production writes\n        if: false'),
  change('忽略预览隔离预检失败','- name: Verify capacity preview isolation before production writes','- name: Verify capacity preview isolation before production writes\n        continue-on-error: true'),
  change('删除短链预检','run: node scripts/preflight-ruoshui-short-links-deploy.mjs','run: echo skipped'),
  change('跳过数据库结构门禁','- name: Verify complete production research database before publication','- name: Verify complete production research database before publication\n        if: false'),
  change('删除数据库结构门禁','run: node scripts/preflight-rh-research-d1.mjs','run: echo skipped'),
  change('删除独立服务健康检查','https://rhmath.pages.dev/api/open-math/local/health','https://rhmath.pages.dev/api/health'),
  change('跳过独立服务健康检查','- name: Verify open math release and independent service','- name: Verify open math release and independent service\n        if: false'),
  change('发布前无版本核验','node scripts/rh-deploy-identity.mjs --fresh-release\n          npx --yes wrangler@4 pages deploy','echo stale\n          npx --yes wrangler@4 pages deploy')
 ];
}

async function testReleaseReadback(){
 const file='personal-workspace.html',expected=Buffer.from('fixed fixture'),calls=[];
 const response=(body=expected,init={})=>new Response(body,{...init,headers:{'content-type':'text/html; charset=utf-8','x-content-type-options':'nosniff',...init.headers}});
 const redirect=location=>new Response(null,{status:308,headers:{location}});
 const run=(...responses)=>async(url,opts)=>{calls.push(url);assert.equal(opts.redirect,'manual');assert.equal(opts.method,'GET');assert.ok(!opts.headers.Authorization);return responses.shift()};
 assert.deepEqual(await verifyAsset(file,expected,run(response())),{file,bytes:expected.length});
 calls.length=0;await verifyAsset(file,expected,run(redirect('/personal-workspace'),response()));
 assert.deepEqual(calls,[ORIGIN+'/'+file,ORIGIN+'/personal-workspace']);
 for(const target of ['https://other.example/personal-workspace','http://rhmath.pages.dev/personal-workspace','/personal-workspace?x=1','/personal-workspace#x','/other','/personal-workspace.html']){
  calls.length=0;await assert.rejects(()=>verifyAsset(file,expected,run(redirect(target))),/redirect/);
  assert.equal(calls.length,1,'must not follow rejected redirect');
 }
 await assert.rejects(()=>verifyAsset(file,expected,run(redirect('/personal-workspace'),redirect('/personal-workspace'))),/response/);
 await assert.rejects(()=>verifyAsset('personal-workspace.mjs',expected,run(redirect('/personal-workspace'))),/redirect/);
 await assert.rejects(()=>verifyAsset(file,expected,run(response(expected,{status:206}))),/response/);
 await assert.rejects(()=>verifyAsset(file,expected,run(response(expected,{headers:{'content-range':'bytes 0-1/2'}}))),/response/);
 await assert.rejects(()=>verifyAsset(file,expected,run(response(expected,{headers:{'content-encoding':'gzip'}}))),/encoding/);
 await assert.rejects(()=>verifyAsset(file,expected,run(response(expected,{headers:{'content-length':'2'}}))),/length/);
 await assert.rejects(()=>verifyAsset(file,expected,run(response(Buffer.from('old fixture')))),/bytes|length/);
 await assert.rejects(()=>verifyAsset(file,expected,run(response(Buffer.concat([expected,expected])))),/bytes/);
 await assert.rejects(()=>verifyAsset(file,expected,run(response(expected.subarray(0,2)))),/length/);
 calls.length=0;await verifyAssetWithRetry(file,expected,run(response(Buffer.from('old')),response()),async()=>{});
 assert.equal(calls.length,2);
 calls.length=0;await assert.rejects(()=>verifyAssetWithRetry(file,expected,run(response(Buffer.from('old')),response(Buffer.from('old')),response(Buffer.from('old'))),async()=>{}),/readback failed/);
 assert.equal(calls.length,3);
 // Exact bytes alone cannot guarantee that a browser can load the asset.
 const mime=(type,policy='nosniff')=>new Response(expected,{headers:{...(type===null?{}:{'content-type':type}),...(policy===null?{}:{'x-content-type-options':policy})}});
 for(const [asset,type] of [[file,'text/html; charset=utf-8'],['personal-workspace.css','text/css'],['personal-workspace.mjs','application/javascript'],['toolbox/short-links.js','text/javascript'],['static/latex/math-worker.js','Text/JavaScript; charset=UTF-8']]){
  assert.deepEqual(await verifyAsset(asset,expected,run(mime(type))),{file:asset,bytes:expected.length});
 }
 for(const [asset,type] of [[file,'application/octet-stream'],[file,null],['personal-workspace.css','text/plain'],['personal-workspace.mjs','text/html'],['toolbox/short-links.js','application/json'],['static/latex/math-worker.js','text/javascript, text/html']]){
  await assert.rejects(()=>verifyAsset(asset,expected,run(mime(type))),/content type/);
 }
 for(const policy of [null,'invalid','nosniff, other'])await assert.rejects(()=>verifyAsset(file,expected,run(mime('text/html',policy))),/nosniff/);
 const wrongRedirect=redirect('/personal-workspace');
 Object.defineProperty(wrongRedirect,'url',{value:'https://other.example/personal-workspace.html'});
 calls.length=0;await assert.rejects(()=>verifyAsset(file,expected,run(wrongRedirect)),/identity/);assert.equal(calls.length,1);
 const followed=response();Object.defineProperty(followed,'redirected',{value:true});
 await assert.rejects(()=>verifyAsset(file,expected,run(followed)),/identity/);
 const followedCanonical=response();Object.defineProperty(followedCanonical,'redirected',{value:true});
 await assert.rejects(()=>verifyAsset(file,expected,run(redirect('/personal-workspace'),followedCanonical)),/response/);
 const flagship=['research-projects.html','research-project-ui.mjs','research-compute.html','research-hub.html','static/latex/math-console.js','static/latex/research-console.js','static/latex/ai-exam.js','static/latex/project-office.js','exam-ai/index.html','exam-ai/style.css'];
 for(const asset of flagship){
  assert.ok(RELEASE_ASSETS.includes(asset),asset);
  const type=asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript';
  assert.deepEqual(await verifyAsset(asset,expected,run(mime(type))),{file:asset,bytes:expected.length});
  await assert.rejects(()=>verifyAsset(asset,expected,run(mime('application/octet-stream'))),/content type/);
  await assert.rejects(()=>verifyAsset(asset,expected,run(response(Buffer.from('stale'),{headers:{'content-type':type}}))),/bytes|length/);
 }
 // Check the actual navigation target, not the underlying index.html filename.
 const exam='exam-ai/index.html';
 calls.length=0;
 assert.deepEqual(await verifyAsset(exam,expected,run(response())),{file:exam,bytes:expected.length});
 assert.deepEqual(calls,[ORIGIN+'/exam-ai/']);
 for(const target of ['/exam-ai/index','/exam-ai/index.html','/exam-ai','/exam-ai/?x=1','https://other.example/exam-ai/']){
  calls.length=0;
  await assert.rejects(()=>verifyAsset(exam,expected,run(redirect(target))),/redirect/);
  assert.deepEqual(calls,[ORIGIN+'/exam-ai/']);
 }
 assert.equal(RELEASE_ASSETS.length,34);assert.equal(new Set(RELEASE_ASSETS).size,34);
 console.log('正式资源读回契约：34 项固定资源、同域规范化、越域拒绝、字节错误、截断、MIME、nosniff、响应身份及重试模拟通过');
}
await testReleaseReadback();

if (process.argv.includes('--self-test')) {
  const fixture = `on:
  push:
    paths:
      - 'scripts/test-rh-deploy-workflow.mjs'
permissions:
  contents: read
concurrency:
  group: rhmath-pages-production
  cancel-in-progress: false
jobs:
  acceptance:
    if: \${{ github.ref == 'refs/heads/main' }}
    uses: ./.github/workflows/rhmath-main-latex-acceptance.yml
  publication:
    if: \${{ github.ref == 'refs/heads/main' }}
    uses: ./.github/workflows/rhmath-latex-staged-acceptance.yml
    with:
      release_gate: true
  research:
    if: \${{ github.ref == 'refs/heads/main' }}
    uses: ./.github/workflows/rhmath-restored-research-compatibility.yml
  deploy:
    if: \${{ github.ref == 'refs/heads/main' && needs.acceptance.result == 'success' && needs.publication.result == 'success' && needs.research.result == 'success' }}
    needs: [acceptance, publication, research]
    steps:
      - name: Verify production checkout identity
        run: node scripts/rh-deploy-identity.mjs --checkout
      - name: Verify production deployment safety contract
        run: node scripts/test-rh-deploy-workflow.mjs
      - name: Verify build revision before production authorization
        run: node scripts/rh-deploy-identity.mjs --fresh-release
      - name: Verify live research schema cannot regress before production authorization
        run: node scripts/preflight-rh-public-schema.mjs --verify-production
      - name: Verify account authorization and production project
        run: |
          test -n "$CLOUDFLARE_API_TOKEN" || exit 1
          test -n "$CLOUDFLARE_ACCOUNT_ID" || exit 1
          endpoint="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/rhmath"
          case "$code" in
            200) ;;
            404) echo "::error::Existing rhmath Pages project not found; refusing to create or replace it"; exit 1 ;;
            *) exit 1 ;;
          esac
          node -e 'const d=require("/tmp/rhmath.json");if(!d.success||d.result?.name!=="rhmath"||d.result?.production_branch!=="main"){process.exit(1)};if(d.result?.subdomain!=="rhmath.pages.dev")process.exit(1}'
      - name: Verify capacity preview isolation before production writes
        run: node scripts/preflight-rh-capacity-preview-deploy.mjs
      - name: Verify short link activation and isolated bindings before production writes
        run: node scripts/preflight-ruoshui-short-links-deploy.mjs
      - name: Verify and migrate explicitly bound production database
        run: |
          node scripts/preflight-rh-research-d1.mjs --binding-only
          if [ "$ENABLE_OPEN_MATH_D1_MIGRATIONS" != "true" ]; then exit 0; fi
          for file in cloudflare-rh/migrations/0002_open_math.sql cloudflare-rh/migrations/0003_open_math_verification.sql cloudflare-rh/migrations/0004_open_math_collaboration.sql cloudflare-rh/migrations/0005_open_math_credits.sql cloudflare-rh/migrations/0006_open_math_targets.sql cloudflare-rh/migrations/0007_open_math_discussion.sql cloudflare-rh/migrations/0008_open_math_follows.sql cloudflare-rh/migrations/0009_open_math_sources.sql; do
            node scripts/rh-deploy-identity.mjs --fresh-release
            npx --yes wrangler@4 d1 execute "$RHMATH_D1_DATABASE_ID" --remote --file "$file"
          done
      - name: Verify complete production research database before publication
        run: node scripts/preflight-rh-research-d1.mjs
      - name: Publish production
        run: |
          node scripts/rh-deploy-identity.mjs --fresh-release
          npx --yes wrangler@4 pages deploy dist-rh --project-name rhmath --branch main --commit-hash "$GITHUB_SHA"
      - name: Verify exact production hostname
        run: curl https://rhmath.pages.dev/
      - name: Verify open math release and independent service
        run: |
          curl --fail --silent --show-error --retry 5 --retry-all-errors --retry-delay 5 https://rhmath.pages.dev/api/open-math/local/health -o /tmp/om-health.json
          node -e 'const d=require("/tmp/om-health.json");if(d.ok!==true||d.schema!=="0009"||d.storage!==true)process.exit(1)'
`;
  const result = verifyDeploymentWorkflow(fixture);
  assert.equal(result.result, 'passed');
  const unsafeCreate = fixture.replace('404) echo', '404) npx --yes wrangler@4 pages project create rhmath; echo');
  assert.throws(() => verifyDeploymentWorkflow(unsafeCreate));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('--branch main --commit-hash', '--branch preview --commit-hash')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('cancel-in-progress: false', 'cancel-in-progress: true')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('node scripts/preflight-rh-research-d1.mjs --binding-only', 'echo skipped')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('d.result?.name!=="rhmath"', 'd.result?.name!=="other"')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('d.result?.production_branch!=="main"', 'd.result?.production_branch!=="preview"')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('d.result?.subdomain!=="rhmath.pages.dev"', 'd.result?.subdomain!=="other.pages.dev"')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('test -n "$CLOUDFLARE_API_TOKEN" || exit 1', 'echo token-check-removed')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('404) echo "::error::Existing rhmath Pages project not found; refusing to create or replace it"; exit 1 ;;', '404) echo "::error::Missing project" ;;')));
  for(const [name,changed] of deploymentMutations(fixture))assert.throws(()=>verifyDeploymentWorkflow(changed),name);
  console.log('RHMath deployment workflow contract self-test passed: 9 existing + '+deploymentMutations(fixture).length+' identity/order/gate negative cases');
} else {
  const path = resolve(process.argv[2] || '.github/workflows/deploy-rh-observatory.yml');
  const source = await readFile(path, 'utf8');
  const result = verifyDeploymentWorkflow(source);
  for(const [name,changed] of deploymentMutations(source))assert.throws(()=>verifyDeploymentWorkflow(changed),name);
  assert.match(source,/Verify deployed workspace and short link assets/);
  assert.match(source,/run: node scripts\/ruoshui-release-readback\.mjs/);
  for(const file of ['personal-workspace.html','ruoshui-tool-registry.mjs','toolbox/short-links.html','toolbox/short-links-review.html','short-link-challenge.html','static/latex/math-worker.js','static/latex/research-worker.js'])assert.ok(RELEASE_ASSETS.includes(file),file);
  // Check actual production workflow, separately from the minimal self-test fixture.
  const productionTriggerPaths=["scripts/test-rhmath-ai-exam*","scripts/test-rhmath-exam-service.mjs","scripts/rhmath-xetex-primitive-fixtures.mjs","scripts/rhmath_browser_wasm_identity.py","scripts/test-rh-wasm-controlled-browser.py","scripts/rhmath-research-*.mjs","scripts/test-rhmath-research-*.mjs","scripts/test-rh-unified-asset-route.mjs","scripts/test-rh-unified-readback.mjs","scripts/verify-rh-unified-readback.mjs","scripts/verify-rh-unified-remote.mjs","scripts/test-rhmath-shared-model.mjs","src/services/deviceApiPresets.json","scripts/test-rhmath-platform-project*","scripts/test-rhmath-project-*-native.py","scripts/test-rhmath-publication-fixture-transfer.py","scripts/test-rh-native-contract-gate.py","scripts/browser-ruoshui-personal-workspace.mjs","scripts/rhmath-web-ui-audit.py","scripts/browser-ruoshui-short-links.mjs",".github/workflows/ruoshui-personal-workspace-browser.yml",".github/workflows/ruoshui-short-links-browser.yml","scripts/prepare-rhmath-ubuntu-apt.py","scripts/test-rhmath-ubuntu-apt.py"];
  function verifyProductionTriggerCoverage(source,paths) {
    const push=source.slice(source.indexOf('  push:\n'),source.indexOf('\npermissions:'));
    for(const path of paths)
      assert.ok(push.split('\n').includes("      - '"+path+"'"),'missing production delivery trigger: '+path);
  }
  function verifyProductionDelivery(source){
   verifyProductionTriggerCoverage(source,productionTriggerPaths);
   const start=source.indexOf('- name: Check production credential availability before build');
   const end=source.indexOf('- uses: pnpm/action-setup@v4',start);
   assert.ok(start>source.indexOf('- name: Verify production checkout identity')&&end>start&&end<source.indexOf('- name: Build and validate website'));
   const step=source.slice(start,end);
   assert.doesNotMatch(step,/continue-on-error:|\bif:|curl|wrangler/);
   assert.ok(step.includes('CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}'));
   assert.ok(step.includes('CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID || vars.CLOUDFLARE_ACCOUNT_ID }}'));
   const code=step.match(/node -e '([^'\n]+)'/)?.[1];
   assert.ok(code,'credential check missing');
   assert.match(source,/curl --proto '=https' --connect-timeout 10 --max-time 30 -sS -o \/tmp\/rhmath\.json/);
   return code;
  }
  const credentialCode=verifyProductionDelivery(source);
  for(const path of productionTriggerPaths)
   assert.throws(()=>verifyProductionDelivery(source.replace("      - '"+path+"'\n",'')));
  assert.throws(()=>verifyProductionDelivery(source.replace('--max-time 30','--max-time 0')));
  assert.throws(()=>verifyProductionDelivery(source.replace('- name: Check production credential availability before build','- name: Check production credential availability before build\n        if: false')));
  const account='a'.repeat(32),token='synthetic-test-token-not-a-secret';
  for(const [a,t,ok] of [[account,token,true],['',token,false],['a'.repeat(31),token,false],['g'.repeat(32),token,false],[account,'',false],[account,'  ',false],[account,token+'\n',false],[account,token+'\r',false]]){
   const run=spawnSync(process.execPath,['-e',credentialCode],{env:{CLOUDFLARE_ACCOUNT_ID:a,CLOUDFLARE_API_TOKEN:t},encoding:'utf8',timeout:3000});
   assert.equal(run.status,ok?0:1);
   assert.ok(!run.stdout.includes(token)&&!run.stderr.includes(token),'credential output leak');
  }
  console.log('Production delivery triggers, bounded authorization lookup and 8 isolated synthetic credential cases passed.');
  const acceptance=await readFile(resolve('.github/workflows/rhmath-main-latex-acceptance.yml'),'utf8');
  assert.ok(acceptance.includes("  group: ${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || (github.workflow == 'RHMath main-site LaTeX browser acceptance' && github.event_name == 'push' && github.ref == 'refs/heads/main') && 'latest-main-push' || format('run-{0}', github.run_id) }}"), 'Standalone acceptance main-push coalescing and caller isolation');
  function verifyAcceptanceCancellation(workflow){
   const block=workflow.match(/^concurrency:\n([\s\S]*?)(?=^\S)/m)?.[1]||'';
   assert.equal(block.split('\n').filter(line=>line.trimStart().startsWith('cancel-in-progress:')).join('\n'),"  cancel-in-progress: ${{ github.event_name == 'pull_request' }}",'Preserve running main and production diagnostics; only supersede PRs');
  }
  verifyAcceptanceCancellation(acceptance);
  assert.throws(()=>verifyAcceptanceCancellation(acceptance.replace("  cancel-in-progress: ${{ github.event_name == 'pull_request' }}","  cancel-in-progress: ${{ github.event_name == 'pull_request' || (github.workflow == 'RHMath main-site LaTeX browser acceptance' && github.event_name == 'push' && github.ref == 'refs/heads/main') }}")));
  assert.throws(()=>verifyAcceptanceCancellation(acceptance.replace("  cancel-in-progress: ${{ github.event_name == 'pull_request' }}","  cancel-in-progress: true")));
  const patrol=await readFile(resolve('.github/workflows/ruoshui-full-checks.yml'),'utf8');
  assert.ok(patrol.includes("  group: ${{ github.workflow }}-${{ github.event_name == 'push' && github.ref == 'refs/heads/main' && 'latest-main-push' || format('run-{0}', github.run_id) }}"), 'Patrol main-push coalescing');
  assert.ok(patrol.includes("  cancel-in-progress: ${{ github.event_name == 'push' && github.ref == 'refs/heads/main' }}"), 'Manual and PR patrols stay isolated');
  for(const path of ['scripts/ruoshui-release-readback.mjs','scripts/ruoshui-cloud-preflight.mjs','scripts/preflight-ruoshui-short-links-deploy.mjs','scripts/preflight-rh-capacity-preview-deploy.mjs']){
   assert.equal(acceptance.split("'"+path+"'").length-1,2,'push and PR trigger '+path);
   assert.ok(source.includes("'"+path+"'"),'production push trigger '+path);
  }
  assert.ok(acceptance.includes("'ruoshui/integration-sdk-font-differential-20261211'"));
  assert.ok(acceptance.includes("'ruoshui/integration-cloud-release-gates-20261212'"));
  // A new stacked integration PR must not silently lose browser acceptance.
  function verifyIntegrationTrigger(workflow){
   const pr=workflow.match(/^  pull_request:\s*\n([\s\S]*?)(?=^\S)/m)?.[1]||'';
   const branches=pr.match(/^    branches:\s*\n([\s\S]*?)(?=^    \w|(?![\s\S]))/m)?.[1]||'';
   assert.match(branches,/^      - 'ruoshui\/integration-\*'\s*$/m,'integration target wildcard missing');
   assert.doesNotMatch(branches,/^\s*- ['"]?!/m,'integration target exclusion');
   const paths=pr.slice(pr.indexOf('    paths:'));
   for(const file of ['.github/workflows/rhmath-main-latex-acceptance.yml','scripts/test-rh-deploy-workflow.mjs','scripts/ruoshui-release-readback.mjs','scripts/ruoshui-cloud-preflight.mjs']){
    assert.ok(paths.includes("'"+file+"'"),'missing PR acceptance path: '+file);
   }
  }
  // Both direct main pushes and stacked PRs must rerun the main-site acceptance
  // when fixed delivery contracts change; the quick checks must precede browser builds.
  const deliveryPaths=['cloudflare-rh/src/unified-asset-route.mjs','scripts/test-rh-unified-asset-route.mjs','scripts/test-rh-unified-readback.mjs','scripts/verify-rh-unified-readback.mjs','scripts/verify-rh-unified-remote.mjs'];
  function verifyDeliveryAcceptance(workflow){
   const push=workflow.slice(workflow.indexOf('  push:\n'),workflow.indexOf('  pull_request:\n'));
   const pr=workflow.slice(workflow.indexOf('  pull_request:\n'),workflow.indexOf('\nconcurrency:'));
   for(const file of deliveryPaths){
    for(const section of [push,pr])assert.ok(section.split('\n').includes("      - '"+file+"'"),'missing delivery trigger: '+file);
   }
   const preflight=workflow.slice(workflow.indexOf('  preflight:\n'),workflow.indexOf('  browser:\n'));
   for(const [check,script] of [['unified-asset-route','scripts/test-rh-unified-asset-route.mjs'],['unified-http-readback','scripts/test-rh-unified-readback.mjs']]){
    assert.ok(preflight.includes("          - check: "+check+"\n            script: "+script+"\n            argument: ''"),'missing delivery preflight: '+check);
   }
   for(const job of ['browser','sdk-font-differential','full-site']){
    const section=workflow.split('\n  '+job+':\n')[1]?.split(/\n  [a-z][a-z-]*:\n/)[0]||'';
    assert.match(section,/^    needs: preflight$/m,'missing preflight dependency: '+job);
   }
  }
  verifyDeliveryAcceptance(acceptance);
  for(const file of deliveryPaths){
   const line="      - '"+file+"'\n";
   assert.throws(()=>verifyDeliveryAcceptance(acceptance.replace(line,'')));
   const last=acceptance.lastIndexOf(line);
   assert.throws(()=>verifyDeliveryAcceptance(acceptance.slice(0,last)+acceptance.slice(last+line.length)));
  }
  assert.throws(()=>verifyDeliveryAcceptance(acceptance.replace('script: scripts/test-rh-unified-readback.mjs','script: scripts/test-rh-unified-asset-route.mjs')));
  assert.throws(()=>verifyDeliveryAcceptance(acceptance.replace('  browser:\n    needs: preflight','  browser:\n    needs: []')));
  verifyIntegrationTrigger(acceptance);
  assert.throws(()=>verifyIntegrationTrigger(acceptance.replace("      - 'ruoshui/integration-*'","      - 'ruoshui/integration-obsolete'")));
  assert.throws(()=>verifyIntegrationTrigger(acceptance.replace("      - 'ruoshui/integration-*'","      - 'ruoshui/integration-*'\n      - '!ruoshui/integration-release-*'")));
  assert.throws(()=>verifyIntegrationTrigger(acceptance.replaceAll("      - 'scripts/ruoshui-release-readback.mjs'\n","")));
  assert.match(acceptance,/^on:\s*\n\s+workflow_call:\s*\n\s+workflow_dispatch:/m);
  assert.match(acceptance,/^  short-link-browser:\s*\n\s+uses: \.\/\.github\/workflows\/ruoshui-short-links-browser\.yml$/m);
  const shortBrowser=await readFile(resolve('.github/workflows/ruoshui-short-links-browser.yml'),'utf8');
  function verifyShortBrowserApt(workflow){
    const prep=workflow.indexOf('- name: Isolate unused Microsoft APT feed on the CI runner');
    const install=workflow.indexOf('- name: Install isolated pinned browser tooling');
    assert.ok(prep>=0&&install>prep,'APT preparation must precede Chromium dependency installation');
    const step=workflow.slice(prep,install);
    assert.match(step,/python3 -B scripts\/test-rhmath-ubuntu-apt\.py/);
    assert.ok(step.includes('sudo env GITHUB_ACTIONS="$GITHUB_ACTIONS" RUNNER_OS="$RUNNER_OS" python3 -B scripts/prepare-rhmath-ubuntu-apt.py'));
    assert.doesNotMatch(step,/\bif:|continue-on-error:|allow-unauthenticated|AllowInsecureRepositories/);
    for(const path of ['scripts/prepare-rhmath-ubuntu-apt.py','scripts/test-rhmath-ubuntu-apt.py'])assert.ok(workflow.includes("      - '"+path+"'"));
  }
  verifyShortBrowserApt(shortBrowser);
  assert.throws(()=>verifyShortBrowserApt(shortBrowser.replace('python3 -B scripts/test-rhmath-ubuntu-apt.py','echo skipped')));
  assert.throws(()=>verifyShortBrowserApt(shortBrowser.replace('python3 -B scripts/prepare-rhmath-ubuntu-apt.py','echo skipped')));
  assert.throws(()=>verifyShortBrowserApt(shortBrowser.replace('- name: Install isolated pinned browser tooling','- name: unrelated')));
  assert.throws(()=>verifyShortBrowserApt(shortBrowser.replace("      - 'scripts/prepare-rhmath-ubuntu-apt.py'\n",'')));
  assert.match(shortBrowser,/^on:\s*\n\s+workflow_call:/m);
  assert.match(shortBrowser,/run: node --experimental-sqlite scripts\/browser-ruoshui-short-links\.mjs/);
  assert.doesNotMatch(shortBrowser,/continue-on-error:\s*true|secrets\s*:\s*inherit|CLOUDFLARE_API_TOKEN/);
  assert.match(acceptance,/^  browser:\s*\n\s+needs: preflight/m);
  assert.match(acceptance,/^  full-site:\s*\n(?:\s*#[^\n]*\n)*\s+needs: preflight/m);
  for(const name of ['Independent engine and lifecycle probes','Independent direct SDK font and engine differential','Real browser PDF and project acceptance','Build and validate website'])assert.ok(acceptance.includes('- name: '+name),name);
  assert.doesNotMatch(acceptance,/continue-on-error:\s*true|secrets\s*:\s*inherit|CLOUDFLARE_API_TOKEN/);
  // Native client jobs are isolated from browser engine errors and use the exact browser fixture.
  const native=acceptance.slice(acceptance.indexOf('  native-publication:\n'),acceptance.indexOf('  full-site:\n'));
  const browser=acceptance.slice(acceptance.indexOf('  browser:\n'),acceptance.indexOf('  sdk-font-differential:\n'));
  assert.match(browser,/id: shared_project/);
  assert.match(browser,/steps\.shared_project\.outcome == 'success'/);
  assert.match(browser,/uses: actions\/upload-artifact@v4[\s\S]*?name: rhmath-project-publication-fixture[\s\S]*?if-no-files-found: error/);
  assert.doesNotMatch(browser,/scripts\/test-rhmath-project-(office|tex)-native\.py/);
  assert.match(native,/needs: browser/);
  assert.match(native,/if: \$\{\{ !cancelled\(\) \}\}/);
  assert.match(native,/target: \[office, xelatex\]/);
  assert.match(native,/fail-fast: false/);
  assert.match(native,/uses: actions\/download-artifact@v4[\s\S]*?name: rhmath-project-publication-fixture/);
  assert.doesNotMatch(native,/run-id:|github-token:|continue-on-error:|secrets:/);
  assert.match(native,/run: python3 -B scripts\/test-rhmath-publication-fixture-transfer\.py/);
  assert.match(native,/DPkg::Lock::Timeout=180/);
  assert.match(native,/if: matrix\.target == 'office'[\s\S]*?run: python3 -u scripts\/test-rhmath-project-office-native\.py/);
  assert.match(native,/if: matrix\.target == 'xelatex'[\s\S]*?run: python3 -u scripts\/test-rhmath-project-tex-native\.py/);
  const sdk=acceptance.slice(acceptance.indexOf('  sdk-font-differential:\n'),acceptance.indexOf('  native-publication:\n'));
  assert.match(sdk,/needs: preflight/);
  assert.match(sdk,/id: sdk_dependencies/);
  assert.match(sdk,/texlive-xetex/);
  assert.match(sdk,/kpsewhich lmroman10-regular\.otf/);
  assert.match(sdk,/test-rh-latex-sdk-probe\.py/);
  assert.match(sdk,/if-no-files-found: error/);
  assert.doesNotMatch(browser,/test-rh-latex-sdk-probe\.py/);
  assert.doesNotMatch(sdk,/continue-on-error:|secrets:|CLOUDFLARE_API_TOKEN/);
  const staged=await readFile(resolve('.github/workflows/rhmath-latex-staged-acceptance.yml'),'utf8');
  assert.ok(staged.includes('workflow_call:\n    inputs:\n      release_gate:\n        type: boolean\n        required: true'));
  assert.ok(staged.includes(`fromJSON((inputs.release_gate == true || github.event_name == 'pull_request') && '["smoke","remote-book"]'`));
  for(const name of ['Prepare isolated real TeX Live 2026 resource tree','Run requested acceptance stage','Restore actual independent publication ZIPs in main site','Verify original Elegant publication fixtures in browser'])assert.ok(staged.includes('- name: '+name),name);
  function verifyStagedBrowserReadiness(workflow){
   const install=workflow.slice(workflow.indexOf('- name: Install browser test dependencies'),workflow.indexOf('- uses: actions/setup-node@v4',workflow.indexOf('- name: Install browser test dependencies')));
   assert.match(install,/id: browser_dependencies/);
   assert.match(install,/for attempt in 1 2 3/);
   assert.match(install,/if \[ "\$attempt" = 3 \]; then exit 1; fi/);
   assert.match(install,/p\.chromium\.launch\(\)/);
   assert.doesNotMatch(install,/--allow-unauthenticated|AllowInsecureRepositories|continue-on-error:|trusted=yes/);
   for(const name of ['Prepare pinned original Elegant fixtures before local startup','Prepare isolated real TeX Live 2026 resource tree','Run requested acceptance stage','Independently diagnose Chinese book when main-site export failed','Verify original Elegant publication fixtures in browser']){
    const pos=workflow.indexOf('- name: '+name);
    assert.ok(pos>=0,name);
    const step=workflow.slice(pos,workflow.indexOf('\n      - ',pos+1));
    assert.match(step,/steps\.browser_dependencies\.outcome == 'success'/,name);
   }
  }
  verifyStagedBrowserReadiness(staged);
  assert.throws(()=>verifyStagedBrowserReadiness(staged.replace("id: browser_dependencies","id: other")));
  assert.throws(()=>verifyStagedBrowserReadiness(staged.replace("if [ \"$attempt\" = 3 ]; then exit 1; fi","echo ignored")));
  assert.throws(()=>verifyStagedBrowserReadiness(staged.replace("p.chromium.launch()","p.chromium")));
  assert.throws(()=>verifyStagedBrowserReadiness(staged.replace("steps.browser_dependencies.outcome == 'success' && ","")));
  assert.doesNotMatch(staged,/continue-on-error:\s*true|secrets\s*:\s*inherit|CLOUDFLARE_API_TOKEN/);
  console.log('RHMath deployment workflow contract passed on actual file; identity/order/gate mutations rejected.');
}
