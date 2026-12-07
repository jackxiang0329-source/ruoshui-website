"""Browser acceptance of the actual bundled exam UI with strictly mocked services."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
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
        publication.locator('#aiModel').fill('fixture-return')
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
        page.locator('#pair').check();page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#edition')).to_be_visible(timeout=20000)
        expect(page.locator('#generate')).to_be_enabled(timeout=20000)
        assert counter['drafts']==2 and len([x for x in calls if x[0]==REVIEW])==1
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
        assert 'fixture-secret' not in raw.decode()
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
        page.locator('#files').set_input_files({'name':'mobile-upload','mimeType':'application/octet-stream','buffer':office_fixture})
        page.locator('#consent').check();page.locator('#generate').click()
        expect(page.locator('#result')).to_be_visible(timeout=20000)
        expect(page.locator('#generate')).to_be_enabled()
        assert len(calls)==before+1
        sent=json.dumps(calls[-1][1],ensure_ascii=False)
        assert 'DOCX 正文与原生公式结构转录' in sent and 'mobile-upload' in sent
        print('实际生成 DOCX 通用文件名提取、普通 ZIP 及不符类型声明拒绝通过')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+2'),'mobile horizontal overflow'
        assert not errors,errors
        browser.close()
        print('AI exam browser fixture: public subtitle, model probe, A/B, blind review, OMML Word, TeX, practice report, fail-closed bank, edit/undo/review, mobile passed')
finally:
    server.shutdown();server.server_close()
