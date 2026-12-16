"""Browser acceptance of the actual bundled exam UI with strictly mocked services."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import base64
import hashlib
import os
import threading
import zipfile
from io import BytesIO
from playwright.sync_api import sync_playwright, expect

ROOT=Path('dist-rh-latex').resolve()
assert (ROOT/'exam-ai/index.html').is_file()
assert (ROOT/'static/latex/ai-exam.js').is_file()
csp=next(l.strip().split(': ',1)[1] for l in (ROOT/'_headers').read_text().split('/exam-ai/*',1)[1].splitlines() if l.strip().startswith('Content-Security-Policy:'))
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        if self.path.startswith('/exam-ai/'):
            self.send_header('Content-Security-Policy',csp)
        super().end_headers()
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT)))
thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
origin='http://127.0.0.1:'+str(server.server_port)
MAIN='https://fixture.example/v1/chat/completions'
REVIEW='https://review.example/v1/chat/completions'
SOURCE='https://source.example/lesson.vtt'
calls=[]
def response(body,model='fixture-model'):
    return {'model':model,'choices':[{'finish_reason':'stop','message':{'content':json.dumps(body,ensure_ascii=False) if not isinstance(body,str) else body}}]}
def draft(n):
    return {'title':'模拟卷'+str(n),'summary':{'overview':'根据实际字幕总结','keyPoints':['分数运算'],'limitations':[]},'questions':[{'kind':'single','points':10,'difficulty':4,'topic':'分数','stem':('A题' if n==1 else 'B题')+'：计算 $\\frac{1}{2}$','options':['二分之一','三分之一','四分之一','五分之一'],'answer':'A','explanation':'参考解析','rubric':[{'points':10,'criterion':'正确选择'}],'sources':['S1']}]}
counter={'drafts':0,'bank':0}
def route_all(route):
    req=route.request
    url=req.url
    if url==origin+'/api/exam/generate':
        counter['bank']+=1
        assert req.method=='POST'
        route.fulfill(status=503,content_type='application/json',body='{"ok":false,"error":"fixture unavailable"}');return
    if url.startswith(origin+'/'):
        route.continue_();return
    if url not in (MAIN,REVIEW,SOURCE):
        route.abort();raise AssertionError('Unexpected external URL: '+url)
    cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type,authorization','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
    if req.method=='OPTIONS':
        route.fulfill(status=204,headers=cors);return
    if url==SOURCE:
        assert req.method=='GET' and not req.headers.get('authorization') and not req.headers.get('cookie')
        route.fulfill(status=200,headers=cors,content_type='text/vtt',body='WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n分数运算\n');return
    assert req.method=='POST'
    data=req.post_data_json
    msgs=data['messages'];calls.append((url,msgs))
    if url==REVIEW:
        assert '参考解析' not in json.dumps(msgs,ensure_ascii=False)
        assert '分数运算' not in json.dumps(msgs,ensure_ascii=False)
        assert '正确选择' not in json.dumps(msgs,ensure_ascii=False)
        result=response({'items':[{'number':1,'answer':'A','status':'solved','note':'独立计算'}]},'fixture-review')
    elif isinstance(msgs[-1]['content'],str) and msgs[-1]['content'].startswith('RH') and len(msgs[-1]['content'])<32:
        result=response(msgs[-1]['content'])
    else:
        counter['drafts']+=1
        assert '分数运算' in json.dumps(msgs,ensure_ascii=False)
        result=response(draft(counter['drafts']))
    route.fulfill(status=200,headers=cors,content_type='application/json',body=json.dumps(result,ensure_ascii=False))
def downloaded(page,selector):
    with page.expect_download(timeout=15000) as info:
        page.locator(selector).click()
    return info.value.suggested_filename,Path(info.value.path()).read_bytes()
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,accept_downloads=True)
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',route_all)
        page.goto(origin+'/exam-ai/',wait_until='networkidle')
        page.locator('#provider').select_option('custom')
        page.locator('#endpoint').fill(MAIN);page.locator('#model').fill('fixture-main');page.locator('#key').fill('fixture-secret')
        # Same-origin profile transfer: actual two workbenches, no credentials or request on save/load.
        page.on('dialog',lambda d:d.accept())
        assert page.locator('#provider option').count()==14
        page.locator('#profile-save').click()
        expect(page.locator('#profile-status')).to_contain_text('已保存非密钥配置')
        raw=page.evaluate("localStorage.getItem('rhmath-model-profile-v1')")
        assert json.loads(raw)=={'protocol':'openai','endpoint':MAIN,'model':'fixture-main'} and 'fixture-secret' not in raw
        publication=context.new_page()
        publication.on('dialog',lambda d:d.accept())
        publication.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
        publication.goto(origin+'/latex.html',wait_until='domcontentloaded')
        expect(publication.locator('#aiProvider option')).to_have_count(14,timeout=30000)
        publication.locator('#aiKey').fill('old-publication-secret')
        publication.locator('#aiProfileLoad').click()
        expect(publication.locator('#aiProfileStatus')).to_contain_text('已载入')
        expect(publication.locator('#aiEndpoint')).to_have_value(MAIN)
        expect(publication.locator('#aiModel')).to_have_value('fixture-main')
        expect(publication.locator('#aiKey')).to_have_value('')
        expect(publication.locator('#aiVisionCapability')).to_have_value('unknown')
        # Open the actual advanced settings disclosure before manipulating its select.
        publication.locator('#aiSettings > summary').click()
        expect(publication.locator('#aiVisionCapability')).to_be_visible()
        publication.locator('#aiVisionCapability').select_option('yes')
        publication.locator('#aiModel').fill('fixture-return')
        expect(publication.locator('#aiVisionCapability')).to_have_value('unknown')
        publication.locator('#aiProfileSave').click()
        expect(publication.locator('#aiProfileStatus')).to_contain_text('已保存非密钥配置')
        publication.close()
        page.locator('#profile-load').click()
        expect(page.locator('#profile-status')).to_contain_text('已载入')
        expect(page.locator('#model')).to_have_value('fixture-return')
        expect(page.locator('#key')).to_have_value('')
        expect(page.locator('#consent')).not_to_be_checked()
        assert len(calls)==0
        page.locator('#profile-clear').click()
        assert page.evaluate("localStorage.getItem('rhmath-model-profile-v1')") is None
        page.locator('#model').fill('fixture-main');page.locator('#key').fill('fixture-secret')
        page.locator('#vision').check();page.locator('#probe-consent').check();page.locator('#consent').check()
        page.locator('#model').fill('fixture-changed')
        for field in ('vision','probe-consent','consent'):
            expect(page.locator('#'+field)).not_to_be_checked()
        page.locator('#probe').click()
        expect(page.locator('#status')).to_contain_text('请确认最多两次测试费用')
        assert len(calls)==0
        page.locator('#model').fill('fixture-main')
        page.locator('#probe-consent').check();page.locator('#probe-vision').check()
        expect(page.locator('#probe-consent')).not_to_be_checked()
        page.locator('#probe-vision').uncheck()
        page.locator('#probe-consent').check();page.locator('#probe').click()
        expect(page.locator('#capability')).to_contain_text('文本通过',timeout=15000)
        assert len(calls)==1
        page.locator('#link').fill(SOURCE);page.locator('#fetch-link').check()
        expect(page.locator('#link-kind')).to_contain_text('字幕文件')
        page.locator('#groups .kind').select_option('single');page.locator('#groups .count').fill('1')
        page.locator('#groups .topic').fill('分数')
        page.locator('#groups .row-low').fill('4');page.locator('#groups .row-high').fill('4')
        name,template=downloaded(page,'#blueprint-export');assert name=='exam-blueprint.json' and b'fixture-secret' not in template
        page.locator('#groups .topic').fill('错误考点')
        page.locator('#blueprint-import').set_input_files({'name':'template.json','mimeType':'application/json','buffer':template})
        expect(page.locator('#groups .topic')).to_have_value('分数')
        page.locator('#review').check();page.locator('#review-separate').check()
        page.locator('#r-endpoint').fill(REVIEW);page.locator('#r-model').fill('fixture-review');page.locator('#r-key').fill('fixture-review-secret')
        # Reject malformed timestamps before any model request, then accept a local UTF-16 subtitle.
        before_subtitle_calls=len(calls)
        page.locator('#files').set_input_files({'name':'broken.srt','mimeType':'application/x-subrip','buffer':b'1\n00:00:03,000 --> 00:00:01,000\ninvalid'})
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#status')).to_contain_text('字幕结束时间必须晚于开始时间',timeout=15000)
        assert len(calls)==before_subtitle_calls
        expect(page.locator('#generate')).to_be_enabled()
        page.locator('#files').set_input_files({'name':'lecture.srt','mimeType':'application/x-subrip','buffer':'1\n00:00:01,000 --> 00:00:02,000\n分数运算'.encode('utf-16')})
        page.locator('#pair').check();page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#edition')).to_be_visible(timeout=20000)
        expect(page.locator('#generate')).to_be_enabled(timeout=20000)
        assert counter['drafts']==2 and len([x for x in calls if x[0]==REVIEW])==1
        assert 'lecture.srt' in json.dumps(calls,ensure_ascii=False)
        page.locator('#files').set_input_files([])
        expect(page.locator('#paper')).to_contain_text('A题');page.locator('#edition').select_option('B');expect(page.locator('#paper')).to_contain_text('B题')
        page.locator('#edition').select_option('A')
        expect(page.locator('#report')).to_contain_text('逐行结构匹配')
        name,raw=downloaded(page,'#answer-sheet');assert name=='answer-sheet.docx'
        with zipfile.ZipFile(BytesIO(raw)) as z:
            xml=z.read('word/document.xml').decode();assert '□ A' in xml and '参考解析' not in xml and 'A题' not in xml
        name,raw=downloaded(page,'#exam-word')
        assert name=='A-exam.docx'
        office_fixture=raw
        with zipfile.ZipFile(BytesIO(raw)) as z:
            xml=z.read('word/document.xml').decode()
            assert '<m:oMath' in xml and '参考解析' not in xml and 'fixture-secret' not in xml
        name,raw=downloaded(page,'#answer-tex');assert name=='A-answers.tex' and '评分（10分）' in raw.decode()
        page.locator('#practice-start').click();expect(page.locator('#practice')).to_be_visible()
        page.locator('#practice-questions input[value=B]').check();page.locator('#practice-submit').click()
        expect(page.locator('#practice-result')).to_contain_text('0 / 10')
        _,raw=downloaded(page,'#practice-download');report=json.loads(raw)
        assert report['earned']==0 and report['objectiveMax']==10 and len(report['wrong'])==1
        assert report['progress']['rounds']==1 and report['progress']['initialEarned']==0 and report['progress']['remaining']==1
        assert 'fixture-secret' not in raw.decode()
        requests_before_retry=len(calls)
        page.locator('#practice-retry').click()
        expect(page.locator('#practice')).to_be_visible()
        expect(page.locator('#practice-questions .question')).to_have_count(1)
        page.locator('#practice-questions input[value=A]').check()
        page.locator('#practice-submit').click()
        expect(page.locator('#practice-result')).to_contain_text('错题重练客观题 10 / 10')
        expect(page.locator('#practice-retry')).to_be_hidden()
        _,retry_raw=downloaded(page,'#practice-download')
        retry_report=json.loads(retry_raw)
        assert retry_report['earned']==10 and retry_report['pendingMax']==0 and not retry_report['wrong']
        progress=retry_report['progress']
        assert (progress['rounds'],progress['objectiveMax'],progress['initialEarned'],progress['latestEarned'],progress['recoveredPoints'],progress['remaining'])==(2,10,0,10,10,0)
        assert progress['items'][0]['attempts']==2
        expect(page.locator('#practice-result')).to_contain_text('原卷累计纠错：10 / 10 分')
        summary_name,summary_raw=downloaded(page,'#practice-summary')
        assert summary_name=='practice-learning-summary.json'
        learning=json.loads(summary_raw)
        assert learning['rounds']==2 and learning['latestEarned']==10 and learning['remaining']==0
        assert learning['topics'][0]['latestEarned']==10 and 'items' not in learning
        assert 'fixture-secret' not in summary_raw.decode() and '参考解析' not in summary_raw.decode()
        assert len(calls)==requests_before_retry
        expect(page.locator('#paper')).to_contain_text('A题')
        # A/B association explicitly detached before editing a single draft.
        # The persistent page dialog handler above already accepts this confirmation.
        page.locator('#detach-edition').click()
        expect(page.locator('#edition')).to_be_hidden()
        page.get_by_role('button',name='编辑AI题',exact=True).click()
        page.locator('#edit-stem').fill('修订题：计算 $\\frac{1}{2}$')
        page.locator('#edit-topic').fill('不匹配考点')
        page.locator('#edit-save').click()
        expect(page.locator('#status')).to_contain_text('编辑未应用')
        expect(page.locator('#paper')).to_contain_text('A题')
        page.locator('#edit-topic').fill('分数')
        page.locator('#edit-save').click()
        expect(page.locator('#paper')).to_contain_text('修订题')
        expect(page.locator('#report')).to_contain_text('旧模型审核作废')
        _,raw=downloaded(page,'#json');edited=json.loads(raw)
        assert edited['review'] is None and edited['statistics']['total']==10
        page.locator('#edit-undo').click()
        expect(page.locator('#paper')).to_contain_text('A题')
        _,raw=downloaded(page,'#json');restored=json.loads(raw)
        assert restored['review'][0]['status']=='pass'
        page.get_by_role('button',name='编辑AI题',exact=True).click()
        page.locator('#edit-stem').fill('修订题：计算 $\\frac{1}{2}$')
        page.locator('#edit-save').click()
        page.locator('#recheck-consent').check()
        page.locator('#review-again').click()
        expect(page.locator('#status')).to_contain_text('当前版本重新盲解完成',timeout=20000)
        _,raw=downloaded(page,'#json');rechecked=json.loads(raw)
        assert rechecked['review'][0]['status']=='pass'
        count=len(calls)
        page.locator('#groups .count').fill('2');page.locator('#groups .bank-count').fill('1');page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#status')).to_contain_text('正式题库未接通或题量不足',timeout=15000)
        assert len(calls)==count and counter['bank']==1
        expect(page.locator('#result')).to_be_hidden()
        # A real generated DOCX, uploaded with a generic mobile filename, uses the same extractor.
        page.locator('#groups .count').fill('1');page.locator('#groups .bank-count').fill('0')
        page.locator('#pair').uncheck();page.locator('#review').uncheck()
        page.locator('#link').fill('');page.locator('#fetch-link').uncheck()
        page.locator('#notes').fill('分数运算')
        unknown=BytesIO()
        with zipfile.ZipFile(unknown,'w') as z:z.writestr('readme.txt','ordinary zip')
        page.locator('#files').set_input_files({'name':'unknown.bin','mimeType':'application/octet-stream','buffer':unknown.getvalue()})
        before=len(calls)
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#status')).to_contain_text('无法确认普通 Office 文档类型',timeout=15000)
        expect(page.locator('#generate')).to_be_enabled()
        assert len(calls)==before
        # Tamper only the package declaration; the real document body remains unchanged.
        tampered=BytesIO()
        with zipfile.ZipFile(BytesIO(office_fixture)) as src,zipfile.ZipFile(tampered,'w') as dst:
            for part in src.namelist():
                data=src.read(part)
                if part=='[Content_Types].xml':
                    data=data.replace(b'wordprocessingml.document.main+xml',b'wordprocessingml.template.main+xml')
                dst.writestr(part,data)
        page.locator('#files').set_input_files({'name':'wrong.dat','mimeType':'application/octet-stream','buffer':tampered.getvalue()})
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#status')).to_contain_text('无法确认普通 Office 文档类型',timeout=15000)
        expect(page.locator('#generate')).to_be_enabled()
        assert len(calls)==before
        # Small actual OOXML ZIP fixtures with real XML parts and internal relationships.
        ct='http://schemas.openxmlformats.org/package/2006/content-types'
        pr='http://schemas.openxmlformats.org/package/2006/relationships'
        od='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
        ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
        pp='http://schemas.openxmlformats.org/presentationml/2006/main'
        aa='http://schemas.openxmlformats.org/drawingml/2006/main'
        def package(main,mime,parts,target=None,mode=''):
            out=BytesIO()
            with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED) as z:
                z.writestr('[Content_Types].xml',f'<Types xmlns="{ct}"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/{main}" ContentType="{mime}"/></Types>')
                z.writestr('_rels/.rels',f'<Relationships xmlns="{pr}"><Relationship Id="rId1" Type="{od}/officeDocument" Target="{target or main}" {mode}/></Relationships>')
                for key,value in parts.items():z.writestr(key,value)
            return out.getvalue()
        xm='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'
        pm='application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'
        xparts={
            'xl/workbook.xml':f'<workbook xmlns="{ss}" xmlns:r="{od}"><sheets><sheet name="统计资料" sheetId="1" r:id="rId1"/></sheets></workbook>',
            'xl/_rels/workbook.xml.rels':f'<Relationships xmlns="{pr}"><Relationship Id="rId1" Type="{od}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
            'xl/worksheets/sheet1.xml':f'<worksheet xmlns="{ss}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>RHMATH_XLSX_FIXTURE</t></is></c></row></sheetData></worksheet>'
        }
        pparts={
            'ppt/presentation.xml':f'<p:presentation xmlns:p="{pp}" xmlns:r="{od}"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
            'ppt/_rels/presentation.xml.rels':f'<Relationships xmlns="{pr}"><Relationship Id="rId1" Type="{od}/slide" Target="slides/slide1.xml"/></Relationships>',
            'ppt/slides/slide1.xml':f'<p:sld xmlns:p="{pp}" xmlns:a="{aa}"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>RHMATH_PPTX_FIXTURE</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
        }
        for bad in [
            package('xl/workbook.xml',xm,xparts,target='https://invalid.example/file',mode='TargetMode="External"'),
            package('xl/workbook.xml',xm,{**xparts,'xl/vbaProject.bin':b'fixture'}),
            package('xl/workbook.xml',xm,{**xparts,**pparts})
        ]:
            page.locator('#files').set_input_files({'name':'bad-office.bin','mimeType':'application/octet-stream','buffer':bad})
            page.locator('#consent').check();page.locator('#generate').click()
            expect(page.locator('#status')).to_contain_text('无法确认普通 Office 文档类型',timeout=15000)
            expect(page.locator('#generate')).to_be_enabled()
            assert len(calls)==before
        page.locator('#files').set_input_files([
            {'name':'mobile-upload','mimeType':'application/octet-stream','buffer':office_fixture},
            {'name':'spreadsheet.bin','mimeType':'application/octet-stream','buffer':package('xl/workbook.xml',xm,xparts)},
            {'name':'slides.dat','mimeType':'application/octet-stream','buffer':package('ppt/presentation.xml',pm,pparts)}
        ])
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#result')).to_be_visible(timeout=20000)
        expect(page.locator('#generate')).to_be_enabled()
        assert len(calls)==before+1
        sent=json.dumps(calls[-1][1],ensure_ascii=False)
        assert 'DOCX 正文与原生公式结构转录' in sent and 'mobile-upload' in sent
        assert 'RHMATH_XLSX_FIXTURE' in sent and 'RHMATH_PPTX_FIXTURE' in sent
        print('真实 DOCX 与结构化 XLSX/PPTX 通用文件名提取；普通ZIP、宏、外部主关系及混合包拒绝通过')
        # Real canvas-encoded pictures through the mobile filename resolver.
        images=page.evaluate("""() => {
          const c=document.createElement('canvas');c.width=160;c.height=80;
          const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,160,80);
          ctx.fillStyle='#111';ctx.font='24px sans-serif';ctx.fillText('x + 1 = 2',10,40);
          return ['image/png','image/jpeg','image/webp'].map(m=>c.toDataURL(m,0.9));
        }""")
        fixtures=[]
        for index,(mime,data) in enumerate(zip(('image/png','image/jpeg','image/webp'),images)):
            assert data.startswith('data:'+mime+';base64,')
            fixtures.append({'name':('camera-upload','photo.bin','picture.dat')[index],'mimeType':'application/octet-stream','buffer':base64.b64decode(data.split(',',1)[1])})
        before=len(calls)
        page.locator('#files').set_input_files(fixtures)
        page.locator('#vision').uncheck()
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#generate')).to_be_enabled(timeout=15000)
        assert len(calls)==before
        page.locator('#vision').check()
        huge=bytearray(fixtures[0]['buffer']);huge[16:20]=(9000).to_bytes(4,'big')
        for bad,message in [
            (bytes(huge),'像素超过上限'),
            (fixtures[0]['buffer'][:9],'图片内容损坏'),
            (fixtures[0]['buffer'][:33],'图片内容无法实际解码')
        ]:
            page.locator('#files').set_input_files({'name':'bad-picture.bin','mimeType':'application/octet-stream','buffer':bad})
            page.locator('#consent').check();page.locator('#generate').click()
            expect(page.locator('#status')).to_contain_text(message,timeout=15000)
            expect(page.locator('#generate')).to_be_enabled()
            assert len(calls)==before
        page.locator('#files').set_input_files(fixtures)
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#result')).to_be_visible(timeout=20000)
        expect(page.locator('#generate')).to_be_enabled()
        assert len(calls)==before+1
        sent_images=[part['image_url']['url'] for msg in calls[-1][1] if isinstance(msg['content'],list) for part in msg['content'] if part.get('type')=='image_url']
        assert sent_images==images, 'Original image bytes or order changed'
        print('PASS: actual PNG/JPEG/WebP generic mobile filenames, real browser decode, original bytes and unauthorized/corrupt/oversize refusal',flush=True)
        # Exercise the same original images through the publication UI, including
        # the separately authorized vision helper. No actual provider is contacted.
        pub=context.new_page()
        pub.on('pageerror',lambda e:errors.append(str(e)))
        probe_state={'approve':True,'reported':'fixture-main','wrong':False}
        pub.on('dialog',lambda d:d.accept() if probe_state['approve'] else d.dismiss())
        pub_calls=[]
        probe_calls=[]
        plan_calls=[]
        plan_state={'tasks':[]}
        helper_url='https://vision-fixture.example/v1/chat/completions'
        invalid_helper=False
        partial_helper=False
        def image_urls(msgs):
            return [part['image_url']['url'] for msg in msgs if isinstance(msg['content'],list) for part in msg['content'] if part.get('type')=='image_url']
        def publication_route(route):
            req=route.request
            if req.url.startswith(origin+'/'):
                route.continue_();return
            assert req.url in (MAIN,helper_url),req.url
            cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type,authorization','Access-Control-Allow-Methods':'POST,OPTIONS'}
            if req.method=='OPTIONS':
                route.fulfill(status=204,headers=cors);return
            assert req.method=='POST'
            msgs=req.post_data_json['messages']
            if req.post_data_json.get('max_tokens')==1024:
                assert req.url==MAIN and req.headers.get('authorization')=='Bearer publication-fixture-secret'
                assert len(msgs)==2 and msgs[0]['role']=='system' and msgs[1]['role']=='user'
                projected=json.loads(msgs[1]['content'])
                assert set(projected)=={'goal','tasks'} and projected['goal']=='完成两项任务'
                assert len(projected['tasks'])==2
                assert all(set(t)=={'id','module','title','dependsOn','hasDirectReceipt','eligible','derived'} for t in projected['tasks'])
                serialized=json.dumps(msgs,ensure_ascii=False)
                assert all(secret not in serialized for secret in ['PrivateProjectTitleMarker','PrivateFileNameMarker','PublicationPrivatePromptMarker','private-fixture-bytes'])
                plan_calls.append(msgs)
                route.fulfill(status=200,headers=cors,content_type='application/json',body=json.dumps(response({'taskIds':plan_state['tasks']},'fixture-main')))
                return
            if req.post_data_json.get('max_tokens')==256:
                assert req.url==MAIN and req.headers.get('authorization')=='Bearer publication-fixture-secret'
                assert len(msgs)==2 and msgs[0]['role']=='system' and msgs[1]['role']=='user'
                serialized=json.dumps(msgs,ensure_ascii=False)
                assert 'PublicationPrivatePromptMarker' not in serialized
                assert all(f['name'] not in serialized for f in fixtures)
                probe_calls.append(msgs)
                if isinstance(msgs[1]['content'],str):
                    assert msgs[1]['content']=='RHMath-abcdef123456'
                    answer=msgs[1]['content']
                else:
                    assert len(msgs[1]['content'])==2
                    urls=image_urls(msgs)
                    assert len(urls)==1 and urls[0].startswith('data:image/png;base64,') and urls[0] not in images
                    raw=base64.b64decode(urls[0].split(',',1)[1],validate=True)
                    assert raw[:8]==b'\x89PNG\r\n\x1a\n' and int.from_bytes(raw[16:20],'big')==320 and int.from_bytes(raw[20:24],'big')==110
                    assert 'ABCDEF' not in msgs[1]['content'][0]['text']
                    answer='ABCDEF'
                result=response('WRONG' if probe_state['wrong'] else answer,probe_state['reported'])
                route.fulfill(status=200,headers=cors,content_type='application/json',body=json.dumps(result))
                return
            pub_calls.append((req.url,msgs,req.headers.get('authorization')))
            if req.url==helper_url:
                assert req.headers.get('authorization')=='Bearer vision-fixture-secret'
                assert image_urls(msgs)==images
                serialized=json.dumps(msgs,ensure_ascii=False)
                assert all(f['name'] not in serialized for f in fixtures)
                assert 'PublicationPrivatePromptMarker' not in serialized
                body={'pages':[{'id':i+1,'status':'ok','text':'VISION_TRANSCRIPT_'+str(i+1),'note':''} for i in range(3)]}
                if invalid_helper:body['pages'].pop()
                if partial_helper:body['pages'][1].update(status='ok',text='VISION_TRANSCRIPT_2 [待核对]',note='公式模糊')
                result=response(body,'vision-fixture')
            else:
                assert req.headers.get('authorization')=='Bearer publication-fixture-secret'
                result=response('PublicationAttachmentAnswer','fixture-main')
            route.fulfill(status=200,headers=cors,content_type='application/json',body=json.dumps(result,ensure_ascii=False))
        pub.route('**/*',publication_route)
        pub.goto(origin+'/latex.html',wait_until='domcontentloaded')
        expect(pub.locator('#aiProvider option')).to_have_count(14,timeout=30000)
        pub.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
        pub.locator('#aiProvider').select_option('custom')
        pub.locator('#aiEndpoint').fill(MAIN)
        pub.locator('#aiModel').fill('fixture-main')
        pub.locator('#aiKey').fill('publication-fixture-secret')
        pub.locator('#aiMode').select_option('chat')
        for field in ('aiStreamChat','aiSmartCompute','aiExactAuto','aiUseCurrent','aiUseLog','aiVisionHelper','aiSymbolicAuto','aiScientificAuto'):
            pub.locator('#'+field).uncheck()
        pub.locator('#aiPrompt').fill('PublicationPrivatePromptMarker')
        original_source=pub.locator('#source').input_value()
        # Deterministic nonce only for this local browser fixture; real UI renders the PNG.
        pub.evaluate("window.fixtureOriginalUUID=crypto.randomUUID.bind(crypto); crypto.randomUUID=()=> 'abcdef12-3456-4abc-8abc-123456789abc'")
        pub.locator('#aiMaterials').set_input_files(fixtures)
        probe_state['approve']=False
        pub.locator('#aiTestConnection').click()
        expect(pub.locator('#aiTestConnection')).to_be_enabled()
        assert not probe_calls
        probe_state['approve']=True
        pub.locator('#aiTestConnection').click()
        expect(pub.locator('#aiConnection')).to_contain_text('文本挑战通过')
        expect(pub.locator('#aiConnection')).to_contain_text('返回模型标识一致')
        expect(pub.locator('#aiTestConnection')).to_be_enabled()
        assert len(probe_calls)==1
        probe_state['wrong']=True
        pub.locator('#aiTestConnection').click()
        expect(pub.locator('#aiConnection')).to_contain_text('文本挑战未通过')
        expect(pub.locator('#aiTestConnection')).to_be_enabled()
        assert len(probe_calls)==2
        probe_state['wrong']=False
        probe_state['reported']='fixture-alias'
        pub.locator('#aiTestVision').click()
        expect(pub.locator('#aiConnection')).to_contain_text('返回标识不同')
        expect(pub.locator('#aiVisionCapability')).to_have_value('unknown')
        expect(pub.locator('#aiTestVision')).to_be_enabled()
        assert len(probe_calls)==3
        probe_state['reported']='fixture-main'
        pub.locator('#aiTestVision').click()
        expect(pub.locator('#aiConnection')).to_contain_text('合成图片挑战通过')
        expect(pub.locator('#aiVisionCapability')).to_have_value('yes')
        expect(pub.locator('#aiTestVision')).to_be_enabled()
        assert len(probe_calls)==4 and not pub_calls
        pub.locator('#aiModel').fill('fixture-new')
        expect(pub.locator('#aiVisionCapability')).to_have_value('unknown')
        expect(pub.locator('#aiConnection')).to_contain_text('尚未验证')
        pub.locator('#aiModel').fill('fixture-main')
        pub.evaluate("crypto.randomUUID=window.fixtureOriginalUUID; delete window.fixtureOriginalUUID")
        assert pub.locator('#source').input_value()==original_source
        assert pub.locator('#aiPrompt').input_value()=='PublicationPrivatePromptMarker'
        print('PASS: bounded text/image capability challenge, consent refusal, model identity mismatch, privacy and invalidation in actual publication browser',flush=True)
        # Both actual workbenches use the same IndexedDB project store. No API call before consent.
        planning_id='abababababababababababababababab'
        planning_tasks=['cd'*16,'ef'*16]
        pub.evaluate("""async ({id,tasks})=>{
          const {openProjects,createProject,commitProject}=await import('/research-project-store.mjs');
          const {newProject,fileReference}=await import('/research-project-core.mjs');
          const db=await openProjects();try{
            let p=await createProject(db,newProject(id,'PrivateProjectTitleMarker'));
            const ref=await fileReference(new File(['private-fixture-bytes'],'PrivateFileNameMarker.json'));
            p=await commitProject(db,id,p.revision,{type:'add-file',file:ref});
            for(let i=0;i<tasks.length;i++)p=await commitProject(db,id,p.revision,{type:'add-task',task:{id:tasks[i],module:'math',title:'规划任务 '+(i+1),inputs:[ref.sha256],dependsOn:i?[tasks[i-1]]:[]}});
          }finally{db.close()}
        }""",{'id':planning_id,'tasks':planning_tasks})
        pub.locator('#aiPlatformLoad').click()
        expect(pub.locator('#aiPlatformPlanStatus')).to_contain_text('未发送资料')
        pub.locator('#aiPlatformLocal').select_option(planning_id)
        pub.locator('#aiPlatformGoal').fill('完成两项任务')
        def preview_plan():
            pub.locator('#aiPlatformPreview').click()
            expect(pub.locator('#aiPlatformPlanStatus')).to_contain_text('已生成待发送投影')
            expect(pub.locator('#aiPlatformPlan')).to_be_enabled()
            return json.loads(pub.locator('#aiPlatformMessages').input_value())
        preview=preview_plan()
        probe_state['approve']=False
        pub.locator('#aiPlatformPlan').click()
        expect(pub.locator('#aiPlatformPlan')).to_be_enabled()
        assert not plan_calls
        probe_state['approve']=True
        plan_state['tasks']=[planning_tasks[1]]
        pub.locator('#aiPlatformPlan').click()
        expect(pub.locator('#aiPlatformPlanStatus')).to_contain_text('规划未完成')
        expect(pub.locator('#aiPlatformExport')).to_be_disabled()
        assert len(plan_calls)==1 and plan_calls[-1]==preview
        preview_plan()
        plan_state['tasks']=list(reversed(planning_tasks))
        pub.locator('#aiPlatformPlan').click()
        expect(pub.locator('#aiPlatformPlanStatus')).to_contain_text('未执行任何任务')
        expect(pub.locator('#aiPlatformExport')).to_be_enabled()
        assert len(plan_calls)==2
        name,raw_plan=downloaded(pub,'#aiPlatformExport')
        assert name=='rhmath-project-batch-plan.json'
        assert json.loads(raw_plan)=={'schema':'rhmath-project-batch-plan/1','projectId':planning_id,'revision':3,'taskIds':planning_tasks}
        # Change the same local project after the model response. Export must fail.
        pub.evaluate("""async id=>{
          const {openProjects,getProject,commitProject}=await import('/research-project-store.mjs');
          const db=await openProjects();try{const p=await getProject(db,id);await commitProject(db,id,p.revision,{type:'rename',title:'PrivateProjectTitleMarker revised'})}finally{db.close()}
        }""",planning_id)
        pub.locator('#aiPlatformExport').click()
        expect(pub.locator('#aiPlatformPlanStatus')).to_contain_text('旧候选计划不可导出')
        expect(pub.locator('#aiPlatformExport')).to_be_disabled()
        preview_plan()
        pub.evaluate("""async id=>{
          const {openProjects,getProject,commitProject}=await import('/research-project-store.mjs');
          const db=await openProjects();try{const p=await getProject(db,id);await commitProject(db,id,p.revision,{type:'rename',title:'PrivateProjectTitleMarker revised again'})}finally{db.close()}
        }""",planning_id)
        pub.locator('#aiPlatformPlan').click()
        expect(pub.locator('#aiPlatformPlanStatus')).to_contain_text('规划未完成')
        assert len(plan_calls)==2 and not pub_calls
        assert pub.evaluate("""async id=>{
          const {openProjects,getProject}=await import('/research-project-store.mjs');
          const db=await openProjects();try{const p=await getProject(db,id);return p.revision===5&&p.tasks.every(t=>!t.receipt)}finally{db.close()}
        }""",planning_id)
        print('PASS: real project store planning, exact preview, consent refusal, bounded request, dependency validation, explicit export, stale revisions and no execution',flush=True)
        pub.locator('#aiVisionMode').select_option('auto')
        pub.locator('#aiVisionCapability').select_option('no')
        pub.locator('#aiMaterials').set_input_files(fixtures)
        pub.locator('#aiGenerate').click()
        expect(pub.locator('#aiStatus')).to_contain_text('AI 请求失败',timeout=15000)
        expect(pub.locator('#aiGenerate')).to_be_enabled()
        assert not pub_calls
        pub.locator('#aiVisionCapability').select_option('yes')
        for bad,message in [(bytes(huge),'像素超过上限'),(fixtures[0]['buffer'][:33],'图片内容无法实际解码')]:
            pub.locator('#aiMaterials').set_input_files({'name':'bad-picture.bin','mimeType':'application/octet-stream','buffer':bad})
            pub.locator('#aiGenerate').click()
            expect(pub.locator('#aiStatus')).to_contain_text(message,timeout=15000)
            expect(pub.locator('#aiGenerate')).to_be_enabled()
            assert not pub_calls
        pub.locator('#aiMaterials').set_input_files(fixtures)
        pub.locator('#aiGenerate').click()
        expect(pub.locator('#aiStatus')).to_contain_text('对话已完成',timeout=20000)
        expect(pub.locator('#aiGenerate')).to_be_enabled()
        assert len(pub_calls)==1 and pub_calls[0][0]==MAIN and image_urls(pub_calls[0][1])==images
        expect(pub.locator('#aiReply')).to_contain_text('PublicationAttachmentAnswer')
        pub.locator('#aiVisionCapability').select_option('no')
        pub.locator('#aiVisionHelper').check()
        pub.locator('#aiVisionProtocol').select_option('openai')
        pub.locator('#aiVisionEndpoint').fill(helper_url)
        pub.locator('#aiVisionModel').fill('vision-fixture')
        pub.locator('#aiVisionKey').fill('vision-fixture-secret')
        invalid_helper=True
        pub.locator('#aiGenerate').click()
        expect(pub.locator('#aiStatus')).to_contain_text('视觉报告没有覆盖全部输入图像',timeout=20000)
        expect(pub.locator('#aiGenerate')).to_be_enabled()
        assert [x[0] for x in pub_calls]==[MAIN,helper_url]
        invalid_helper=False
        pub.locator('#aiGenerate').click()
        expect(pub.locator('#aiStatus')).to_contain_text('对话已完成',timeout=20000)
        expect(pub.locator('#aiGenerate')).to_be_enabled()
        assert [x[0] for x in pub_calls]==[MAIN,helper_url,helper_url,MAIN]
        assert not image_urls(pub_calls[-1][1])
        text_only=json.dumps(pub_calls[-1][1],ensure_ascii=False)
        assert all('VISION_TRANSCRIPT_'+str(i) in text_only for i in range(1,4))
        assert 'vision-fixture-secret' not in text_only
        expect(pub.locator('#source')).to_have_value(original_source)
        partial_helper=True
        pub.locator('#aiGenerate').click()
        expect(pub.locator('#aiStatus')).to_contain_text('待复核项',timeout=20000)
        expect(pub.locator('#aiGenerate')).to_be_enabled()
        assert [x[0] for x in pub_calls[-2:]]==[helper_url,MAIN]
        assert not image_urls(pub_calls[-1][1])
        assert '[待核对]' in json.dumps(pub_calls[-1][1],ensure_ascii=False)
        expect(pub.locator('#aiVisionReport')).to_contain_text('公式模糊')
        assert json.loads(pub.locator('#aiVisionReport').inner_text())['pages'][1]['status']=='partial'
        expect(pub.locator('#source')).to_have_value(original_source)
        partial_helper=False
        # Two-page genuine PDF: text-rich page, then a vector-only page.
        # Build actual PDF objects/xref, not a synthetic magic header.
        def pdf_stream(data):
            return b'<< /Length '+str(len(data)).encode()+b' >>\nstream\n'+data+b'\nendstream'
        objects=[
            b'<< /Type /Catalog /Pages 2 0 R >>',
            b'<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
            b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
            b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << >> /Contents 7 0 R >>',
            b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
            pdf_stream(b'BT /F1 10 Tf 10 100 Td (RHMATH_PDF_TEXT_PAGE_ONE ordinary math notes) Tj ET'),
            pdf_stream(b'0 0 1 rg 40 40 220 120 re f')
        ]
        pdf=bytearray(b'%PDF-1.4\n');offsets=[0]
        for i,obj in enumerate(objects,1):
            offsets.append(len(pdf));pdf.extend(str(i).encode()+b' 0 obj\n'+obj+b'\nendobj\n')
        start=len(pdf)
        pdf.extend(b'xref\n0 8\n0000000000 65535 f \n')
        for offset in offsets[1:]:pdf.extend(f'{offset:010d} 00000 n \n'.encode())
        pdf.extend(f'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n'.encode())
        mixed={'name':'mixed-mobile.dat','mimeType':'application/octet-stream','buffer':bytes(pdf)}
        def verify_pdf_request(msgs,expected_pages,source_prefix=''):
            serialized=json.dumps(msgs,ensure_ascii=False)
            assert 'RHMATH_PDF_TEXT_PAGE_ONE' in serialized and '无文本层' in serialized
            parts=[p for m in msgs if isinstance(m['content'],list) for p in m['content']]
            labels=[p['text'] for p in parts if p['type']=='text' and p['text'].startswith('参考图像：')]
            assert labels==['参考图像：'+source_prefix+'mixed-mobile.dat 第 '+str(i)+' 页' for i in expected_pages],labels
            urls=image_urls(msgs)
            assert len(urls)==len(expected_pages) and all(u.startswith('data:image/jpeg;base64,') for u in urls)
            # Decode actual rendered pixels and inspect the center of the vector-only page.
            info=page.evaluate("""async url=>{
              const raw=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
              const bmp=await createImageBitmap(new Blob([raw],{type:'image/jpeg'}));
              try{const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;
              const ctx=c.getContext('2d');ctx.drawImage(bmp,0,0);
              return {width:c.width,height:c.height,pixel:Array.from(ctx.getImageData(c.width/2,c.height/2,1,1).data)};
              }finally{bmp.close()}
            }""",urls[-1])
            assert info['width']==900 and info['height']==600,info
            assert info['pixel'][2]>200 and info['pixel'][0]<30 and info['pixel'][1]<30,info
        before=len(calls)
        page.locator('#files').set_input_files(mixed)
        page.locator('#vision').uncheck()
        page.locator('#visual-pdf').uncheck()
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#status')).to_contain_text('第 2 页没有可提取文字',timeout=20000)
        expect(page.locator('#generate')).to_be_enabled()
        assert len(calls)==before
        page.locator('#vision').check()
        for full,expected_pages in [(False,[2]),(True,[1,2])]:
            page.locator('#visual-pdf').set_checked(full)
            page.locator('#consent').check();page.locator('#generate').click()
            expect(page.locator('#result')).to_be_visible(timeout=30000)
            expect(page.locator('#generate')).to_be_enabled()
            before+=1;assert len(calls)==before
            verify_pdf_request(calls[-1][1],expected_pages,'S2 ')
        pub.locator('#aiVisionHelper').uncheck()
        pub.locator('#aiVisionCapability').select_option('yes')
        pub.locator('#aiMaterials').set_input_files(mixed)
        before=len(pub_calls)
        for mode,expected_pages in [('auto',[2]),('visual',[1,2])]:
            pub.locator('#aiVisionMode').select_option(mode)
            pub.locator('#aiGenerate').click()
            expect(pub.locator('#aiStatus')).to_contain_text('对话已完成',timeout=30000)
            expect(pub.locator('#aiGenerate')).to_be_enabled()
            before+=1;assert len(pub_calls)==before
            verify_pdf_request(pub_calls[-1][1],expected_pages)
        expect(pub.locator('#source')).to_have_value(original_source)
        print('PASS: genuine mixed PDF text/vector page, selective/full vision, actual raster pixels and page provenance across both workbenches',flush=True)
        input_dir=os.environ.get('RHMATH_PUBLICATION_REFERENCE_INPUT')
        if input_dir:
            target=Path(input_dir)
            assert target.is_absolute()
            ref_path=target/'rhmath-publication-reference-fixture.txt'
            assert 0<ref_path.stat().st_size<=80*1024
            raw=ref_path.read_bytes()
            digest=hashlib.sha256(raw).hexdigest()
            assert digest==(target/'sha256.txt').read_text(encoding='ascii').strip()
            reference=json.loads(raw)
            assert reference['schema']=='rhmath-project-publication-reference/1'
            assert len(reference['records'])==2
            assert {r['module'] for r in reference['records']}=={'math','research'}
            assert reference['records'][1]['result']['kind']=='experimental-trapezoid-integral'
            assert reference['records'][1]['result']['integral']==8
            reference_text=raw.decode('utf-8')
            expected_warning='本次附件读取未核验原始成果包或本机回执'
            invalid={'name':ref_path.name,'mimeType':'text/plain','buffer':json.dumps({**reference,'records':[]}).encode()}
            def assert_reference_request(msgs,field):
                assert not image_urls(msgs)
                material=json.loads(msgs[-1]['content'])['materials']
                matches=[m[field] for m in material if expected_warning in m.get(field,'')]
                assert len(matches)==1 and matches[0].endswith(reference_text)
            page.locator('#vision').uncheck()
            page.locator('#visual-pdf').uncheck()
            before=len(calls)
            page.locator('#files').set_input_files(invalid)
            page.locator('#consent').check();page.locator('#generate').click()
            expect(page.locator('#status')).to_contain_text('出版参考记录',timeout=15000)
            expect(page.locator('#generate')).to_be_enabled()
            assert len(calls)==before
            page.locator('#files').set_input_files(str(ref_path))
            page.locator('#consent').check();page.locator('#generate').click()
            expect(page.locator('#generate')).to_be_enabled(timeout=30000)
            assert len(calls)==before+1
            assert_reference_request(calls[-1][1],'text')
            pub.locator('#aiVisionMode').select_option('auto')
            pub.locator('#aiVisionCapability').select_option('no')
            before=len(pub_calls)
            pub.locator('#aiMaterials').set_input_files(invalid)
            pub.locator('#aiGenerate').click()
            expect(pub.locator('#aiStatus')).to_contain_text('出版参考记录',timeout=15000)
            expect(pub.locator('#aiGenerate')).to_be_enabled()
            assert len(pub_calls)==before
            pub.locator('#aiMaterials').set_input_files(str(ref_path))
            pub.locator('#aiGenerate').click()
            expect(pub.locator('#aiStatus')).to_contain_text('对话已完成',timeout=30000)
            expect(pub.locator('#aiGenerate')).to_be_enabled()
            assert len(pub_calls)==before+1
            assert_reference_request(pub_calls[-1][1],'content')
            expect(pub.locator('#source')).to_have_value(original_source)
            print('PASS: exact project browser TXT received by publication and exam',digest,'original results preserved, unverified-source warning and malformed reference rejection',flush=True)
        pub.close()
        print('PASS: publication and exam shared real-image input; explicit helper routing, isolated credentials, invalid transcription fail-closed and unchanged manuscript',flush=True)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+2'),'mobile horizontal overflow'
        assert not errors,errors
        browser.close()
        print('AI exam browser fixture: public subtitle, model probe, A/B, blind review, OMML Word, TeX, practice report, fail-closed bank, edit/undo/review, mobile passed')
finally:
    server.shutdown();server.server_close()
