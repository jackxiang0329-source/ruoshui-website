import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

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
  const gateContract = "  acceptance:\n    if: ${{ github.ref == 'refs/heads/main' }}\n    uses: ./.github/workflows/rhmath-main-latex-acceptance.yml\n  publication:\n    if: ${{ github.ref == 'refs/heads/main' }}\n    uses: ./.github/workflows/rhmath-latex-staged-acceptance.yml\n    with:\n      release_gate: true\n  deploy:\n    if: ${{ github.ref == 'refs/heads/main' && needs.acceptance.result == 'success' && needs.publication.result == 'success' }}\n    needs: [acceptance, publication]";
  assert.ok(source.includes(gateContract+'\n'), '必须在同提交完整验收成功后才允许 main 部署，禁止继承生产密钥');
  assert.doesNotMatch(source.slice(source.indexOf('jobs:'),testStep), /continue-on-error:\s*true|secrets:\s*inherit/);
  assert.match(source.slice(0,testStep), /node scripts\/rh-deploy-identity\.mjs --checkout/,
    '生产任务必须验证实际检出提交');
  assert.match(source.slice(testStep,authStart), /node scripts\/rh-deploy-identity\.mjs --fresh-release/,
    '生产授权前必须核对最新 main');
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

  const migration = source.slice(migrationStart, publishStart);
  assert.match(migration, /ENABLE_OPEN_MATH_D1_MIGRATIONS/,
    'D1 迁移必须显式启用');
  assert.match(migration, /b\.id!==id/,
    'D1 迁移必须核对既有生产数据库绑定');
  const migrations = [
    '0002_open_math.sql',
    '0003_open_math_verification.sql',
    '0004_open_math_collaboration.sql',
    '0005_open_math_credits.sql',
    '0006_open_math_targets.sql',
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
  return { result: 'passed' };
}

function deploymentMutations(source){
 const change=(name,old,replacement)=>{
  assert.ok(source.includes(old), '缺少反例替换点：'+name);
  return [name,source.replace(old,replacement)];
 };
 return [
  change('非 main 部署',"github.ref == 'refs/heads/main'","github.ref == 'refs/heads/preview'"),
  change('省略完整验收依赖','needs: [acceptance, publication]','needs: []'),
  change('错误验收状态',"needs.acceptance.result == 'success'","needs.acceptance.result != 'success'"),
  change('省略中文出版依赖','needs: [acceptance, publication]','needs: [acceptance]'),
  change('错误中文出版状态',"needs.publication.result == 'success'","needs.publication.result != 'success'"),
  change('关闭中文出版完整矩阵','release_gate: true','release_gate: false'),
  change('替换中文出版验收','uses: ./.github/workflows/rhmath-latex-staged-acceptance.yml','uses: ./.github/workflows/untrusted.yml'),
  change('替换验收工作流','uses: ./.github/workflows/rhmath-main-latex-acceptance.yml','uses: ./.github/workflows/untrusted.yml'),
  change('继承生产密钥','uses: ./.github/workflows/rhmath-main-latex-acceptance.yml','uses: ./.github/workflows/rhmath-main-latex-acceptance.yml\n    secrets: inherit'),
  change('缺少检出检查','node scripts/rh-deploy-identity.mjs --checkout','echo checkout'),
  change('授权前无版本核验','run: node scripts/rh-deploy-identity.mjs --fresh-release','run: echo stale'),
  change('单次迁移前无版本核验','node scripts/rh-deploy-identity.mjs --fresh-release\n            npx --yes wrangler@4 d1 execute','echo stale\n            npx --yes wrangler@4 d1 execute'),
  change('迁移顺序或重复项错误','cloudflare-rh/migrations/0003_open_math_verification.sql','cloudflare-rh/migrations/0002_open_math.sql'),
  change('发布前无版本核验','node scripts/rh-deploy-identity.mjs --fresh-release\n          npx --yes wrangler@4 pages deploy','echo stale\n          npx --yes wrangler@4 pages deploy')
 ];
}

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
  deploy:
    if: \${{ github.ref == 'refs/heads/main' && needs.acceptance.result == 'success' && needs.publication.result == 'success' }}
    needs: [acceptance, publication]
    steps:
      - name: Verify production checkout identity
        run: node scripts/rh-deploy-identity.mjs --checkout
      - name: Verify production deployment safety contract
        run: node scripts/test-rh-deploy-workflow.mjs
      - name: Verify build revision before production authorization
        run: node scripts/rh-deploy-identity.mjs --fresh-release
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
      - name: Verify and migrate explicitly bound production database
        run: |
          if [ "$ENABLE_OPEN_MATH_D1_MIGRATIONS" != "true" ]; then exit 0; fi
          node -e 'const b={id:process.env.RHMATH_D1_DATABASE_ID};const id=process.env.RHMATH_D1_DATABASE_ID;if(b.id!==id)process.exit(1)'
          for file in cloudflare-rh/migrations/0002_open_math.sql cloudflare-rh/migrations/0003_open_math_verification.sql cloudflare-rh/migrations/0004_open_math_collaboration.sql cloudflare-rh/migrations/0005_open_math_credits.sql cloudflare-rh/migrations/0006_open_math_targets.sql; do
            node scripts/rh-deploy-identity.mjs --fresh-release
            npx --yes wrangler@4 d1 execute "$RHMATH_D1_DATABASE_ID" --remote --file "$file"
          done
      - name: Publish production
        run: |
          node scripts/rh-deploy-identity.mjs --fresh-release
          npx --yes wrangler@4 pages deploy dist-rh --project-name rhmath --branch main --commit-hash "$GITHUB_SHA"
      - name: Verify exact production hostname
        run: curl https://rhmath.pages.dev/
`;
  const result = verifyDeploymentWorkflow(fixture);
  assert.equal(result.result, 'passed');
  const unsafeCreate = fixture.replace('404) echo', '404) npx --yes wrangler@4 pages project create rhmath; echo');
  assert.throws(() => verifyDeploymentWorkflow(unsafeCreate));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('--branch main --commit-hash', '--branch preview --commit-hash')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('cancel-in-progress: false', 'cancel-in-progress: true')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('b.id!==id', 'b.id===id')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('d.result?.name!=="rhmath"', 'd.result?.name!=="other"')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('d.result?.production_branch!=="main"', 'd.result?.production_branch!=="preview"')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('d.result?.subdomain!=="rhmath.pages.dev"', 'd.result?.subdomain!=="other.pages.dev"')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('test -n "$CLOUDFLARE_API_TOKEN" || exit 1', 'echo token-check-removed')));
  assert.throws(() => verifyDeploymentWorkflow(fixture.replace('404) echo "::error::Existing rhmath Pages project not found; refusing to create or replace it"; exit 1 ;;', '404) echo "::error::Missing project" ;;')));
  for(const [name,changed] of deploymentMutations(fixture))assert.throws(()=>verifyDeploymentWorkflow(changed),name);
  console.log('RHMath deployment workflow contract self-test passed: 9 existing + 14 identity/order/gate negative cases');
} else {
  const path = resolve(process.argv[2] || '.github/workflows/deploy-rh-observatory.yml');
  const source = await readFile(path, 'utf8');
  const result = verifyDeploymentWorkflow(source);
  for(const [name,changed] of deploymentMutations(source))assert.throws(()=>verifyDeploymentWorkflow(changed),name);
  const acceptance=await readFile(resolve('.github/workflows/rhmath-main-latex-acceptance.yml'),'utf8');
  assert.match(acceptance,/^on:\s*\n\s+workflow_call:\s*\n\s+workflow_dispatch:/m);
  assert.match(acceptance,/^  browser:\s*\n\s+needs: preflight/m);
  assert.match(acceptance,/^  full-site:\s*\n(?:\s*#[^\n]*\n)*\s+needs: preflight/m);
  const browser=acceptance.split('\n  browser:\n')[1]?.split('\n  native-office:\n')[0];
  assert.ok(browser,'主站真实浏览器必需验收缺失');
  assert.match(browser,/id: install_browser\s+timeout-minutes: 25/);
  assert.match(browser,/bash scripts\/install-rhmath-browser-ci\.sh engine/);
  assert.doesNotMatch(browser,/^\s{4}if:|continue-on-error:\s*true/m);
  const projectBrowser=acceptance.split('\n  project-browser:\n')[1]?.split('\n  project-native:\n')[0];
  const projectNative=acceptance.split('\n  project-native:\n')[1]?.split('\n  browser:\n')[0];
  assert.ok(projectBrowser&&projectNative,'项目浏览器与原生交付必需验收缺失');
  assert.match(projectBrowser,/^\s+needs: preflight\s*$/m);
  assert.match(projectBrowser,/bash scripts\/install-rhmath-browser-ci\.sh project/);
  assert.match(projectBrowser,/test-rhmath-platform-project-browser\.py/);
  assert.match(projectBrowser,/test-rhmath-ai-exam-browser\.py/);
  assert.match(projectBrowser,/rhmath-publication-ci-evidence\.py seal/);
  assert.match(projectBrowser,/actions\/upload-artifact@v4/);
  assert.match(projectBrowser,/if-no-files-found: error/);
  assert.match(projectNative,/^\s+needs: project-browser\s*$/m);
  assert.match(projectNative,/kind: \[office, tex\]/);
  assert.match(projectNative,/fail-fast: false/);
  assert.match(projectNative,/actions\/download-artifact@v4/);
  assert.match(projectNative,/rhmath-publication-ci-evidence\.py verify/);
  assert.match(projectNative,/test-rhmath-project-office-native\.py/);
  assert.match(projectNative,/test-rhmath-project-tex-native\.py/);
  const artifactName='rhmath-project-publication-${{ github.run_id }}-${{ github.run_attempt }}-${{ github.sha }}';
  assert.ok(projectBrowser.includes(artifactName)&&projectNative.includes(artifactName));
  for(const block of [projectBrowser,projectNative])assert.doesNotMatch(block,/^\s{4}if:|continue-on-error:|--skip-native/m);
  const installer=await readFile(resolve('scripts/install-rhmath-browser-ci.sh'),'utf8');
  assert.match(installer,/Acquire::Retries=2/);
  assert.match(installer,/playwright==1\.56\.0/);
  assert.match(installer,/playwright install chromium/);
  assert.match(installer,/playwright install-deps chromium/);
  assert.match(installer,/p\.chromium\.launch\(headless=True\)/);
  assert.match(installer,/test "\$ID" = ubuntu && test "\$VERSION_ID" = 24\.04/);
  assert.match(installer,/playwright==1\.57\.0/);
  const labUi=await readFile(resolve('.github/workflows/rhmath-real-browser-ui.yml'),'utf8');
  assert.match(labUi,/^    runs-on: ubuntu-24\.04$/m);
  assert.match(labUi,/bash scripts\/install-rhmath-browser-ci\.sh lab/);
  assert.match(labUi,/numpy==2\.3\.5 scipy==1\.17\.0 sympy==1\.14\.0/);
  for(const script of ['test-rhmath-ui-audit.py','rhmath-ui-audit.py'])assert.ok(labUi.includes('/tmp/rhmath-latex-e2e/bin/python scripts/'+script));
  assert.doesNotMatch(labUi,/continue-on-error:\s*true|ubuntu-latest/);
  const office=acceptance.split('\n  native-office:\n')[1]?.split('\n  full-site:\n')[0];
  assert.ok(office,'原生 Office 独立必需验收缺失');
  assert.match(office,/^\s+needs: preflight\s*$/m);
  assert.doesNotMatch(office,/^\s{4}if:|continue-on-error:|--skip-native/m);
  assert.match(office,/scripts\/test-rh-office-visual-render\.py --native/);
  assert.match(office,/libreoffice-writer libreoffice-calc libreoffice-impress/);
  const fullSite=acceptance.split('\n  full-site:\n')[1];
  assert.ok(fullSite?.includes('Build and validate website'));
  assert.doesNotMatch(fullSite,/Install native Office render verification tools/);
  for(const name of ['Independent engine and lifecycle probes','Independent direct SDK font and engine differential','Real browser PDF and project acceptance','Build and validate website'])assert.ok(acceptance.includes('- name: '+name),name);
  assert.doesNotMatch(acceptance,/continue-on-error:\s*true|secrets\s*:\s*inherit|CLOUDFLARE_API_TOKEN/);
  const staged=await readFile(resolve('.github/workflows/rhmath-latex-staged-acceptance.yml'),'utf8');
  assert.ok(staged.includes('workflow_call:\n    inputs:\n      release_gate:\n        type: boolean\n        required: true'));
  assert.ok(staged.includes(`fromJSON((inputs.release_gate == true || github.event_name == 'pull_request') && '["smoke","remote-book"]'`));
  for(const name of ['Prepare isolated real TeX Live 2026 resource tree','Run requested acceptance stage','Restore actual independent publication ZIPs in main site','Verify original Elegant publication fixtures in browser'])assert.ok(staged.includes('- name: '+name),name);
  assert.doesNotMatch(staged,/continue-on-error:\s*true|secrets\s*:\s*inherit|CLOUDFLARE_API_TOKEN/);
  assert.ok(staged.includes('bash ../../scripts/install-rhmath-browser-ci.sh standalone "$RUNNER_TEMP/rhmath-latex-venv"'));
  assert.ok(installer.includes('if [[ ! -x "$venv/bin/python" ]]'));
  for(const [name,command] of [
    ['rhmath-latex-acceptance.yml','bash scripts/install-rhmath-browser-ci.sh standalone "$RUNNER_TEMP/overlay-venv"'],
    ['rhmath-chinese-overlay-acceptance.yml','bash ../../scripts/install-rhmath-browser-ci.sh standalone "$RUNNER_TEMP/overlay-venv"']
  ]){
    const source=await readFile(resolve('.github/workflows',name),'utf8');
    assert.ok(source.includes(command)&&source.includes('timeout-minutes: 25'),name);
    assert.ok(source.includes('--mode book --local-only --require-chinese-overlay'),name);
    assert.doesNotMatch(source,/continue-on-error:\s*true|playwright install --with-deps chromium/);
  }
  console.log('RHMath deployment workflow contract passed on actual file; 14 identity/order/gate mutations rejected.');
}
