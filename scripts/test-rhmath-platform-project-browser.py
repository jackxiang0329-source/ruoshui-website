"""真实本机浏览器验收：不调用模型、网络服务或生产数据库。"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
import json
import os
import re
from threading import Thread
from playwright.sync_api import sync_playwright, expect

def task_row(page, title):
    # Match the rendered heading, never another task's dependency options.
    return page.locator('#tasks .entry').filter(has=page.locator('[data-task-title]').filter(has_text=re.compile(r'^'+re.escape(title)+r'
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}

    def end_headers(self):
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        super().end_headers()

root = Path(__file__).resolve().parents[1] / "dist-rh-latex"
assert (root / "static/latex/math-worker.js").is_file() and (root / "static/latex/research-worker.js").is_file()
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/research-projects.html"
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(accept_downloads=True)
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(f"http://127.0.0.1:{server.server_port}/") else route.abort())
        page = context.new_page()
        page.goto(url)
        expect(page.locator("#status")).to_contain_text("本机存储已就绪")
        page.locator("#new-title").fill("跨模块科研项目")
        page.locator("#create").click()
        expect(page.locator("#project-title")).to_have_text("跨模块科研项目")
        page.locator("#source-file").set_input_files({"name": "data.txt", "mimeType": "text/plain", "buffer": b"abc"})
        page.locator("#add-file").click()
        expect(page.locator("#files")).to_contain_text("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        # Verify real original bytes without changing the project revision.
        page.locator("#source-audit-files").set_input_files([
            {"name": "renamed.txt", "mimeType": "text/plain", "buffer": b"abc"},
            {"name": "duplicate.txt", "mimeType": "text/plain", "buffer": b"abc"},
            {"name": "unknown.txt", "mimeType": "text/plain", "buffer": b"other"},
        ])
        page.once("dialog", lambda d: d.accept())
        with page.expect_download() as audit_download:
            page.locator("#source-audit-run").click()
        audit = json.loads(Path(audit_download.value.path()).read_bytes())
        assert audit["counts"] == {"selected": 3, "matched": 1, "missing": 0, "unregistered": 1, "sizeConflicts": 0, "duplicates": 1}
        assert audit["rows"][0]["registeredName"] == "data.txt" and audit["rows"][1]["duplicate"]
        assert audit["revision"] == 1
        expect(page.locator("#revision")).to_contain_text("本机版本 1")
        expect(page.locator("#source-audit-summary")).to_contain_text("已匹配 1 份登记资料")
        page.locator("#module").select_option("research")
        page.locator("#task-title").fill("科研计算计划")
        page.locator("#inputs").select_option(index=0)
        page.locator("#add-task").click()
        expect(page.locator("#tasks")).to_contain_text("科研计算计划")
        expect(page.locator("#tasks a")).to_have_attribute("href", "/research-compute.html#rhResearchConsole")
        page.reload()
        expect(page.locator("#revision")).to_contain_text("本机版本 2")
        other = context.new_page()
        other.goto(url)
        expect(other.locator("#revision")).to_contain_text("本机版本 2")
        page.locator("#rename-title").fill("最新名称")
        page.locator("#rename").click()
        expect(page.locator("#revision")).to_contain_text("本机版本 3")
        other.locator("#rename-title").fill("陈旧名称")
        other.locator("#rename").click()
        expect(other.locator("#status")).to_contain_text("项目版本已变化")
        other.locator("#refresh").click()
        expect(other.locator("#project-title")).to_have_text("最新名称")
        with other.expect_download() as info:
            other.locator("#export").click()
        download = info.value
        other.locator("#import-file").set_input_files(str(download.path()))
        other.locator("#import").click()
        expect(other.locator("#revision")).to_contain_text("本机版本 0")
        expect(other.locator("#tasks")).to_contain_text("科研计算计划")
        assert other.locator("#projects option").count() == 2
        # Compute via the actual independent measurement UI, then import the resulting bytes.
        measurement=context.new_page()
        measurement.goto(url.replace('research-projects.html','research-measurement.html'))
        measurement.locator('#compute').click()
        expect(measurement.locator('#export')).to_be_enabled()
        with measurement.expect_download() as evidence:
            measurement.locator('#export').click()
        record_path=evidence.value.path()
        record=json.loads(Path(record_path).read_bytes())
        assert record['result']['value']==9
        measurement.close()
        other.locator('#module').select_option('measurement')
        other.locator('#task-title').fill('动能复算')
        other.locator('#add-task').click()
        expect(other.locator('#tasks')).to_contain_text('动能复算')
        bad={**record,'result':{**record['result'],'value':99}}
        other.get_by_label('测量结果 JSON',exact=True).set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()})
        other.locator('#tasks .entry').filter(has_text='动能复算').get_by_role('button',name='复算并登记摘要').click()
        expect(other.locator('#status')).to_contain_text('重新计算不一致')
        expect(other.locator('#tasks')).not_to_contain_text('本机复算一致')
        other.get_by_label('测量结果 JSON',exact=True).set_input_files(str(record_path))
        other.locator('#tasks .entry').filter(has_text='动能复算').get_by_role('button',name='复算并登记摘要').click()
        expect(other.locator('#tasks')).to_contain_text('本机复算一致')
        expect(other.locator('#tasks')).to_contain_text('无登记原件绑定')
        chosen=other.locator('#projects').input_value()
        other.reload()
        expect(other.locator('#status')).to_contain_text('本机存储已就绪')
        other.locator('#projects').select_option(chosen)
        expect(other.locator('#tasks')).to_contain_text('本机复算一致')
        with other.expect_download() as info:
            other.locator('#export').click()
        other.locator('#import-file').set_input_files(str(info.value.path()))
        other.locator('#import').click()
        expect(other.locator('#tasks')).to_contain_text('动能复算')
        expect(other.locator('#tasks')).not_to_contain_text('本机复算一致')
        print("真实测量计算、导出、篡改拒绝、复算摘要持久化与导入副本清除摘要通过")
        # Real bundled workers; the record producer and project replay use separate worker instances.
        for module, title, task, label in [
            ('math','多项式交接',{'op':'expand','expression':'(x+1)^3'},'数学结果 JSON'),
            ('research','化学配平交接',{'op':'balance_reaction','equation':'H2 + O2 -> H2O'},'科研结果 JSON')
        ]:
            payload=other.evaluate("""async ({module,task})=>{
                const w=new Worker('/static/latex/'+module+'-worker.js',{type:'module'});
                const response=await new Promise((resolve,reject)=>{
                    const timer=setTimeout(()=>{w.terminate();reject(Error('fixture worker timeout'))},20000);
                    w.onmessage=e=>{clearTimeout(timer);w.terminate();resolve(e.data)};
                    w.onerror=()=>{clearTimeout(timer);w.terminate();reject(Error('fixture worker error'))};
                    w.postMessage({id:1,task});
                });
                if(!response.ok)throw Error(response.error);
                if(module==='math')return response.value;
                const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,'0')).join('');
                return {schema:'rhmath-research-record/1',engineVersion:'research-2.8.0',createdAt:new Date().toISOString(),input:task,inputSha256:await hash(task),result:response.result,resultSha256:await hash(response.result),scope:'browser fixture'};
            }""",{'module':module,'task':task})
            other.locator('#module').select_option(module)
            other.locator('#task-title').fill(title)
            other.locator('#add-task').click()
            row=task_row(other, title)
            expect(row).to_be_visible()
            row.get_by_label(label,exact=True).set_input_files({'name':'record.json','mimeType':'application/json','buffer':json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode()})
            # Preserve original JS serialization in research fingerprint (float and Unicode representation).
            if module=='research':
                raw=other.evaluate('(v)=>JSON.stringify(v)',payload)
                row.get_by_label(label,exact=True).set_input_files({'name':'record.json','mimeType':'application/json','buffer':raw.encode()})
            row.get_by_role('button',name='复算并登记摘要').click()
            expect(row).to_contain_text('本机复算一致',timeout=35000)
            expect(other.locator('#cancel-replay')).to_be_disabled()
        print("真实打包数学与科研 Worker 复算及项目归档通过")
        # Direct execution requires explicit registered input and current dependency receipts.
        other.on('dialog',lambda d:d.accept())
        direct_inputs=[
            ('math','直接执行数学',{'op':'expand','expression':'(x+1)^4'}),
            ('research','直接执行科研',{'op':'balance_reaction','equation':'Fe + O2 -> Fe2O3'})
        ]
        sources={}
        for module,title,task in direct_inputs:
            data={'name':module+'-task.json','mimeType':'application/json','buffer':json.dumps(task).encode()}
            sources[module]=data
            other.locator('#source-file').set_input_files(data)
            other.locator('#add-file').click()
            expect(other.locator('#files')).to_contain_text(module+'-task.json')
            other.locator('#module').select_option(module)
            other.locator('#task-title').fill(title)
            choice=other.locator('#inputs option').filter(has_text=module+'-task.json').get_attribute('value')
            other.locator('#inputs').select_option(choice)
            if module=='research':
                parent=other.locator('#depends option').filter(has_text='直接执行数学').get_attribute('value')
                other.locator('#depends').select_option(parent)
            other.locator('#add-task').click()
            expect(task_row(other, title)).to_be_visible()
        mathrow=task_row(other, '直接执行数学')
        researchrow=task_row(other, '直接执行科研')
        expect(researchrow).to_contain_text('等待前序任务本机执行')
        expect(researchrow.get_by_role('button',name='直接执行并导出')).to_have_count(0)
        mathrow.get_by_label('执行输入 JSON',exact=True).set_input_files(sources['research'])
        mathrow.get_by_role('button',name='直接执行并导出').click()
        expect(other.locator('#status')).to_contain_text('登记摘要不一致')
        for module,row in [('math',mathrow),('research',researchrow)]:
            row.get_by_label('执行输入 JSON',exact=True).set_input_files(sources[module])
            with other.expect_download(timeout=45000) as result_file:
                row.get_by_role('button',name='直接执行并导出').click()
            result=json.loads(Path(result_file.value.path()).read_bytes())
            if module=='math':
                assert result['input']['op']=='expand'
            else:
                assert result['result']['coefficients']==['4','3','2']
            expect(row).to_contain_text('本机执行已返回')
        # Title-only edit preserves both receipts; input edits invalidate both.
        mathrow.locator("summary").filter(has_text="修改任务计划").click()
        mathrow.get_by_label("修改任务名称",exact=True).fill("数学任务临时改名")
        mathrow.get_by_role("button",name="保存任务修改",exact=True).click()
        renamed=task_row(other, '数学任务临时改名')
        expect(renamed).to_contain_text("本机执行已返回")
        expect(researchrow).to_contain_text("本机执行已返回")
        renamed.locator("summary").filter(has_text="修改任务计划").click()
        renamed.get_by_label("修改任务名称",exact=True).fill("直接执行数学")
        renamed.get_by_label("修改任务原始资料",exact=True).select_option([])
        renamed.get_by_role("button",name="保存任务修改",exact=True).click()
        expect(mathrow).not_to_contain_text("本机执行已返回")
        expect(researchrow).not_to_contain_text("本机执行已返回")
        expect(researchrow).to_contain_text("等待前序任务本机执行")
        mathrow.locator("summary").filter(has_text="修改任务计划").click()
        math_choice=mathrow.get_by_label("修改任务原始资料",exact=True).locator("option").filter(has_text="math-task.json").get_attribute("value")
        mathrow.get_by_label("修改任务原始资料",exact=True).select_option(math_choice)
        mathrow.get_by_role("button",name="保存任务修改",exact=True).click()
        expect(mathrow.get_by_role("button",name="直接执行并导出")).to_be_visible()
        mathrow.get_by_label('执行输入 JSON',exact=True).set_input_files(sources['math'])
        with other.expect_download(timeout=45000):
            mathrow.get_by_role('button',name='直接执行并导出').click()
        expect(researchrow).not_to_contain_text('本机执行已返回')
        expect(researchrow.get_by_role('button',name='直接执行并导出')).to_be_visible()
        mathrow.get_by_role('button',name='移除复算摘要').click()
        expect(researchrow).to_contain_text('等待前序任务本机执行')
        print("真实项目直接执行、输入绑定、跨模块顺序门禁及下游回执失效通过")
        # Execute two actual bundled tasks under one explicit authorization.
        batch_options=other.locator('#batch-tasks option')
        batch_ids=[batch_options.filter(has_text=title).get_attribute('value') for title in ['直接执行数学','直接执行科研']]
        # Dependency expansion selects only a plan, does not run or commit it.
        other.locator('#batch-tasks').select_option([batch_ids[1]])
        other.locator('#batch-expand').click()
        expect(other.locator('#batch-preview')).to_contain_text('1. 直接执行数学')
        expect(other.locator('#batch-preview')).to_contain_text('2. 直接执行科研')
        expect(other.locator('#batch-preview')).to_contain_text('需选择 2 份登记原件')
        assert other.locator('#batch-tasks').evaluate('(n)=>Array.from(n.selectedOptions,o=>o.value)')==batch_ids
        expect(task_row(other, '直接执行数学')).not_to_contain_text('本机执行已返回')
        expect(task_row(other, '直接执行科研')).not_to_contain_text('本机执行已返回')
        assert other.locator('#batch-files').evaluate('(n)=>n.files.length')==0
        other.locator('#batch-tasks').select_option(batch_ids[::-1])
        other.locator('#batch-check').click()
        expect(other.locator('#batch-preview')).to_contain_text('1. 直接执行数学')
        expect(other.locator('#batch-preview')).to_contain_text('2. 直接执行科研')
        other.locator('#batch-tasks').select_option([batch_ids[0]])
        expect(other.locator('#batch-preview')).to_have_text('任务选择已变化，请重新检查批量顺序。')
        other.locator('#batch-tasks').select_option(batch_ids[::-1])
        other.locator('#batch-files').set_input_files([sources['math']])
        other.locator('#batch-check').click()
        expect(other.locator('#batch-preview')).to_contain_text('2. 直接执行科研')
        assert other.locator('#batch-files').evaluate('(n)=>n.files.length')==1
        other.locator('#batch-run').click()
        expect(other.locator('#status')).to_contain_text('缺少批量任务所需')
        other.locator('#batch-files').set_input_files([sources['research'],sources['math']])
        with other.expect_download(timeout=75000) as batch_download:
            other.locator('#batch-run').click()
        batch=json.loads(Path(batch_download.value.path()).read_bytes())
        assert batch['schema']=='rhmath-project-batch-result/1' and batch['failure'] is None
        assert [r['id'] for r in batch['records']]==batch_ids
        expect(other.locator('#status')).to_contain_text('批量已提交 2/2 项')
        other.locator('#batch-resume-file').set_input_files({'name':'complete.json','mimeType':'application/json','buffer':Path(batch_download.value.path()).read_bytes()})
        other.locator('#batch-resume').click()
        expect(other.locator('#status')).to_contain_text('只接受含已完成前缀')
        import hashlib
        for record in batch['records']:
            assert hashlib.sha256(record['recordJson'].encode()).hexdigest()==record['receipt']['recordSha256']

        expect(mathrow).to_contain_text('本机执行已返回')
        expect(researchrow).to_contain_text('本机执行已返回')
        print("真实浏览器批量执行、缺原件阻断、顺序及结果包指纹通过")
        # Transfer actual mathematical sample values into a downstream research task.
        sample={'name':'sample-task.json','mimeType':'application/json','buffer':json.dumps({'op':'sample','expression':'x^2','lower':'0','upper':'2','samples':3}).encode()}
        other.locator('#source-file').set_input_files(sample)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('sample-task.json')
        other.locator('#module').select_option('math')
        other.locator('#task-title').fill('采样交接测试')
        choice=other.locator('#inputs option').filter(has_text='sample-task.json').get_attribute('value')
        other.locator('#inputs').select_option(choice)
        other.locator('#add-task').click()
        sample_row=task_row(other, '采样交接测试')
        sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
        with other.expect_download(timeout=45000) as info:
            sample_row.get_by_role('button',name='直接执行并导出').click()
        sample_record=info.value.path()
        expect(sample_row).to_contain_text('本机执行已返回')
        sample_row.get_by_text('生成下游科研任务',exact=True).click()
        sample_row.get_by_label('交接源结果 JSON',exact=True).set_input_files({'name':'wrong.json','mimeType':'application/json','buffer':b'{}'})
        sample_row.get_by_role('button',name='生成交接任务并导出输入').click()
        expect(other.locator('#status')).to_contain_text('摘要不一致')
        sample_row.get_by_label('交接源结果 JSON',exact=True).set_input_files(str(sample_record))
        with other.expect_download(timeout=15000) as info:
            sample_row.get_by_role('button',name='生成交接任务并导出输入').click()
        derived_path=info.value.path()
        derived=json.loads(Path(derived_path).read_bytes())
        assert derived['csv']=='x,y\n0,0\n1,1\n2,4'
        downstream=task_row(other, '采样交接测试 · 描述统计')
        expect(downstream).to_contain_text('成果交接：')
        downstream.get_by_label('执行输入 JSON',exact=True).set_input_files(str(derived_path))
        with other.expect_download(timeout=45000) as info:
            downstream.get_by_role('button',name='直接执行并导出').click()
        stats=json.loads(Path(info.value.path()).read_bytes())['result']
        assert stats['kind']=='descriptive-statistics' and abs(stats['columns'][1]['mean']-5/3)<1e-12
        sample_row.get_by_role('button',name='移除复算摘要').click()
        expect(downstream).to_contain_text('上游成果已变化或缺失')
        expect(downstream.get_by_role('button',name='直接执行并导出')).to_have_count(0)
        print("真实数学采样→科研统计成果交接、原始记录核验及失效阻断通过")
        # Candidate plan import only selects tasks; version and project binding are mandatory.
        with other.expect_download(timeout=15000) as info:
            other.locator('#export').click()
        current_manifest=json.loads(Path(info.value.path()).read_bytes())
        sample_id=next(t['id'] for t in current_manifest['tasks'] if t['title']=='采样交接测试')
        proposal={'schema':'rhmath-project-batch-plan/1','projectId':current_manifest['id'],'revision':current_manifest['revision'],'taskIds':[sample_id]}
        other.locator('#batch-proposal').set_input_files({'name':'stale.json','mimeType':'application/json','buffer':json.dumps({**proposal,'revision':proposal['revision']+1}).encode()})
        other.locator('#batch-import-plan').click()
        expect(other.locator('#status')).to_contain_text('不属于当前项目版本')
        # A valid candidate in a stale tab must not be presented as current after another tab commits.
        page.locator('#refresh').click()
        expect(page.locator('#status')).to_contain_text('已重新读取本机项目')
        page.locator('#projects').select_option(current_manifest['id'])
        page.locator('#rename-title').fill('跨标签页候选计划回归')
        page.locator('#rename').click()
        expect(page.locator('#status')).to_contain_text('已保存本机项目版本')
        other.locator('#batch-proposal').set_input_files({'name':'stale-tab.json','mimeType':'application/json','buffer':json.dumps(proposal).encode()})
        other.locator('#batch-import-plan').click()
        expect(other.locator('#status')).to_contain_text('项目版本已变化，请重新选择候选计划')
        expect(other.locator('#batch-tasks')).to_have_values([])
        expect(other.locator('#batch-proposal')).to_have_value('')
        proposal['revision']+=1
        other.locator('#batch-proposal').set_input_files({'name':'candidate.json','mimeType':'application/json','buffer':json.dumps(proposal).encode()})
        other.locator('#batch-import-plan').click()
        expect(other.locator('#status')).to_contain_text('尚未执行')
        expect(other.locator('#batch-tasks')).to_have_values([sample_id])
        # Reject stale direct execution before starting any calculation Worker.
        page.locator('#refresh').click()
        expect(page.locator('#status')).to_contain_text('已重新读取本机项目')
        page.locator('#projects').select_option(current_manifest['id'])
        page.locator('#rename-title').fill('跨标签页直接执行门禁')
        page.locator('#rename').click()
        expect(page.locator('#status')).to_contain_text('已保存本机项目版本')
        other.evaluate("""()=>{window.rhmathOriginalWorker=window.Worker;window.rhmathUnexpectedWorkers=0;window.Worker=class extends window.rhmathOriginalWorker{constructor(...args){window.rhmathUnexpectedWorkers++;super(...args)}}}""")
        try:
            sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
            sample_row.get_by_role('button',name='直接执行并导出').click()
            expect(other.locator('#status')).to_contain_text('项目版本已变化，请重新选择任务与登记原件')
            expect(sample_row.get_by_label('执行输入 JSON',exact=True)).to_have_value('')
            assert other.evaluate('window.rhmathUnexpectedWorkers')==0
        finally:
            other.evaluate('()=>{window.Worker=window.rhmathOriginalWorker;delete window.rhmathOriginalWorker;delete window.rhmathUnexpectedWorkers}')
        # One authorization executes actual upstream, derived input and downstream.
        sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
        sample_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        sample_row.get_by_label('流水线下游分析',exact=True).select_option('math-samples-integrate')
        with other.expect_download(timeout=75000) as info:
            sample_row.get_by_role('button',name='执行两段流水线并导出').click()
        pipeline=json.loads(Path(info.value.path()).read_bytes())
        assert pipeline['schema']=='rhmath-project-pipeline-result/1' and pipeline['failure'] is None
        assert len(pipeline['records'])==2
        assert hashlib.sha256(pipeline['derived']['inputJson'].encode()).hexdigest()==pipeline['derived']['file']['sha256']
        assert json.loads(pipeline['derived']['inputJson'])['op']=='experimental_integral'
        integral=json.loads(pipeline['records'][1]['recordJson'])['result']
        assert integral['kind']=='experimental-trapezoid-integral' and integral['integral']==3
        expect(other.locator('#status')).to_contain_text('流水线已提交 2/2 项')
        auto_row=task_row(other, '采样交接测试 · 梯形积分')
        expect(auto_row).to_contain_text('本机执行已返回')
        print("真实浏览器数学采样→梯形积分两段流水线及派生输入摘要通过")
        # Additional fixed adapters use real bundled math/research Workers, not mocks.
        sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
        sample_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        sample_row.get_by_label('流水线下游分析',exact=True).select_option('math-samples-correlate')
        with other.expect_download(timeout=75000) as info:
            sample_row.get_by_role('button',name='执行两段流水线并导出').click()
        corr_bundle=json.loads(Path(info.value.path()).read_bytes())
        assert corr_bundle['failure'] is None and len(corr_bundle['records'])==2
        corr=json.loads(corr_bundle['records'][1]['recordJson'])['result']
        assert corr['kind']=='correlation-matrix' and abs(corr['matrix'][0][1]-(12/13)**.5)<1e-12
        clean_input={'name':'clean-integral.json','mimeType':'application/json','buffer':json.dumps({'op':'data_clean','csv':'x,y\n1,2\n1,2\n2,4\n3,6','delimiter':',','columns':['x','y'],'dropMissing':True,'dropDuplicates':True}).encode()}
        other.locator('#source-file').set_input_files(clean_input)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('clean-integral.json')
        other.locator('#module').select_option('research')
        other.locator('#task-title').fill('清洗积分测试')
        clean_hash=other.locator('#inputs option').filter(has_text='clean-integral.json').get_attribute('value')
        other.locator('#inputs').select_option(clean_hash)
        other.locator('#depends').select_option([])
        other.locator('#add-task').click()
        clean_row=task_row(other, '清洗积分测试')
        clean_row.get_by_label('执行输入 JSON',exact=True).set_input_files(clean_input)
        clean_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        clean_row.get_by_label('流水线下游分析',exact=True).select_option('research-clean-integrate')
        clean_row.get_by_label('流水线数值列',exact=True).fill('x,y')
        with other.expect_download(timeout=75000) as info:
            clean_row.get_by_role('button',name='执行两段流水线并导出').click()
        clean_bundle=json.loads(Path(info.value.path()).read_bytes())
        assert clean_bundle['failure'] is None and len(clean_bundle['records'])==2
        clean_result=json.loads(clean_bundle['records'][1]['recordJson'])['result']
        assert clean_result['kind']=='experimental-trapezoid-integral' and clean_result['integral']==8
        assert hashlib.sha256(clean_bundle['derived']['inputJson'].encode()).hexdigest()==clean_bundle['derived']['file']['sha256']
        print("真实数学采样相关与清洗数据积分流水线通过")
        # Extract an earlier result after unrelated project edits, without rerunning it.
        historical=clean_bundle
        source_record=historical['records'][0]
        original=source_record['recordJson'].encode()
        other.locator('#result-task').select_option(source_record['id'])
        other.locator('#result-bundle').set_input_files({'name':'tampered-extract.json','mimeType':'application/json','buffer':json.dumps({**historical,'records':[{**source_record,'recordJson':source_record['recordJson']+' '},historical['records'][1]]}).encode()})
        other.locator('#result-extract').click()
        expect(other.locator('#status')).to_contain_text('所选原始记录摘要不一致')
        other.locator('#rename-title').fill('成果复用测试')
        other.locator('#rename').click()
        expect(other.locator('#project-title')).to_have_text('成果复用测试')
        other.locator('#result-task').select_option(source_record['id'])
        other.locator('#result-bundle').set_input_files({'name':'prior-pipeline.json','mimeType':'application/json','buffer':json.dumps(historical).encode()})
        with other.expect_download(timeout=15000) as info:
            other.locator('#result-extract').click()
        assert Path(info.value.path()).read_bytes()==original
        expect(other.locator('#status')).to_contain_text('未重跑、未导入回执')
        print("真实历史成果包单项原始记录提取与篡改拒绝通过")
        # Collect independently downloaded current results from two different Workers.
        archive_rows=[corr_bundle['records'][0],*clean_bundle['records']]
        archive_ids=[r['id'] for r in archive_rows]
        archive_files=[{'name':f'archive-{i}.json','mimeType':'application/json','buffer':r['recordJson'].encode()} for i,r in enumerate(archive_rows)]
        other.locator('#evidence-tasks').select_option(archive_ids)
        other.locator('#evidence-files').set_input_files([{**archive_files[0],'buffer':archive_files[0]['buffer']+b' '},*archive_files[1:]])
        other.locator('#evidence-export').click()
        expect(other.locator('#status')).to_contain_text('原始记录摘要不匹配')
        other.locator('#evidence-files').set_input_files(archive_files[::-1])
        with other.expect_download(timeout=15000) as info:
            other.locator('#evidence-export').click()
        archive_path=info.value.path()
        archive=json.loads(Path(archive_path).read_bytes())
        assert archive['schema']=='rhmath-project-evidence/1' and archive['records']==archive_rows
        expect(other.locator('#status')).to_contain_text('3 项统一归档记录')
        other.locator('#result-task').select_option(archive_ids[0])
        other.locator('#result-bundle').set_input_files(str(archive_path))
        with other.expect_download(timeout=15000) as info:
            other.locator('#result-extract').click()
        assert Path(info.value.path()).read_bytes()==archive_files[0]['buffer']
        other.locator('#result-bundle').set_input_files({'name':'altered-other-record.json','mimeType':'application/json','buffer':json.dumps({**archive,'records':[archive_rows[0],{**archive_rows[1],'recordJson':archive_rows[1]['recordJson']+' '},archive_rows[2]]}).encode()})
        other.locator('#result-verify-all').click()
        expect(other.locator('#status')).to_contain_text('所选原始记录摘要不一致')
        other.locator('#result-bundle').set_input_files(str(archive_path))
        before_revision=other.locator('#revision').inner_text()
        other.locator('#result-verify-all').click()
        expect(other.locator('#status')).to_contain_text('包内全部 3 项记录与当前本机回执一致')
        expect(other.locator('#revision')).to_have_text(before_revision)
        other.locator('#result-bundle').set_input_files({'name':'historical-pipeline.json','mimeType':'application/json','buffer':json.dumps(historical).encode()})
        other.locator('#result-verify-all').click()
        expect(other.locator('#status')).to_contain_text('包内全部 2 项记录与当前本机回执一致')
        expect(other.locator('#revision')).to_have_text(before_revision)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as info:
            other.locator('#publication-export').click()
        assert info.value.suggested_filename.endswith('.txt')
        reference_path=info.value.path()
        reference=json.loads(Path(reference_path).read_bytes())
        assert reference['schema']=='rhmath-project-publication-reference/1'
        assert [r['taskId'] for r in reference['records']]==[archive_ids[0],archive_ids[2]]
        assert [r['result'] for r in reference['records']]==[json.loads(archive_rows[i]['recordJson'])['result'] for i in (0,2)]
        assert all('input' not in r and 'recordJson' not in r for r in reference['records'])
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('未重新计算、未上传或调用模型')
        other.locator('#result-bundle').set_input_files(str(archive_path))
        tampered=json.loads(Path(reference_path).read_bytes())
        tampered['records'][0]['result']={'fabricated':True}
        other.locator('#publication-reference').set_input_files({'name':'tampered.txt','mimeType':'text/plain','buffer':json.dumps(tampered).encode()})
        other.locator('#publication-verify').click()
        expect(other.locator('#status')).to_contain_text('出版参考内容与当前回执及原始成果包不一致')
        other.locator('#publication-reference').set_input_files(str(reference_path))
        other.locator('#publication-verify').click()
        expect(other.locator('#status')).to_contain_text('出版参考 2 项结果与当前回执及原始成果包一致')
        expect(other.locator('#status')).to_contain_text(hashlib.sha256(Path(reference_path).read_bytes()).hexdigest())
        expect(other.locator('#revision')).to_have_text(before_revision)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as report_info:
            other.locator('#publication-report').click()
        assert report_info.value.suggested_filename.endswith('.html')
        report_raw=Path(report_info.value.path()).read_text(encoding='utf-8')
        # Load the actual downloaded report in an isolated browser context.
        report_context=browser.new_context(service_workers='block')
        attempted=[]
        report_context.route('**/*',lambda route:(attempted.append(route.request.url),route.abort()))
        try:
            report_page=report_context.new_page()
            report_page.set_content(report_raw,wait_until='load')
            expect(report_page.locator('h1')).to_have_text('RHMath 科研成果报告')
            expect(report_page.locator('#reference-digest')).to_have_text(hashlib.sha256(Path(reference_path).read_bytes()).hexdigest())
            assert [json.loads(x) for x in report_page.locator('pre.result').all_text_contents()]==[r['result'] for r in reference['records']]
            assert report_page.locator('script,iframe,img,link,form').count()==0
            expect(report_page.locator('#scope')).to_contain_text('不独立认证来源、数学正确性')
            pdf=report_page.pdf(prefer_css_page_size=True,print_background=True)
            assert pdf.startswith(b'%PDF-') and len(pdf)>1000
            import subprocess
            extracted=subprocess.run(['pdftotext','-layout','-','-'],input=pdf,stdout=subprocess.PIPE,check=True).stdout.decode('utf-8')
            assert 'RHMath' in extracted and 'experimental-trapezoid-integral' in extracted
            assert not attempted,attempted
        finally:
            report_context.close()
        expect(other.locator('#revision')).to_have_text(before_revision)
        print('PASS: actual verified research report HTML, unchanged results, offline browser PDF and extracted text',flush=True)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as tex_info:
            other.locator('#publication-tex').click()
        assert tex_info.value.suggested_filename.endswith('.tex')
        tex_raw=Path(tex_info.value.path()).read_text(encoding='utf-8')
        assert '\\documentclass[UTF8,fontset=fandol,a4paper,11pt]{ctexart}' in tex_raw
        assert tex_raw.count('\\end{document}')==1
        # Decode generated safe character tokens and optional break points to
        # compare each complete literal JSON result, without executing TeX.
        import re
        bodies=re.findall(r'\\parskip=0pt\n(.*?)\n}',tex_raw,re.S)
        decoded=[]
        for body in bodies:
            lines=[]
            for line in body.splitlines():
                assert line.startswith('\\noindent ') and line.endswith('\\par')
                content=line[len('\\noindent '):-len('\\par')].replace('\\allowbreak{}','')
                lines.append(re.sub(r'\\char([0-9]+)\\relax\{\}',lambda m:chr(int(m[1])),content))
            decoded.append(json.loads('\n'.join(lines)))
        assert decoded==[r['result'] for r in reference['records']]
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('未编译、未重新计算、未上传或调用模型')
        print('PASS: actual editable research TeX download, reversible complete JSON and unchanged project',flush=True)
        import zipfile
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as tex_zip_info:
            other.locator('#publication-tex-zip').click()
        assert tex_zip_info.value.suggested_filename.endswith('.zip')
        with zipfile.ZipFile(tex_zip_info.value.path()) as z:
            assert z.testzip() is None and set(z.namelist())=={'main.tex','rhmath-project.json'}
            assert z.read('main.tex')==Path(tex_info.value.path()).read_bytes()
            profile=json.loads(z.read('rhmath-project.json'))
            assert profile=={'format':'rhmath-latex-project','version':1,'main':'main.tex','mode':'tex','engine':'xelatex','template':'paper','advanced':{'collection':'extra','biber':False,'bibtex':False,'index':False,'scope':'project'}}
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('工程原件和配置重读通过')
        expect(other.locator('#status')).to_contain_text('未编译、未重新计算、未上传或调用模型')
        print('PASS: actual research XeLaTeX project ZIP, exact report bytes and portable profile',flush=True)
        import xml.etree.ElementTree as ET
        W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
        S='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
        office_downloads={}
        for target in ('docx','xlsx'):
            other.locator('#result-bundle').set_input_files(str(archive_path))
            other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
            other.locator('#publication-office-format').select_option(target)
            with other.expect_download(timeout=20000) as office_info:
                other.locator('#publication-office').click()
            assert office_info.value.suggested_filename.endswith('.'+target)
            office_downloads[target]=office_info.value
            with zipfile.ZipFile(office_info.value.path()) as z:
                assert z.testzip() is None
                assert not any('vbaProject' in name for name in z.namelist())
                for name in z.namelist():
                    if name.endswith('.rels'):
                        assert all(x.get('TargetMode')!='External' for x in ET.fromstring(z.read(name)))
                if target=='docx':
                    tree=ET.fromstring(z.read('word/document.xml'))
                    paragraphs=[''.join(p.itertext()) for p in tree.findall('.//{'+W+'}p')]
                    groups=[]
                    for line in paragraphs:
                        if line.startswith('结果 '):groups.append([])
                        if line.startswith('JSON '):groups[-1].append(line.split(': ',1)[1])
                    assert [json.loads(''.join(g)) for g in groups]==[r['result'] for r in reference['records']]
                    assert hashlib.sha256(Path(reference_path).read_bytes()).hexdigest() in ''.join(paragraphs)
                else:
                    rows_by_task={}
                    for name in sorted(n for n in z.namelist() if re.fullmatch(r'xl/worksheets/sheet[0-9]+\.xml',n)):
                        tree=ET.fromstring(z.read(name))
                        assert not tree.findall('.//{'+S+'}f')
                        if name.endswith('sheet1.xml'):
                            assert hashlib.sha256(Path(reference_path).read_bytes()).hexdigest() in ''.join(tree.itertext())
                            continue
                        for row in tree.findall('.//{'+S+'}row')[1:]:
                            task,seq,chunk=[''.join(c.itertext()) for c in row]
                            group=rows_by_task.setdefault(task,[])
                            assert int(seq)==len(group)+1 and chunk.startswith('JSON: ')
                            group.append(chunk[6:])
                    assert [(task,json.loads(''.join(g))) for task,g in rows_by_task.items()]==[(r['taskId'],r['result']) for r in reference['records']]
            expect(other.locator('#status')).to_contain_text('OOXML结构及包重读通过')
            expect(other.locator('#revision')).to_have_text(before_revision)
        print('PASS: actual Word and Excel downloads; OOXML roundtrip, original results, no formulas or external relationships',flush=True)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        other.locator('#publication-office-format').select_option('pptx')
        with other.expect_download(timeout=20000) as presentation_info:
            other.locator('#publication-office').click()
        assert presentation_info.value.suggested_filename.endswith('.pptx')
        A='{http://schemas.openxmlformats.org/drawingml/2006/main}'
        with zipfile.ZipFile(presentation_info.value.path()) as z:
            assert z.testzip() is None
            assert not any('vbaproject' in name.lower() or name.startswith('ppt/embeddings/') for name in z.namelist())
            for name in z.namelist():
                if name.endswith('.rels'):
                    assert all(x.get('TargetMode')!='External' for x in ET.fromstring(z.read(name)))
            slides=sorted(n for n in z.namelist() if re.fullmatch(r'ppt/slides/slide[0-9]+\.xml',n))
            assert len(slides)==len(reference['records'])+2
            texts=['\n'.join(t.text or '' for t in ET.fromstring(z.read(n)).iter(A+'t')) for n in slides]
            assert '不含结果正文' in texts[0]
            digest=hashlib.sha256(Path(reference_path).read_bytes()).hexdigest()
            assert digest[:32] in texts[1] and digest[32:] in texts[1]
            for slide,r in zip(texts[2:],reference['records']):
                assert r['taskId'] in slide and r['recordSha256'][:32] in slide and r['recordSha256'][32:] in slide
            assert 'experimental-trapezoid-integral' not in '\n'.join(texts)
        expect(other.locator('#status')).to_contain_text('成果汇报索引（不含结果正文）')
        expect(other.locator('#revision')).to_have_text(before_revision)
        print('PASS: actual PowerPoint source index download and digest, no result body or external relationships',flush=True)
        # Preserve independently verified individual downloads before the
        # newer unified-package checks. A failure there must not erase the
        # inputs of the independent native Office / XeLaTeX / AI diagnostics.
        output=os.environ.get('RHMATH_PUBLICATION_REFERENCE_OUTPUT')
        if output:
            target=Path(output)
            assert target.is_absolute() and not target.exists()
            target.mkdir(mode=0o700)
            # Preserve the verified actual download, not a regenerated fixture.
            destination=target/'rhmath-publication-reference-fixture.txt'
            info.value.save_as(str(destination))
            assert destination.read_bytes()==Path(reference_path).read_bytes()
            digest=hashlib.sha256(destination.read_bytes()).hexdigest()
            (target/'sha256.txt').write_text(digest+'\n',encoding='ascii')
            # Preserve the actual user-facing downloads for independent native clients.
            for name, download in [('research-report.tex',tex_info.value),('research-report.zip',tex_zip_info.value),('research-report.pptx',presentation_info.value)]:
                artifact=target/name
                download.save_as(str(artifact))
                assert artifact.read_bytes()==Path(download.path()).read_bytes()
                (target/(artifact.suffix[1:]+'-sha256.txt')).write_text(hashlib.sha256(artifact.read_bytes()).hexdigest()+'\n',encoding='ascii')
            for fmt, download in office_downloads.items():
                office_path=target/('research-report.'+fmt)
                download.save_as(str(office_path))
                assert office_path.read_bytes()==Path(download.path()).read_bytes()
                (target/(fmt+'-sha256.txt')).write_text(hashlib.sha256(office_path.read_bytes()).hexdigest()+'\n',encoding='ascii')
            print('PASS: actual project browser reference exported',digest,flush=True)
        # One-click publication must preserve one common reference and each
        # delivered file's exact digest, not merely produce a ZIP-shaped file.
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=30000) as delivery_info:
            other.locator('#publication-bundle').click()
        assert delivery_info.value.suggested_filename.startswith('rhmath-publication-bundle-')
        with zipfile.ZipFile(delivery_info.value.path()) as z:
            names={'reference.txt','report.html','report.tex','latex-project.zip','report.docx','report.xlsx','source-index.pptx','delivery.json'}
            assert len(z.infolist())==len(names) and set(z.namelist())==names and z.testzip() is None
            assert z.read('reference.txt')==Path(reference_path).read_bytes()
            assert z.read('report.html')==Path(report_info.value.path()).read_bytes()
            assert z.read('report.tex')==Path(tex_info.value.path()).read_bytes()
            manifest=json.loads(z.read('delivery.json'))
            assert manifest['schema']=='rhmath-research-publication-bundle/1'
            assert manifest['projectId']==reference['projectId'] and manifest['projectRevision']==reference['projectRevision']
            assert manifest['referenceSha256']==hashlib.sha256(z.read('reference.txt')).hexdigest()
            assert manifest['selectedTasks']==[r['taskId'] for r in reference['records']]
            assert len(manifest['files'])==7 and {r['name'] for r in manifest['files']}==names-{'delivery.json'}
            for row in manifest['files']:
                raw=z.read(row['name'])
                assert row['bytes']==len(raw) and row['sha256']==hashlib.sha256(raw).hexdigest()
            import io
            with zipfile.ZipFile(io.BytesIO(z.read('latex-project.zip'))) as inner:
                assert inner.testzip() is None and set(inner.namelist())=={'main.tex','rhmath-project.json'}
                assert inner.read('main.tex')==z.read('report.tex')
                assert json.loads(inner.read('rhmath-project.json'))==profile
            for name in ('report.docx','report.xlsx','source-index.pptx'):
                with zipfile.ZipFile(io.BytesIO(z.read(name))) as inner:
                    assert inner.testzip() is None
                    for part in inner.namelist():
                        if part.endswith('.rels'):
                            assert all(x.get('TargetMode')!='External' for x in ET.fromstring(inner.read(part)))
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('全部7项文件及摘要清单重读通过')
        print('PASS: actual unified research publication bundle, common reference and all seven file digests',flush=True)
        # Export refreshes project context; explicitly select both actual files again.
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-bundle-file').set_input_files(str(delivery_info.value.path()))
        other.locator('#publication-bundle-verify').click()
        expect(other.locator('#status')).to_contain_text('统一出版包 7 项文件反向核验通过',timeout=30000)
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#result-bundle')).to_have_value('')
        expect(other.locator('#publication-bundle-file')).to_have_value('')
        with zipfile.ZipFile(delivery_info.value.path()) as z:
            actual={name:z.read(name) for name in z.namelist()}
        def delivery_variant(name, payload, rehash):
            files={**actual,name:payload}
            if rehash:
                manifest=json.loads(files['delivery.json'])
                for row in manifest['files']:
                    if row['name']==name:
                        row['bytes']=len(payload)
                        row['sha256']=hashlib.sha256(payload).hexdigest()
                files['delivery.json']=json.dumps(manifest).encode()
            out=io.BytesIO()
            with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_STORED) as z:
                for n,b in files.items():
                    z.writestr(n,b)
            return {'name':'tampered-delivery.zip','mimeType':'application/zip','buffer':out.getvalue()}
        for name,payload,rehash,error in [
            ('report.html',actual['report.html']+b' ',False,'科研出版文件摘要不一致'),
            ('report.html',actual['report.html']+b' ',True,'HTML 或 TeX 与当前格式化结果不一致'),
            ('report.docx',actual['report.xlsx'],True,'Office 内容与当前生成器不一致'),
        ]:
            other.locator('#result-bundle').set_input_files(str(archive_path))
            other.locator('#publication-bundle-file').set_input_files(delivery_variant(name,payload,rehash))
            other.locator('#publication-bundle-verify').click()
            expect(other.locator('#status')).to_contain_text(error,timeout=30000)
            expect(other.locator('#revision')).to_have_text(before_revision)
        current_id=other.locator('#projects').input_value()
        alternative=next(v for v in other.locator('#projects option').evaluate_all('(nodes)=>nodes.map(n=>n.value)') if v!=current_id)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-bundle-file').set_input_files(str(delivery_info.value.path()))
        other.locator('#projects').select_option(alternative)
        expect(other.locator('#result-bundle')).to_have_value('')
        expect(other.locator('#publication-bundle-file')).to_have_value('')
        other.locator('#projects').select_option(current_id)
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#publication-bundle-file')).to_have_value('')
        print('PASS: actual unified delivery reverse verification, rehashed tamper rejection and project selection isolation',flush=True)
        print("真实科研成果出版TXT导出、反向回执核验及篡改拒绝通过")
        # Actual descending-x data passes cleaning but the integration Worker rejects it.
        bad_integral={'name':'descending-integral.json','mimeType':'application/json','buffer':json.dumps({'op':'data_clean','csv':'x,y\n3,6\n2,4\n1,2','delimiter':',','columns':['x','y'],'dropMissing':True,'dropDuplicates':True}).encode()}
        other.locator('#source-file').set_input_files(bad_integral)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('descending-integral.json')
        other.locator('#module').select_option('research')
        other.locator('#task-title').fill('积分失败恢复测试')
        bad_hash=other.locator('#inputs option').filter(has_text='descending-integral.json').get_attribute('value')
        other.locator('#inputs').select_option(bad_hash)
        other.locator('#depends').select_option([])
        other.locator('#add-task').click()
        bad_row=task_row(other, '积分失败恢复测试')
        bad_row.get_by_label('执行输入 JSON',exact=True).set_input_files(bad_integral)
        bad_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        bad_row.get_by_label('流水线下游分析',exact=True).select_option('research-clean-integrate')
        bad_row.get_by_label('流水线数值列',exact=True).fill('x,y')
        with other.expect_download(timeout=75000) as info:
            bad_row.get_by_role('button',name='执行两段流水线并导出').click()
        failed_path=info.value.path()
        failed_pipeline=json.loads(Path(failed_path).read_bytes())
        assert failed_pipeline['failure']['stage']=='downstream' and len(failed_pipeline['records'])==1
        assert '严格递增' in failed_pipeline['failure']['reason']
        other.locator('#pipeline-resume-file').set_input_files({'name':'tampered.json','mimeType':'application/json','buffer':json.dumps({**failed_pipeline,'derived':{**failed_pipeline['derived'],'inputJson':failed_pipeline['derived']['inputJson']+' '}}).encode()})
        other.locator('#pipeline-resume').click()
        expect(other.locator('#status')).to_contain_text('派生输入摘要不一致')
        other.locator('#pipeline-resume-file').set_input_files(str(failed_path))
        with other.expect_download(timeout=15000) as info:
            other.locator('#pipeline-resume').click()
        restored=Path(info.value.path()).read_bytes()
        assert restored==failed_pipeline['derived']['inputJson'].encode()
        expect(other.locator('#batch-tasks')).to_have_values([failed_pipeline['derived']['taskId']])
        expect(other.locator('#status')).to_contain_text('尚未重跑')
        expect(bad_row).to_contain_text('本机执行已返回')
        expect(task_row(other, '积分失败恢复测试 · 梯形积分')).not_to_contain_text('本机执行已返回')
        print("真实下游积分失败、派生输入摘要拒绝及原件恢复通过")
        # A real Worker failure after one committed task yields a recoverable prefix.
        invalid={'name':'invalid-engine-task.json','mimeType':'application/json','buffer':json.dumps({'op':'rhmath-fixture-unsupported'}).encode()}
        other.locator('#source-file').set_input_files(invalid)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('invalid-engine-task.json')
        other.locator('#module').select_option('math')
        other.locator('#task-title').fill('执行失败续接测试')
        invalid_hash=other.locator('#inputs option').filter(has_text='invalid-engine-task.json').get_attribute('value')
        other.locator('#inputs').select_option(invalid_hash)
        other.locator('#depends').select_option(batch_ids[0])
        other.locator('#add-task').click()
        invalid_id=other.locator('#batch-tasks option').filter(has_text='执行失败续接测试').get_attribute('value')
        other.locator('#batch-tasks').select_option([batch_ids[0],invalid_id])
        other.locator('#batch-files').set_input_files([sources['math'],invalid])
        with other.expect_download(timeout=75000) as info:
            other.locator('#batch-run').click()
        partial_path=info.value.path()
        partial=json.loads(Path(partial_path).read_bytes())
        assert [r['id'] for r in partial['records']]==[batch_ids[0]]
        assert partial['failure']['id']==invalid_id
        expect(other.locator('#status')).to_contain_text('批量已提交 1/2 项')
        other.locator('#batch-resume-file').set_input_files(str(partial_path))
        other.locator('#batch-resume').click()
        expect(other.locator('#status')).to_contain_text('仅选择 1 项剩余任务')
        expect(other.locator('#batch-tasks')).to_have_values([invalid_id])
        expect(other.locator('#batch-preview')).to_contain_text('执行失败续接测试')
        # No automatic retry of a failing task, and no imported receipt.
        expect(task_row(other, '执行失败续接测试')).not_to_contain_text('本机执行已返回')
        print("真实 Worker 失败前缀导出、同版本续接、仅选择剩余任务通过")
        browser.close()
        print("真实 IndexedDB 保存、文件摘要、任务导航、跨标签页陈旧版本拒绝与导入导出通过")
finally:
    server.shutdown()
    server.server_close()
)))

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}

    def end_headers(self):
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        super().end_headers()

root = Path(__file__).resolve().parents[1] / "dist-rh-latex"
assert (root / "static/latex/math-worker.js").is_file() and (root / "static/latex/research-worker.js").is_file()
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/research-projects.html"
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(accept_downloads=True)
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(f"http://127.0.0.1:{server.server_port}/") else route.abort())
        page = context.new_page()
        page.goto(url)
        expect(page.locator("#status")).to_contain_text("本机存储已就绪")
        page.locator("#new-title").fill("跨模块科研项目")
        page.locator("#create").click()
        expect(page.locator("#project-title")).to_have_text("跨模块科研项目")
        page.locator("#source-file").set_input_files({"name": "data.txt", "mimeType": "text/plain", "buffer": b"abc"})
        page.locator("#add-file").click()
        expect(page.locator("#files")).to_contain_text("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        # Verify real original bytes without changing the project revision.
        page.locator("#source-audit-files").set_input_files([
            {"name": "renamed.txt", "mimeType": "text/plain", "buffer": b"abc"},
            {"name": "duplicate.txt", "mimeType": "text/plain", "buffer": b"abc"},
            {"name": "unknown.txt", "mimeType": "text/plain", "buffer": b"other"},
        ])
        page.once("dialog", lambda d: d.accept())
        with page.expect_download() as audit_download:
            page.locator("#source-audit-run").click()
        audit = json.loads(Path(audit_download.value.path()).read_bytes())
        assert audit["counts"] == {"selected": 3, "matched": 1, "missing": 0, "unregistered": 1, "sizeConflicts": 0, "duplicates": 1}
        assert audit["rows"][0]["registeredName"] == "data.txt" and audit["rows"][1]["duplicate"]
        assert audit["revision"] == 1
        expect(page.locator("#revision")).to_contain_text("本机版本 1")
        expect(page.locator("#source-audit-summary")).to_contain_text("已匹配 1 份登记资料")
        page.locator("#module").select_option("research")
        page.locator("#task-title").fill("科研计算计划")
        page.locator("#inputs").select_option(index=0)
        page.locator("#add-task").click()
        expect(page.locator("#tasks")).to_contain_text("科研计算计划")
        expect(page.locator("#tasks a")).to_have_attribute("href", "/research-compute.html#rhResearchConsole")
        page.reload()
        expect(page.locator("#revision")).to_contain_text("本机版本 2")
        other = context.new_page()
        other.goto(url)
        expect(other.locator("#revision")).to_contain_text("本机版本 2")
        page.locator("#rename-title").fill("最新名称")
        page.locator("#rename").click()
        expect(page.locator("#revision")).to_contain_text("本机版本 3")
        other.locator("#rename-title").fill("陈旧名称")
        other.locator("#rename").click()
        expect(other.locator("#status")).to_contain_text("项目版本已变化")
        other.locator("#refresh").click()
        expect(other.locator("#project-title")).to_have_text("最新名称")
        with other.expect_download() as info:
            other.locator("#export").click()
        download = info.value
        other.locator("#import-file").set_input_files(str(download.path()))
        other.locator("#import").click()
        expect(other.locator("#revision")).to_contain_text("本机版本 0")
        expect(other.locator("#tasks")).to_contain_text("科研计算计划")
        assert other.locator("#projects option").count() == 2
        # Compute via the actual independent measurement UI, then import the resulting bytes.
        measurement=context.new_page()
        measurement.goto(url.replace('research-projects.html','research-measurement.html'))
        measurement.locator('#compute').click()
        expect(measurement.locator('#export')).to_be_enabled()
        with measurement.expect_download() as evidence:
            measurement.locator('#export').click()
        record_path=evidence.value.path()
        record=json.loads(Path(record_path).read_bytes())
        assert record['result']['value']==9
        measurement.close()
        other.locator('#module').select_option('measurement')
        other.locator('#task-title').fill('动能复算')
        other.locator('#add-task').click()
        expect(other.locator('#tasks')).to_contain_text('动能复算')
        bad={**record,'result':{**record['result'],'value':99}}
        other.get_by_label('测量结果 JSON',exact=True).set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()})
        other.locator('#tasks .entry').filter(has_text='动能复算').get_by_role('button',name='复算并登记摘要').click()
        expect(other.locator('#status')).to_contain_text('重新计算不一致')
        expect(other.locator('#tasks')).not_to_contain_text('本机复算一致')
        other.get_by_label('测量结果 JSON',exact=True).set_input_files(str(record_path))
        other.locator('#tasks .entry').filter(has_text='动能复算').get_by_role('button',name='复算并登记摘要').click()
        expect(other.locator('#tasks')).to_contain_text('本机复算一致')
        expect(other.locator('#tasks')).to_contain_text('无登记原件绑定')
        chosen=other.locator('#projects').input_value()
        other.reload()
        expect(other.locator('#status')).to_contain_text('本机存储已就绪')
        other.locator('#projects').select_option(chosen)
        expect(other.locator('#tasks')).to_contain_text('本机复算一致')
        with other.expect_download() as info:
            other.locator('#export').click()
        other.locator('#import-file').set_input_files(str(info.value.path()))
        other.locator('#import').click()
        expect(other.locator('#tasks')).to_contain_text('动能复算')
        expect(other.locator('#tasks')).not_to_contain_text('本机复算一致')
        print("真实测量计算、导出、篡改拒绝、复算摘要持久化与导入副本清除摘要通过")
        # Real bundled workers; the record producer and project replay use separate worker instances.
        for module, title, task, label in [
            ('math','多项式交接',{'op':'expand','expression':'(x+1)^3'},'数学结果 JSON'),
            ('research','化学配平交接',{'op':'balance_reaction','equation':'H2 + O2 -> H2O'},'科研结果 JSON')
        ]:
            payload=other.evaluate("""async ({module,task})=>{
                const w=new Worker('/static/latex/'+module+'-worker.js',{type:'module'});
                const response=await new Promise((resolve,reject)=>{
                    const timer=setTimeout(()=>{w.terminate();reject(Error('fixture worker timeout'))},20000);
                    w.onmessage=e=>{clearTimeout(timer);w.terminate();resolve(e.data)};
                    w.onerror=()=>{clearTimeout(timer);w.terminate();reject(Error('fixture worker error'))};
                    w.postMessage({id:1,task});
                });
                if(!response.ok)throw Error(response.error);
                if(module==='math')return response.value;
                const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,'0')).join('');
                return {schema:'rhmath-research-record/1',engineVersion:'research-2.8.0',createdAt:new Date().toISOString(),input:task,inputSha256:await hash(task),result:response.result,resultSha256:await hash(response.result),scope:'browser fixture'};
            }""",{'module':module,'task':task})
            other.locator('#module').select_option(module)
            other.locator('#task-title').fill(title)
            other.locator('#add-task').click()
            row=task_row(other, title)
            expect(row).to_be_visible()
            row.get_by_label(label,exact=True).set_input_files({'name':'record.json','mimeType':'application/json','buffer':json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode()})
            # Preserve original JS serialization in research fingerprint (float and Unicode representation).
            if module=='research':
                raw=other.evaluate('(v)=>JSON.stringify(v)',payload)
                row.get_by_label(label,exact=True).set_input_files({'name':'record.json','mimeType':'application/json','buffer':raw.encode()})
            row.get_by_role('button',name='复算并登记摘要').click()
            expect(row).to_contain_text('本机复算一致',timeout=35000)
            expect(other.locator('#cancel-replay')).to_be_disabled()
        print("真实打包数学与科研 Worker 复算及项目归档通过")
        # Direct execution requires explicit registered input and current dependency receipts.
        other.on('dialog',lambda d:d.accept())
        direct_inputs=[
            ('math','直接执行数学',{'op':'expand','expression':'(x+1)^4'}),
            ('research','直接执行科研',{'op':'balance_reaction','equation':'Fe + O2 -> Fe2O3'})
        ]
        sources={}
        for module,title,task in direct_inputs:
            data={'name':module+'-task.json','mimeType':'application/json','buffer':json.dumps(task).encode()}
            sources[module]=data
            other.locator('#source-file').set_input_files(data)
            other.locator('#add-file').click()
            expect(other.locator('#files')).to_contain_text(module+'-task.json')
            other.locator('#module').select_option(module)
            other.locator('#task-title').fill(title)
            choice=other.locator('#inputs option').filter(has_text=module+'-task.json').get_attribute('value')
            other.locator('#inputs').select_option(choice)
            if module=='research':
                parent=other.locator('#depends option').filter(has_text='直接执行数学').get_attribute('value')
                other.locator('#depends').select_option(parent)
            other.locator('#add-task').click()
            expect(task_row(other, title)).to_be_visible()
        mathrow=task_row(other, '直接执行数学')
        researchrow=task_row(other, '直接执行科研')
        expect(researchrow).to_contain_text('等待前序任务本机执行')
        expect(researchrow.get_by_role('button',name='直接执行并导出')).to_have_count(0)
        mathrow.get_by_label('执行输入 JSON',exact=True).set_input_files(sources['research'])
        mathrow.get_by_role('button',name='直接执行并导出').click()
        expect(other.locator('#status')).to_contain_text('登记摘要不一致')
        for module,row in [('math',mathrow),('research',researchrow)]:
            row.get_by_label('执行输入 JSON',exact=True).set_input_files(sources[module])
            with other.expect_download(timeout=45000) as result_file:
                row.get_by_role('button',name='直接执行并导出').click()
            result=json.loads(Path(result_file.value.path()).read_bytes())
            if module=='math':
                assert result['input']['op']=='expand'
            else:
                assert result['result']['coefficients']==['4','3','2']
            expect(row).to_contain_text('本机执行已返回')
        # Title-only edit preserves both receipts; input edits invalidate both.
        mathrow.locator("summary").filter(has_text="修改任务计划").click()
        mathrow.get_by_label("修改任务名称",exact=True).fill("数学任务临时改名")
        mathrow.get_by_role("button",name="保存任务修改",exact=True).click()
        renamed=task_row(other, '数学任务临时改名')
        expect(renamed).to_contain_text("本机执行已返回")
        expect(researchrow).to_contain_text("本机执行已返回")
        renamed.locator("summary").filter(has_text="修改任务计划").click()
        renamed.get_by_label("修改任务名称",exact=True).fill("直接执行数学")
        renamed.get_by_label("修改任务原始资料",exact=True).select_option([])
        renamed.get_by_role("button",name="保存任务修改",exact=True).click()
        expect(mathrow).not_to_contain_text("本机执行已返回")
        expect(researchrow).not_to_contain_text("本机执行已返回")
        expect(researchrow).to_contain_text("等待前序任务本机执行")
        mathrow.locator("summary").filter(has_text="修改任务计划").click()
        math_choice=mathrow.get_by_label("修改任务原始资料",exact=True).locator("option").filter(has_text="math-task.json").get_attribute("value")
        mathrow.get_by_label("修改任务原始资料",exact=True).select_option(math_choice)
        mathrow.get_by_role("button",name="保存任务修改",exact=True).click()
        expect(mathrow.get_by_role("button",name="直接执行并导出")).to_be_visible()
        mathrow.get_by_label('执行输入 JSON',exact=True).set_input_files(sources['math'])
        with other.expect_download(timeout=45000):
            mathrow.get_by_role('button',name='直接执行并导出').click()
        expect(researchrow).not_to_contain_text('本机执行已返回')
        expect(researchrow.get_by_role('button',name='直接执行并导出')).to_be_visible()
        mathrow.get_by_role('button',name='移除复算摘要').click()
        expect(researchrow).to_contain_text('等待前序任务本机执行')
        print("真实项目直接执行、输入绑定、跨模块顺序门禁及下游回执失效通过")
        # Execute two actual bundled tasks under one explicit authorization.
        batch_options=other.locator('#batch-tasks option')
        batch_ids=[batch_options.filter(has_text=title).get_attribute('value') for title in ['直接执行数学','直接执行科研']]
        other.locator('#batch-tasks').select_option(batch_ids[::-1])
        other.locator('#batch-check').click()
        expect(other.locator('#batch-preview')).to_contain_text('1. 直接执行数学')
        expect(other.locator('#batch-preview')).to_contain_text('2. 直接执行科研')
        other.locator('#batch-tasks').select_option([batch_ids[0]])
        expect(other.locator('#batch-preview')).to_have_text('任务选择已变化，请重新检查批量顺序。')
        other.locator('#batch-tasks').select_option(batch_ids[::-1])
        other.locator('#batch-files').set_input_files([sources['math']])
        other.locator('#batch-check').click()
        expect(other.locator('#batch-preview')).to_contain_text('2. 直接执行科研')
        assert other.locator('#batch-files').evaluate('(n)=>n.files.length')==1
        other.locator('#batch-run').click()
        expect(other.locator('#status')).to_contain_text('缺少批量任务所需')
        other.locator('#batch-files').set_input_files([sources['research'],sources['math']])
        with other.expect_download(timeout=75000) as batch_download:
            other.locator('#batch-run').click()
        batch=json.loads(Path(batch_download.value.path()).read_bytes())
        assert batch['schema']=='rhmath-project-batch-result/1' and batch['failure'] is None
        assert [r['id'] for r in batch['records']]==batch_ids
        expect(other.locator('#status')).to_contain_text('批量已提交 2/2 项')
        other.locator('#batch-resume-file').set_input_files({'name':'complete.json','mimeType':'application/json','buffer':Path(batch_download.value.path()).read_bytes()})
        other.locator('#batch-resume').click()
        expect(other.locator('#status')).to_contain_text('只接受含已完成前缀')
        import hashlib
        for record in batch['records']:
            assert hashlib.sha256(record['recordJson'].encode()).hexdigest()==record['receipt']['recordSha256']

        expect(mathrow).to_contain_text('本机执行已返回')
        expect(researchrow).to_contain_text('本机执行已返回')
        print("真实浏览器批量执行、缺原件阻断、顺序及结果包指纹通过")
        # Transfer actual mathematical sample values into a downstream research task.
        sample={'name':'sample-task.json','mimeType':'application/json','buffer':json.dumps({'op':'sample','expression':'x^2','lower':'0','upper':'2','samples':3}).encode()}
        other.locator('#source-file').set_input_files(sample)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('sample-task.json')
        other.locator('#module').select_option('math')
        other.locator('#task-title').fill('采样交接测试')
        choice=other.locator('#inputs option').filter(has_text='sample-task.json').get_attribute('value')
        other.locator('#inputs').select_option(choice)
        other.locator('#add-task').click()
        sample_row=task_row(other, '采样交接测试')
        sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
        with other.expect_download(timeout=45000) as info:
            sample_row.get_by_role('button',name='直接执行并导出').click()
        sample_record=info.value.path()
        expect(sample_row).to_contain_text('本机执行已返回')
        sample_row.get_by_text('生成下游科研任务',exact=True).click()
        sample_row.get_by_label('交接源结果 JSON',exact=True).set_input_files({'name':'wrong.json','mimeType':'application/json','buffer':b'{}'})
        sample_row.get_by_role('button',name='生成交接任务并导出输入').click()
        expect(other.locator('#status')).to_contain_text('摘要不一致')
        sample_row.get_by_label('交接源结果 JSON',exact=True).set_input_files(str(sample_record))
        with other.expect_download(timeout=15000) as info:
            sample_row.get_by_role('button',name='生成交接任务并导出输入').click()
        derived_path=info.value.path()
        derived=json.loads(Path(derived_path).read_bytes())
        assert derived['csv']=='x,y\n0,0\n1,1\n2,4'
        downstream=task_row(other, '采样交接测试 · 描述统计')
        expect(downstream).to_contain_text('成果交接：')
        downstream.get_by_label('执行输入 JSON',exact=True).set_input_files(str(derived_path))
        with other.expect_download(timeout=45000) as info:
            downstream.get_by_role('button',name='直接执行并导出').click()
        stats=json.loads(Path(info.value.path()).read_bytes())['result']
        assert stats['kind']=='descriptive-statistics' and abs(stats['columns'][1]['mean']-5/3)<1e-12
        sample_row.get_by_role('button',name='移除复算摘要').click()
        expect(downstream).to_contain_text('上游成果已变化或缺失')
        expect(downstream.get_by_role('button',name='直接执行并导出')).to_have_count(0)
        print("真实数学采样→科研统计成果交接、原始记录核验及失效阻断通过")
        # Candidate plan import only selects tasks; version and project binding are mandatory.
        with other.expect_download(timeout=15000) as info:
            other.locator('#export').click()
        current_manifest=json.loads(Path(info.value.path()).read_bytes())
        sample_id=next(t['id'] for t in current_manifest['tasks'] if t['title']=='采样交接测试')
        proposal={'schema':'rhmath-project-batch-plan/1','projectId':current_manifest['id'],'revision':current_manifest['revision'],'taskIds':[sample_id]}
        other.locator('#batch-proposal').set_input_files({'name':'stale.json','mimeType':'application/json','buffer':json.dumps({**proposal,'revision':proposal['revision']+1}).encode()})
        other.locator('#batch-import-plan').click()
        expect(other.locator('#status')).to_contain_text('不属于当前项目版本')
        # A valid candidate in a stale tab must not be presented as current after another tab commits.
        page.locator('#refresh').click()
        expect(page.locator('#status')).to_contain_text('已重新读取本机项目')
        page.locator('#projects').select_option(current_manifest['id'])
        page.locator('#rename-title').fill('跨标签页候选计划回归')
        page.locator('#rename').click()
        expect(page.locator('#status')).to_contain_text('已保存本机项目版本')
        other.locator('#batch-proposal').set_input_files({'name':'stale-tab.json','mimeType':'application/json','buffer':json.dumps(proposal).encode()})
        other.locator('#batch-import-plan').click()
        expect(other.locator('#status')).to_contain_text('项目版本已变化，请重新选择候选计划')
        expect(other.locator('#batch-tasks')).to_have_values([])
        expect(other.locator('#batch-proposal')).to_have_value('')
        proposal['revision']+=1
        other.locator('#batch-proposal').set_input_files({'name':'candidate.json','mimeType':'application/json','buffer':json.dumps(proposal).encode()})
        other.locator('#batch-import-plan').click()
        expect(other.locator('#status')).to_contain_text('尚未执行')
        expect(other.locator('#batch-tasks')).to_have_values([sample_id])
        # Reject stale direct execution before starting any calculation Worker.
        page.locator('#refresh').click()
        expect(page.locator('#status')).to_contain_text('已重新读取本机项目')
        page.locator('#projects').select_option(current_manifest['id'])
        page.locator('#rename-title').fill('跨标签页直接执行门禁')
        page.locator('#rename').click()
        expect(page.locator('#status')).to_contain_text('已保存本机项目版本')
        other.evaluate("""()=>{window.rhmathOriginalWorker=window.Worker;window.rhmathUnexpectedWorkers=0;window.Worker=class extends window.rhmathOriginalWorker{constructor(...args){window.rhmathUnexpectedWorkers++;super(...args)}}}""")
        try:
            sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
            sample_row.get_by_role('button',name='直接执行并导出').click()
            expect(other.locator('#status')).to_contain_text('项目版本已变化，请重新选择任务与登记原件')
            expect(sample_row.get_by_label('执行输入 JSON',exact=True)).to_have_value('')
            assert other.evaluate('window.rhmathUnexpectedWorkers')==0
        finally:
            other.evaluate('()=>{window.Worker=window.rhmathOriginalWorker;delete window.rhmathOriginalWorker;delete window.rhmathUnexpectedWorkers}')
        # One authorization executes actual upstream, derived input and downstream.
        sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
        sample_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        sample_row.get_by_label('流水线下游分析',exact=True).select_option('math-samples-integrate')
        with other.expect_download(timeout=75000) as info:
            sample_row.get_by_role('button',name='执行两段流水线并导出').click()
        pipeline=json.loads(Path(info.value.path()).read_bytes())
        assert pipeline['schema']=='rhmath-project-pipeline-result/1' and pipeline['failure'] is None
        assert len(pipeline['records'])==2
        assert hashlib.sha256(pipeline['derived']['inputJson'].encode()).hexdigest()==pipeline['derived']['file']['sha256']
        assert json.loads(pipeline['derived']['inputJson'])['op']=='experimental_integral'
        integral=json.loads(pipeline['records'][1]['recordJson'])['result']
        assert integral['kind']=='experimental-trapezoid-integral' and integral['integral']==3
        expect(other.locator('#status')).to_contain_text('流水线已提交 2/2 项')
        auto_row=task_row(other, '采样交接测试 · 梯形积分')
        expect(auto_row).to_contain_text('本机执行已返回')
        print("真实浏览器数学采样→梯形积分两段流水线及派生输入摘要通过")
        # Additional fixed adapters use real bundled math/research Workers, not mocks.
        sample_row.get_by_label('执行输入 JSON',exact=True).set_input_files(sample)
        sample_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        sample_row.get_by_label('流水线下游分析',exact=True).select_option('math-samples-correlate')
        with other.expect_download(timeout=75000) as info:
            sample_row.get_by_role('button',name='执行两段流水线并导出').click()
        corr_bundle=json.loads(Path(info.value.path()).read_bytes())
        assert corr_bundle['failure'] is None and len(corr_bundle['records'])==2
        corr=json.loads(corr_bundle['records'][1]['recordJson'])['result']
        assert corr['kind']=='correlation-matrix' and abs(corr['matrix'][0][1]-(12/13)**.5)<1e-12
        clean_input={'name':'clean-integral.json','mimeType':'application/json','buffer':json.dumps({'op':'data_clean','csv':'x,y\n1,2\n1,2\n2,4\n3,6','delimiter':',','columns':['x','y'],'dropMissing':True,'dropDuplicates':True}).encode()}
        other.locator('#source-file').set_input_files(clean_input)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('clean-integral.json')
        other.locator('#module').select_option('research')
        other.locator('#task-title').fill('清洗积分测试')
        clean_hash=other.locator('#inputs option').filter(has_text='clean-integral.json').get_attribute('value')
        other.locator('#inputs').select_option(clean_hash)
        other.locator('#depends').select_option([])
        other.locator('#add-task').click()
        clean_row=task_row(other, '清洗积分测试')
        clean_row.get_by_label('执行输入 JSON',exact=True).set_input_files(clean_input)
        clean_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        clean_row.get_by_label('流水线下游分析',exact=True).select_option('research-clean-integrate')
        clean_row.get_by_label('流水线数值列',exact=True).fill('x,y')
        with other.expect_download(timeout=75000) as info:
            clean_row.get_by_role('button',name='执行两段流水线并导出').click()
        clean_bundle=json.loads(Path(info.value.path()).read_bytes())
        assert clean_bundle['failure'] is None and len(clean_bundle['records'])==2
        clean_result=json.loads(clean_bundle['records'][1]['recordJson'])['result']
        assert clean_result['kind']=='experimental-trapezoid-integral' and clean_result['integral']==8
        assert hashlib.sha256(clean_bundle['derived']['inputJson'].encode()).hexdigest()==clean_bundle['derived']['file']['sha256']
        print("真实数学采样相关与清洗数据积分流水线通过")
        # Extract an earlier result after unrelated project edits, without rerunning it.
        historical=clean_bundle
        source_record=historical['records'][0]
        original=source_record['recordJson'].encode()
        other.locator('#result-task').select_option(source_record['id'])
        other.locator('#result-bundle').set_input_files({'name':'tampered-extract.json','mimeType':'application/json','buffer':json.dumps({**historical,'records':[{**source_record,'recordJson':source_record['recordJson']+' '},historical['records'][1]]}).encode()})
        other.locator('#result-extract').click()
        expect(other.locator('#status')).to_contain_text('所选原始记录摘要不一致')
        other.locator('#rename-title').fill('成果复用测试')
        other.locator('#rename').click()
        expect(other.locator('#project-title')).to_have_text('成果复用测试')
        other.locator('#result-task').select_option(source_record['id'])
        other.locator('#result-bundle').set_input_files({'name':'prior-pipeline.json','mimeType':'application/json','buffer':json.dumps(historical).encode()})
        with other.expect_download(timeout=15000) as info:
            other.locator('#result-extract').click()
        assert Path(info.value.path()).read_bytes()==original
        expect(other.locator('#status')).to_contain_text('未重跑、未导入回执')
        print("真实历史成果包单项原始记录提取与篡改拒绝通过")
        # Collect independently downloaded current results from two different Workers.
        archive_rows=[corr_bundle['records'][0],*clean_bundle['records']]
        archive_ids=[r['id'] for r in archive_rows]
        archive_files=[{'name':f'archive-{i}.json','mimeType':'application/json','buffer':r['recordJson'].encode()} for i,r in enumerate(archive_rows)]
        other.locator('#evidence-tasks').select_option(archive_ids)
        other.locator('#evidence-files').set_input_files([{**archive_files[0],'buffer':archive_files[0]['buffer']+b' '},*archive_files[1:]])
        other.locator('#evidence-export').click()
        expect(other.locator('#status')).to_contain_text('原始记录摘要不匹配')
        other.locator('#evidence-files').set_input_files(archive_files[::-1])
        with other.expect_download(timeout=15000) as info:
            other.locator('#evidence-export').click()
        archive_path=info.value.path()
        archive=json.loads(Path(archive_path).read_bytes())
        assert archive['schema']=='rhmath-project-evidence/1' and archive['records']==archive_rows
        expect(other.locator('#status')).to_contain_text('3 项统一归档记录')
        other.locator('#result-task').select_option(archive_ids[0])
        other.locator('#result-bundle').set_input_files(str(archive_path))
        with other.expect_download(timeout=15000) as info:
            other.locator('#result-extract').click()
        assert Path(info.value.path()).read_bytes()==archive_files[0]['buffer']
        other.locator('#result-bundle').set_input_files({'name':'altered-other-record.json','mimeType':'application/json','buffer':json.dumps({**archive,'records':[archive_rows[0],{**archive_rows[1],'recordJson':archive_rows[1]['recordJson']+' '},archive_rows[2]]}).encode()})
        other.locator('#result-verify-all').click()
        expect(other.locator('#status')).to_contain_text('所选原始记录摘要不一致')
        other.locator('#result-bundle').set_input_files(str(archive_path))
        before_revision=other.locator('#revision').inner_text()
        other.locator('#result-verify-all').click()
        expect(other.locator('#status')).to_contain_text('包内全部 3 项记录与当前本机回执一致')
        expect(other.locator('#revision')).to_have_text(before_revision)
        other.locator('#result-bundle').set_input_files({'name':'historical-pipeline.json','mimeType':'application/json','buffer':json.dumps(historical).encode()})
        other.locator('#result-verify-all').click()
        expect(other.locator('#status')).to_contain_text('包内全部 2 项记录与当前本机回执一致')
        expect(other.locator('#revision')).to_have_text(before_revision)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as info:
            other.locator('#publication-export').click()
        assert info.value.suggested_filename.endswith('.txt')
        reference_path=info.value.path()
        reference=json.loads(Path(reference_path).read_bytes())
        assert reference['schema']=='rhmath-project-publication-reference/1'
        assert [r['taskId'] for r in reference['records']]==[archive_ids[0],archive_ids[2]]
        assert [r['result'] for r in reference['records']]==[json.loads(archive_rows[i]['recordJson'])['result'] for i in (0,2)]
        assert all('input' not in r and 'recordJson' not in r for r in reference['records'])
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('未重新计算、未上传或调用模型')
        other.locator('#result-bundle').set_input_files(str(archive_path))
        tampered=json.loads(Path(reference_path).read_bytes())
        tampered['records'][0]['result']={'fabricated':True}
        other.locator('#publication-reference').set_input_files({'name':'tampered.txt','mimeType':'text/plain','buffer':json.dumps(tampered).encode()})
        other.locator('#publication-verify').click()
        expect(other.locator('#status')).to_contain_text('出版参考内容与当前回执及原始成果包不一致')
        other.locator('#publication-reference').set_input_files(str(reference_path))
        other.locator('#publication-verify').click()
        expect(other.locator('#status')).to_contain_text('出版参考 2 项结果与当前回执及原始成果包一致')
        expect(other.locator('#status')).to_contain_text(hashlib.sha256(Path(reference_path).read_bytes()).hexdigest())
        expect(other.locator('#revision')).to_have_text(before_revision)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as report_info:
            other.locator('#publication-report').click()
        assert report_info.value.suggested_filename.endswith('.html')
        report_raw=Path(report_info.value.path()).read_text(encoding='utf-8')
        # Load the actual downloaded report in an isolated browser context.
        report_context=browser.new_context(service_workers='block')
        attempted=[]
        report_context.route('**/*',lambda route:(attempted.append(route.request.url),route.abort()))
        try:
            report_page=report_context.new_page()
            report_page.set_content(report_raw,wait_until='load')
            expect(report_page.locator('h1')).to_have_text('RHMath 科研成果报告')
            expect(report_page.locator('#reference-digest')).to_have_text(hashlib.sha256(Path(reference_path).read_bytes()).hexdigest())
            assert [json.loads(x) for x in report_page.locator('pre.result').all_text_contents()]==[r['result'] for r in reference['records']]
            assert report_page.locator('script,iframe,img,link,form').count()==0
            expect(report_page.locator('#scope')).to_contain_text('不独立认证来源、数学正确性')
            pdf=report_page.pdf(prefer_css_page_size=True,print_background=True)
            assert pdf.startswith(b'%PDF-') and len(pdf)>1000
            import subprocess
            extracted=subprocess.run(['pdftotext','-layout','-','-'],input=pdf,stdout=subprocess.PIPE,check=True).stdout.decode('utf-8')
            assert 'RHMath' in extracted and 'experimental-trapezoid-integral' in extracted
            assert not attempted,attempted
        finally:
            report_context.close()
        expect(other.locator('#revision')).to_have_text(before_revision)
        print('PASS: actual verified research report HTML, unchanged results, offline browser PDF and extracted text',flush=True)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as tex_info:
            other.locator('#publication-tex').click()
        assert tex_info.value.suggested_filename.endswith('.tex')
        tex_raw=Path(tex_info.value.path()).read_text(encoding='utf-8')
        assert '\\documentclass[UTF8,fontset=fandol,a4paper,11pt]{ctexart}' in tex_raw
        assert tex_raw.count('\\end{document}')==1
        # Decode generated safe character tokens and optional break points to
        # compare each complete literal JSON result, without executing TeX.
        import re
        bodies=re.findall(r'\\parskip=0pt\n(.*?)\n}',tex_raw,re.S)
        decoded=[]
        for body in bodies:
            lines=[]
            for line in body.splitlines():
                assert line.startswith('\\noindent ') and line.endswith('\\par')
                content=line[len('\\noindent '):-len('\\par')].replace('\\allowbreak{}','')
                lines.append(re.sub(r'\\char([0-9]+)\\relax\{\}',lambda m:chr(int(m[1])),content))
            decoded.append(json.loads('\n'.join(lines)))
        assert decoded==[r['result'] for r in reference['records']]
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('未编译、未重新计算、未上传或调用模型')
        print('PASS: actual editable research TeX download, reversible complete JSON and unchanged project',flush=True)
        import zipfile
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=15000) as tex_zip_info:
            other.locator('#publication-tex-zip').click()
        assert tex_zip_info.value.suggested_filename.endswith('.zip')
        with zipfile.ZipFile(tex_zip_info.value.path()) as z:
            assert z.testzip() is None and set(z.namelist())=={'main.tex','rhmath-project.json'}
            assert z.read('main.tex')==Path(tex_info.value.path()).read_bytes()
            profile=json.loads(z.read('rhmath-project.json'))
            assert profile=={'format':'rhmath-latex-project','version':1,'main':'main.tex','mode':'tex','engine':'xelatex','template':'paper','advanced':{'collection':'extra','biber':False,'bibtex':False,'index':False,'scope':'project'}}
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('工程原件和配置重读通过')
        expect(other.locator('#status')).to_contain_text('未编译、未重新计算、未上传或调用模型')
        print('PASS: actual research XeLaTeX project ZIP, exact report bytes and portable profile',flush=True)
        import xml.etree.ElementTree as ET
        W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
        S='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
        office_downloads={}
        for target in ('docx','xlsx'):
            other.locator('#result-bundle').set_input_files(str(archive_path))
            other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
            other.locator('#publication-office-format').select_option(target)
            with other.expect_download(timeout=20000) as office_info:
                other.locator('#publication-office').click()
            assert office_info.value.suggested_filename.endswith('.'+target)
            office_downloads[target]=office_info.value
            with zipfile.ZipFile(office_info.value.path()) as z:
                assert z.testzip() is None
                assert not any('vbaProject' in name for name in z.namelist())
                for name in z.namelist():
                    if name.endswith('.rels'):
                        assert all(x.get('TargetMode')!='External' for x in ET.fromstring(z.read(name)))
                if target=='docx':
                    tree=ET.fromstring(z.read('word/document.xml'))
                    paragraphs=[''.join(p.itertext()) for p in tree.findall('.//{'+W+'}p')]
                    groups=[]
                    for line in paragraphs:
                        if line.startswith('结果 '):groups.append([])
                        if line.startswith('JSON '):groups[-1].append(line.split(': ',1)[1])
                    assert [json.loads(''.join(g)) for g in groups]==[r['result'] for r in reference['records']]
                    assert hashlib.sha256(Path(reference_path).read_bytes()).hexdigest() in ''.join(paragraphs)
                else:
                    rows_by_task={}
                    for name in sorted(n for n in z.namelist() if re.fullmatch(r'xl/worksheets/sheet[0-9]+\.xml',n)):
                        tree=ET.fromstring(z.read(name))
                        assert not tree.findall('.//{'+S+'}f')
                        if name.endswith('sheet1.xml'):
                            assert hashlib.sha256(Path(reference_path).read_bytes()).hexdigest() in ''.join(tree.itertext())
                            continue
                        for row in tree.findall('.//{'+S+'}row')[1:]:
                            task,seq,chunk=[''.join(c.itertext()) for c in row]
                            group=rows_by_task.setdefault(task,[])
                            assert int(seq)==len(group)+1 and chunk.startswith('JSON: ')
                            group.append(chunk[6:])
                    assert [(task,json.loads(''.join(g))) for task,g in rows_by_task.items()]==[(r['taskId'],r['result']) for r in reference['records']]
            expect(other.locator('#status')).to_contain_text('OOXML结构及包重读通过')
            expect(other.locator('#revision')).to_have_text(before_revision)
        print('PASS: actual Word and Excel downloads; OOXML roundtrip, original results, no formulas or external relationships',flush=True)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        other.locator('#publication-office-format').select_option('pptx')
        with other.expect_download(timeout=20000) as presentation_info:
            other.locator('#publication-office').click()
        assert presentation_info.value.suggested_filename.endswith('.pptx')
        A='{http://schemas.openxmlformats.org/drawingml/2006/main}'
        with zipfile.ZipFile(presentation_info.value.path()) as z:
            assert z.testzip() is None
            assert not any('vbaproject' in name.lower() or name.startswith('ppt/embeddings/') for name in z.namelist())
            for name in z.namelist():
                if name.endswith('.rels'):
                    assert all(x.get('TargetMode')!='External' for x in ET.fromstring(z.read(name)))
            slides=sorted(n for n in z.namelist() if re.fullmatch(r'ppt/slides/slide[0-9]+\.xml',n))
            assert len(slides)==len(reference['records'])+2
            texts=['\n'.join(t.text or '' for t in ET.fromstring(z.read(n)).iter(A+'t')) for n in slides]
            assert '不含结果正文' in texts[0]
            digest=hashlib.sha256(Path(reference_path).read_bytes()).hexdigest()
            assert digest[:32] in texts[1] and digest[32:] in texts[1]
            for slide,r in zip(texts[2:],reference['records']):
                assert r['taskId'] in slide and r['recordSha256'][:32] in slide and r['recordSha256'][32:] in slide
            assert 'experimental-trapezoid-integral' not in '\n'.join(texts)
        expect(other.locator('#status')).to_contain_text('成果汇报索引（不含结果正文）')
        expect(other.locator('#revision')).to_have_text(before_revision)
        print('PASS: actual PowerPoint source index download and digest, no result body or external relationships',flush=True)
        # Preserve independently verified individual downloads before the
        # newer unified-package checks. A failure there must not erase the
        # inputs of the independent native Office / XeLaTeX / AI diagnostics.
        output=os.environ.get('RHMATH_PUBLICATION_REFERENCE_OUTPUT')
        if output:
            target=Path(output)
            assert target.is_absolute() and not target.exists()
            target.mkdir(mode=0o700)
            # Preserve the verified actual download, not a regenerated fixture.
            destination=target/'rhmath-publication-reference-fixture.txt'
            info.value.save_as(str(destination))
            assert destination.read_bytes()==Path(reference_path).read_bytes()
            digest=hashlib.sha256(destination.read_bytes()).hexdigest()
            (target/'sha256.txt').write_text(digest+'\n',encoding='ascii')
            # Preserve the actual user-facing downloads for independent native clients.
            for name, download in [('research-report.tex',tex_info.value),('research-report.zip',tex_zip_info.value),('research-report.pptx',presentation_info.value)]:
                artifact=target/name
                download.save_as(str(artifact))
                assert artifact.read_bytes()==Path(download.path()).read_bytes()
                (target/(artifact.suffix[1:]+'-sha256.txt')).write_text(hashlib.sha256(artifact.read_bytes()).hexdigest()+'\n',encoding='ascii')
            for fmt, download in office_downloads.items():
                office_path=target/('research-report.'+fmt)
                download.save_as(str(office_path))
                assert office_path.read_bytes()==Path(download.path()).read_bytes()
                (target/(fmt+'-sha256.txt')).write_text(hashlib.sha256(office_path.read_bytes()).hexdigest()+'\n',encoding='ascii')
            print('PASS: actual project browser reference exported',digest,flush=True)
        # One-click publication must preserve one common reference and each
        # delivered file's exact digest, not merely produce a ZIP-shaped file.
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-tasks').select_option([archive_ids[2],archive_ids[0]])
        with other.expect_download(timeout=30000) as delivery_info:
            other.locator('#publication-bundle').click()
        assert delivery_info.value.suggested_filename.startswith('rhmath-publication-bundle-')
        with zipfile.ZipFile(delivery_info.value.path()) as z:
            names={'reference.txt','report.html','report.tex','latex-project.zip','report.docx','report.xlsx','source-index.pptx','delivery.json'}
            assert len(z.infolist())==len(names) and set(z.namelist())==names and z.testzip() is None
            assert z.read('reference.txt')==Path(reference_path).read_bytes()
            assert z.read('report.html')==Path(report_info.value.path()).read_bytes()
            assert z.read('report.tex')==Path(tex_info.value.path()).read_bytes()
            manifest=json.loads(z.read('delivery.json'))
            assert manifest['schema']=='rhmath-research-publication-bundle/1'
            assert manifest['projectId']==reference['projectId'] and manifest['projectRevision']==reference['projectRevision']
            assert manifest['referenceSha256']==hashlib.sha256(z.read('reference.txt')).hexdigest()
            assert manifest['selectedTasks']==[r['taskId'] for r in reference['records']]
            assert len(manifest['files'])==7 and {r['name'] for r in manifest['files']}==names-{'delivery.json'}
            for row in manifest['files']:
                raw=z.read(row['name'])
                assert row['bytes']==len(raw) and row['sha256']==hashlib.sha256(raw).hexdigest()
            import io
            with zipfile.ZipFile(io.BytesIO(z.read('latex-project.zip'))) as inner:
                assert inner.testzip() is None and set(inner.namelist())=={'main.tex','rhmath-project.json'}
                assert inner.read('main.tex')==z.read('report.tex')
                assert json.loads(inner.read('rhmath-project.json'))==profile
            for name in ('report.docx','report.xlsx','source-index.pptx'):
                with zipfile.ZipFile(io.BytesIO(z.read(name))) as inner:
                    assert inner.testzip() is None
                    for part in inner.namelist():
                        if part.endswith('.rels'):
                            assert all(x.get('TargetMode')!='External' for x in ET.fromstring(inner.read(part)))
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#status')).to_contain_text('全部7项文件及摘要清单重读通过')
        print('PASS: actual unified research publication bundle, common reference and all seven file digests',flush=True)
        # Export refreshes project context; explicitly select both actual files again.
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-bundle-file').set_input_files(str(delivery_info.value.path()))
        other.locator('#publication-bundle-verify').click()
        expect(other.locator('#status')).to_contain_text('统一出版包 7 项文件反向核验通过',timeout=30000)
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#result-bundle')).to_have_value('')
        expect(other.locator('#publication-bundle-file')).to_have_value('')
        with zipfile.ZipFile(delivery_info.value.path()) as z:
            actual={name:z.read(name) for name in z.namelist()}
        def delivery_variant(name, payload, rehash):
            files={**actual,name:payload}
            if rehash:
                manifest=json.loads(files['delivery.json'])
                for row in manifest['files']:
                    if row['name']==name:
                        row['bytes']=len(payload)
                        row['sha256']=hashlib.sha256(payload).hexdigest()
                files['delivery.json']=json.dumps(manifest).encode()
            out=io.BytesIO()
            with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_STORED) as z:
                for n,b in files.items():
                    z.writestr(n,b)
            return {'name':'tampered-delivery.zip','mimeType':'application/zip','buffer':out.getvalue()}
        for name,payload,rehash,error in [
            ('report.html',actual['report.html']+b' ',False,'科研出版文件摘要不一致'),
            ('report.html',actual['report.html']+b' ',True,'HTML 或 TeX 与当前格式化结果不一致'),
            ('report.docx',actual['report.xlsx'],True,'Office 内容与当前生成器不一致'),
        ]:
            other.locator('#result-bundle').set_input_files(str(archive_path))
            other.locator('#publication-bundle-file').set_input_files(delivery_variant(name,payload,rehash))
            other.locator('#publication-bundle-verify').click()
            expect(other.locator('#status')).to_contain_text(error,timeout=30000)
            expect(other.locator('#revision')).to_have_text(before_revision)
        current_id=other.locator('#projects').input_value()
        alternative=next(v for v in other.locator('#projects option').evaluate_all('(nodes)=>nodes.map(n=>n.value)') if v!=current_id)
        other.locator('#result-bundle').set_input_files(str(archive_path))
        other.locator('#publication-bundle-file').set_input_files(str(delivery_info.value.path()))
        other.locator('#projects').select_option(alternative)
        expect(other.locator('#result-bundle')).to_have_value('')
        expect(other.locator('#publication-bundle-file')).to_have_value('')
        other.locator('#projects').select_option(current_id)
        expect(other.locator('#revision')).to_have_text(before_revision)
        expect(other.locator('#publication-bundle-file')).to_have_value('')
        print('PASS: actual unified delivery reverse verification, rehashed tamper rejection and project selection isolation',flush=True)
        print("真实科研成果出版TXT导出、反向回执核验及篡改拒绝通过")
        # Actual descending-x data passes cleaning but the integration Worker rejects it.
        bad_integral={'name':'descending-integral.json','mimeType':'application/json','buffer':json.dumps({'op':'data_clean','csv':'x,y\n3,6\n2,4\n1,2','delimiter':',','columns':['x','y'],'dropMissing':True,'dropDuplicates':True}).encode()}
        other.locator('#source-file').set_input_files(bad_integral)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('descending-integral.json')
        other.locator('#module').select_option('research')
        other.locator('#task-title').fill('积分失败恢复测试')
        bad_hash=other.locator('#inputs option').filter(has_text='descending-integral.json').get_attribute('value')
        other.locator('#inputs').select_option(bad_hash)
        other.locator('#depends').select_option([])
        other.locator('#add-task').click()
        bad_row=task_row(other, '积分失败恢复测试')
        bad_row.get_by_label('执行输入 JSON',exact=True).set_input_files(bad_integral)
        bad_row.get_by_text('一键执行并交接科研分析',exact=True).click()
        bad_row.get_by_label('流水线下游分析',exact=True).select_option('research-clean-integrate')
        bad_row.get_by_label('流水线数值列',exact=True).fill('x,y')
        with other.expect_download(timeout=75000) as info:
            bad_row.get_by_role('button',name='执行两段流水线并导出').click()
        failed_path=info.value.path()
        failed_pipeline=json.loads(Path(failed_path).read_bytes())
        assert failed_pipeline['failure']['stage']=='downstream' and len(failed_pipeline['records'])==1
        assert '严格递增' in failed_pipeline['failure']['reason']
        other.locator('#pipeline-resume-file').set_input_files({'name':'tampered.json','mimeType':'application/json','buffer':json.dumps({**failed_pipeline,'derived':{**failed_pipeline['derived'],'inputJson':failed_pipeline['derived']['inputJson']+' '}}).encode()})
        other.locator('#pipeline-resume').click()
        expect(other.locator('#status')).to_contain_text('派生输入摘要不一致')
        other.locator('#pipeline-resume-file').set_input_files(str(failed_path))
        with other.expect_download(timeout=15000) as info:
            other.locator('#pipeline-resume').click()
        restored=Path(info.value.path()).read_bytes()
        assert restored==failed_pipeline['derived']['inputJson'].encode()
        expect(other.locator('#batch-tasks')).to_have_values([failed_pipeline['derived']['taskId']])
        expect(other.locator('#status')).to_contain_text('尚未重跑')
        expect(bad_row).to_contain_text('本机执行已返回')
        expect(task_row(other, '积分失败恢复测试 · 梯形积分')).not_to_contain_text('本机执行已返回')
        print("真实下游积分失败、派生输入摘要拒绝及原件恢复通过")
        # A real Worker failure after one committed task yields a recoverable prefix.
        invalid={'name':'invalid-engine-task.json','mimeType':'application/json','buffer':json.dumps({'op':'rhmath-fixture-unsupported'}).encode()}
        other.locator('#source-file').set_input_files(invalid)
        other.locator('#add-file').click()
        expect(other.locator('#files')).to_contain_text('invalid-engine-task.json')
        other.locator('#module').select_option('math')
        other.locator('#task-title').fill('执行失败续接测试')
        invalid_hash=other.locator('#inputs option').filter(has_text='invalid-engine-task.json').get_attribute('value')
        other.locator('#inputs').select_option(invalid_hash)
        other.locator('#depends').select_option(batch_ids[0])
        other.locator('#add-task').click()
        invalid_id=other.locator('#batch-tasks option').filter(has_text='执行失败续接测试').get_attribute('value')
        other.locator('#batch-tasks').select_option([batch_ids[0],invalid_id])
        other.locator('#batch-files').set_input_files([sources['math'],invalid])
        with other.expect_download(timeout=75000) as info:
            other.locator('#batch-run').click()
        partial_path=info.value.path()
        partial=json.loads(Path(partial_path).read_bytes())
        assert [r['id'] for r in partial['records']]==[batch_ids[0]]
        assert partial['failure']['id']==invalid_id
        expect(other.locator('#status')).to_contain_text('批量已提交 1/2 项')
        other.locator('#batch-resume-file').set_input_files(str(partial_path))
        other.locator('#batch-resume').click()
        expect(other.locator('#status')).to_contain_text('仅选择 1 项剩余任务')
        expect(other.locator('#batch-tasks')).to_have_values([invalid_id])
        expect(other.locator('#batch-preview')).to_contain_text('执行失败续接测试')
        # No automatic retry of a failing task, and no imported receipt.
        expect(task_row(other, '执行失败续接测试')).not_to_contain_text('本机执行已返回')
        print("真实 Worker 失败前缀导出、同版本续接、仅选择剩余任务通过")
        browser.close()
        print("真实 IndexedDB 保存、文件摘要、任务导航、跨标签页陈旧版本拒绝与导入导出通过")
finally:
    server.shutdown()
    server.server_close()
