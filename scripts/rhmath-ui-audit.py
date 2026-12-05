"""Real Chromium local-lab acceptance: desktop/mobile, actual UI and scientific execution."""
import argparse
import importlib.util
import json
import math
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT=Path(__file__).resolve().parent
OPERATIONS=('sympy_exact_system','scipy_image_morphology','numpy_diffusion_modes')
PROFILES={'desktop':{'width':1440,'height':900},'mobile':{'width':390,'height':844}}
CHECKS=('catalog','disciplineSearch','plan','project','resultExplorer','figure','report','layout')

def need(ok,message):
    if not ok:raise ValueError(message)

def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+'.py'))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

def finite_limit(value):
    need(type(value) in (int,float) and math.isfinite(value) and value>0,'positive finite time budget required')

def verify_evidence(report,operations,disciplines):
    need(isinstance(report,dict) and report.get('schema')=='rhmath-ui-audit/1' and report.get('status')=='passed','real browser audit failed or missing')
    need(report.get('catalogCount')==operations and report.get('disciplineCount')==disciplines,'browser catalog coverage mismatch')
    rows=report.get('profiles')
    need(isinstance(rows,list) and len(rows)==len(PROFILES) and {x.get('profile') for x in rows}==set(PROFILES),'both viewport profiles required')
    for row in rows:
        need(row.get('status')=='passed' and row.get('checks')==list(CHECKS) and row.get('operations')==list(OPERATIONS) and row.get('pageErrors')==[],'browser scenario incomplete')
        for k,b in [('catalogMs','uiBudgetMs'),('searchMaxMs','uiBudgetMs'),('planMs','uiBudgetMs'),('projectMs','projectBudgetMs'),('figureMs','uiBudgetMs'),('reportMs','uiBudgetMs')]:
            finite_limit(report.get(b));v=row.get(k);need(type(v) in (int,float) and math.isfinite(v) and 0<=v<=report[b],'browser time budget exceeded: '+k)

def open_parent(locator):
    locator.evaluate("(e)=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")

def download(page,selector):
    button=page.locator(selector)
    open_parent(button)
    with page.expect_download(timeout=15000) as info:button.click()
    return info.value

def response(page,selector,path,timeout):
    with page.expect_response(lambda r:r.url.endswith(path) and r.request.method=='POST',timeout=timeout) as info:page.locator(selector).click()
    result=info.value
    need(result.ok,'HTTP '+str(result.status)+' '+path)
    return result.json()

def scenario(browser,base,profile,templates,disciplines,ui_ms,project_ms):
    from playwright.sync_api import expect
    context=browser.new_context(viewport=PROFILES[profile],device_scale_factor=1,has_touch=profile=='mobile',accept_downloads=True)
    row={'profile':profile,'status':'failed','checks':[],'operations':[],'pageErrors':[]}
    page=context.new_page();page.on('pageerror',lambda err:row['pageErrors'].append(str(err)[:300]))
    page.set_default_timeout(int(ui_ms))
    def elapsed(start):return round((time.monotonic()-start)*1000,3)
    try:
        t=time.monotonic()
        page.goto(base+'/',wait_until='domcontentloaded',timeout=int(ui_ms))
        expect(page.locator('#status')).to_contain_text('已载入 ',timeout=int(ui_ms))
        actual=page.locator('#tool option').evaluate_all('(items)=>items.map(x=>x.value)')
        need(len(actual)==len(templates) and set(actual)==set(templates),'UI catalog mismatch')
        row['catalogMs']=elapsed(t);row['checks'].append('catalog')
        times=[]
        for discipline in sorted(set(disciplines.values())):
            t=time.monotonic();page.locator('#search').fill(discipline)
            actual=page.locator('#tool option').evaluate_all('(items)=>items.map(x=>x.value)')
            expected={op for op,name in disciplines.items() if name==discipline}
            need(expected<=set(actual) and len(actual)==len(set(actual)),'discipline search incomplete: '+discipline)
            times.append(elapsed(t))
        row['searchMaxMs']=max(times);row['checks'].append('disciplineSearch')
        page.locator('#search').fill('')
        for op in OPERATIONS:
            page.locator('#tool').select_option(op);page.locator('#add').click()
        need(page.locator('#queue li').count()==len(OPERATIONS),'project UI queue mismatch')
        t=time.monotonic();plan=response(page,'#plan','/api/plan',int(ui_ms))
        need(plan.get('status')=='ready-for-execution' and [x['operation'] for x in plan['steps']]==list(OPERATIONS),'scientific preflight blocked')
        row['planMs']=elapsed(t);row['checks'].append('plan')
        t=time.monotonic();record=response(page,'#run','/api/project',int(project_ms))
        expect(page.locator('#status')).to_have_text('完成 3 项',timeout=int(ui_ms))
        workspace=load('rhmath-workspace');workflow=load('rhmath-workflow')
        verified=workspace.verify_result(record,workflow.resolve)
        need(verified['completedSteps']==3 and verified['failedStep'] is None,'scientific project failed')
        outputs=[json.loads(x['resultJson']) for x in record['steps']]
        need([x['operation'] for x in outputs]==list(OPERATIONS),'wrong executed operations')
        need(outputs[0]['result']['solution']==[['2','1']],'exact reference mismatch')
        need(outputs[1]['result']['foregroundPixels']==5,'image reference mismatch')
        need(abs(outputs[2]['result']['values'][0][1]-2)<1e-10,'diffusion reference mismatch')
        row['projectMs']=elapsed(t);row['operations']=list(OPERATIONS);row['checks'].append('project')
        detail=page.get_by_text('第 3 项 · completed',exact=True);detail.click()
        expect(page.locator('#results details[open] pre').last).to_contain_text('numpy_diffusion_modes',timeout=int(ui_ms))
        row['checks'].append('resultExplorer')
        t=time.monotonic()
        open_parent(page.locator('#figure-kind'))
        page.locator('#figure-step').fill('3')
        page.locator('#figure-kind').select_option('heatmap')
        page.locator('#figure-path').fill('["values"]')
        page.locator('#figure-render').click()
        expect(page.locator('#figure-image')).to_be_visible(timeout=int(ui_ms))
        page.wait_for_function("()=>document.querySelector('#figure-image').naturalWidth>0",timeout=int(ui_ms))
        row['figureMs']=elapsed(t);row['checks'].append('figure')
        t=time.monotonic();d=download(page,'#report-save')
        need(d.suggested_filename=='rhmath-research-report.html','wrong report file')
        report=Path(d.path()).read_text(encoding='utf-8')
        need('RHMath 科研执行报告' in report and record['projectSha256'] in report,'report provenance mismatch')
        row['reportMs']=elapsed(t);row['checks'].append('report')
        layout=page.evaluate("()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth})")
        need(layout['scroll']<=layout['width']+2,'document horizontal overflow')
        row['checks'].append('layout')
        need(not row['pageErrors'],'uncaught browser errors')
        row['status']='passed'
    except Exception as e:
        row['error']=str(e)[:500]
    finally:
        context.close()
    return row

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--chromium',help='optional locally installed Chromium executable')
    p.add_argument('--max-ui-ms',type=float,default=10000)
    p.add_argument('--max-project-ms',type=float,default=30000)
    a=p.parse_args(argv);finite_limit(a.max_ui_ms);finite_limit(a.max_project_ms)
    templates={x['job']['operation']:x['job'] for x in json.loads((ROOT/'rhmath-lab-catalog.json').read_text(encoding='utf-8'))}
    disciplines=json.loads((ROOT/'rhmath-research-disciplines.json').read_text(encoding='utf-8'))
    report={'schema':'rhmath-ui-audit/1','status':'failed','catalogCount':len(templates),'disciplineCount':len(set(disciplines.values())),'uiBudgetMs':a.max_ui_ms,'projectBudgetMs':a.max_project_ms,'profiles':[],'scope':'real Chromium desktop/mobile viewport smoke scenarios; all catalog navigation, three scientific operations, preflight, result preview, chart and report; not full scientific execution, physical mobile devices, live APIs or production network'}
    server=None
    try:
        from playwright.sync_api import sync_playwright
        with socket.socket() as s:
            s.bind(('127.0.0.1',0));port=s.getsockname()[1]
        base='http://127.0.0.1:'+str(port)
        env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',NUMEXPR_NUM_THREADS='1')
        server=subprocess.Popen([sys.executable,str(ROOT/'rhmath-lab.py'),'--serve',str(port)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env)
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        deadline=time.monotonic()+15
        while True:
            need(server.poll() is None and time.monotonic()<deadline,'local server failed to start')
            try:
                with opener.open(base+'/',timeout=1) as resp:
                    need(resp.status==200,'local server failed')
                break
            except OSError:time.sleep(.1)
        with sync_playwright() as pw:
            options={'headless':True}
            if a.chromium:options['executable_path']=a.chromium
            browser=pw.chromium.launch(**options)
            try:
                for profile in PROFILES:report['profiles'].append(scenario(browser,base,profile,templates,disciplines,a.max_ui_ms,a.max_project_ms))
            finally:browser.close()
        report['status']='passed'
        verify_evidence(report,len(templates),len(set(disciplines.values())))
    except Exception as e:
        report['status']='failed';report['error']=str(e)[:500]
    finally:
        if server is not None:
            server.terminate()
            try:server.wait(timeout=5)
            except subprocess.TimeoutExpired:server.kill();server.wait(timeout=5)
    print(json.dumps(report,ensure_ascii=False,allow_nan=False))
    return 0 if report['status']=='passed' else 1

if __name__=='__main__':sys.exit(main())
