"""Independent browser audit for lightweight scientific pages; no numerical dependencies."""
import argparse
import hashlib
import http.server
import json
import math
from pathlib import Path
import re
import sys
import threading
import time
from urllib.parse import urlsplit

PAGES={
    'hub':('research-hub.html',()),
    'measurement':('research-measurement.html',('research-measurement-core.js','research-measurement.js')),
    'compute':('research-compute.html',()),
    'review':('research-review.html',('research-review-bibliography.js','research-review-core.js','research-review.js')),
}
COMPUTE_MODULES=('engine','external','numerical','applied','science','advanced','statistics','design','extended','project','ai-plan','worker-lease')
COMPUTE_HELPERS=('rhmath-figures.js','rhmath-result-explorer.js','rhmath-project-edit.js','rhmath-research-finder.js','rhmath-handoff.js')
PROFILES={'desktop':{'width':1440,'height':900},'mobile':{'width':390,'height':844}}
CSP="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"


def need(ok,message):
    if not ok:raise ValueError(message)


def assets(root,pages):
    public=root/'cloudflare-rh/public';out={}
    for page in pages:
        html,scripts=PAGES[page]
        for name in (html,*scripts):
            file=root/'scripts/rhmath-bibliography.js' if name=='research-review-bibliography.js' else public/name
            raw=file.read_bytes();need(0<len(raw)<=1_100_000,'asset outside budget: '+name);out[name]=raw
    if 'compute' in pages:
        src=root/'cloudflare-rh/src'
        mapping={f'static/latex/latex-research-{name}.js':src/f'latex-research-{name}.js' for name in COMPUTE_MODULES}
        mapping.update({f'static/latex/research-{name}.js':src/f'latex-research-{name}.js' for name in ('console','worker')})
        mapping.update({f'scripts/{name}':root/'scripts'/name for name in COMPUTE_HELPERS})
        for url,file in mapping.items():
            raw=file.read_bytes();need(0<len(raw)<=1_100_000,'compute module outside budget: '+url);out[url]=raw
    return out


def download(page,selector):
    with page.expect_download(timeout=10000) as info:page.locator(selector).click()
    return Path(info.value.path()).read_bytes()


def measurement(page):
    from playwright.sync_api import expect
    page.locator('#convert').click();expect(page.locator('#conversion')).to_have_text('1000000 Pa')
    page.locator('#compute').click();result=json.loads(page.locator('#output').inner_text())
    need(abs(result['value']-9)<1e-12 and abs(result['standardUncertainty']-math.hypot(.45,1.2))<1e-12,'measurement reference mismatch')
    record=json.loads(download(page,'#export'));need(record['result']==result,'measurement export mismatch')
    page.locator('#spec').fill(json.dumps({**record['input'],'outputUnit':'Pa'}));page.locator('#compute').click()
    expect(page.locator('#output')).to_contain_text('量纲不一致');expect(page.locator('#export')).to_be_disabled()
    page.locator('#import').set_input_files({'name':'measurement.json','mimeType':'application/json','buffer':json.dumps(record).encode()})
    expect(page.locator('#output')).to_contain_text('已导入待计算项目');page.locator('#compute').click()
    need(json.loads(page.locator('#output').inner_text())==result,'measurement replay mismatch')
    return ['conversion','uncertainty','download','dimension-rejection','replay']


def hub(page,root):
    catalog=json.loads((root/'scripts/rhmath-lab-catalog.json').read_text(encoding='utf-8'))
    disciplines=json.loads((root/'scripts/rhmath-research-disciplines.json').read_text(encoding='utf-8'))
    recipes=json.loads((root/'scripts/rhmath-scientific-recipes.json').read_text(encoding='utf-8'))
    from urllib.parse import urlsplit,parse_qs
    links=page.locator('a[href*="?rh"]').evaluate_all('(items)=>items.map(x=>x.getAttribute("href"))')
    groups={k:[] for k in ('rhMethod','rhDiscipline','rhRecipe','rhView','rhLocal')}
    for link in links:
        url=urlsplit(link);query=parse_qs(url.query);need(url.path=='/research-compute.html' and url.fragment=='rhResearchConsole' and len(query)==1,'invalid deep link')
        key,value=next(iter(query.items()));need(key in groups and len(value)==1,'invalid route');groups[key].append(value[0])
    source=(root/'cloudflare-rh/src/latex-research-console.js').read_text(encoding='utf-8');local=json.loads(re.search(r'^export const RESEARCH_PRESETS=(.*);==sorted(p['job']['operation'] for p in catalog),'method coverage mismatch')
    need(sorted(groups['rhDiscipline'])==sorted(set(disciplines.values())),'discipline coverage mismatch')
    need(sorted(groups['rhRecipe'])==sorted(r['id'] for r in recipes) and groups['rhView']==['plan'],'workflow coverage mismatch')
    for selector in ('details:first-of-type > summary','section:last-of-type details > summary'):
        page.locator(selector).first.click();need(page.locator(selector).first.evaluate('(e)=>e.parentElement.open'),'details failed to expand')
    return ['all-method-links','all-discipline-links','all-recipe-links','expand']


def review(page):
    from playwright.sync_api import expect
    page.locator('#question').fill('Example research question');page.locator('#criteria').fill('Independent studies');page.locator('#create').click()
    page.locator('#source').fill('Fixture');page.locator('#query').fill('Synthetic records');page.locator('#date').fill('2026-12-05')
    ris=''.join(f'TY  - JOUR\nTI  - Study {i}\nDO  - 10.1234/test{i}\nER  - \n\n' for i in range(1,4))
    page.locator('#records').set_input_files({'name':'fixture.ris','mimeType':'text/plain','buffer':ris.encode()});page.locator('#add').click()
    expect(page.locator('#counts')).to_contain_text('识别 3')
    for i in range(1,4):
        page.locator('#list button').nth(i-1).click()
        for stage in ('title','fulltext'):
            page.locator('#stage').select_option(stage)
            for reviewer in ('A','B'):
                page.locator('#reviewer').select_option(reviewer);page.locator('#choice').select_option('include');page.locator('#vote').click()
        for name,value in [('design','trial'),('population','example'),('outcome','log RR'),('effect',str(i)),('se','.5'),('reference','Table 1')]:page.locator('#'+name).fill(value)
        page.locator('#extract').click()
    expect(page.locator('#counts')).to_contain_text('已提取 3')
    page.locator('#meta-ids').fill('1:1,1:2,1:3');page.locator('#meta-preview').click();need(not page.locator('#meta-result').inner_text(),'unconfirmed meta plan accepted')
    page.locator('#meta-confirm').check();page.locator('#meta-preview').click();plan=json.loads(page.locator('#meta-result').inner_text());need(plan['effects']==[1,2,3] and plan['variances']==[.25]*3,'meta values mismatch')
    record=json.loads(download(page,'#meta-project'));need(record['jobs'][0]['operation']=='scipy_meta_paule_mandel','wrong numerical operation')
    trace=json.loads(download(page,'#meta-trace'));need(len(trace['evidence'])==3 and trace['project']==record,'meta provenance mismatch')
    saved=download(page,'#save');page.on('dialog',lambda d:d.accept());page.locator('#restore').set_input_files({'name':'review.json','mimeType':'application/json','buffer':saved});expect(page.locator('#notice')).to_contain_text('已载入项目');expect(page.locator('#counts')).to_contain_text('已提取 3')
    return ['RIS-import','two-role-screening','extraction','meta-confirmation','project-and-trace-export','restore']



def compute(page,base,root):
    from playwright.sync_api import expect
    get=lambda name:page.locator('[data-research="'+name+'"]')
    templates=json.loads((root/'scripts/rhmath-lab-catalog.json').read_text(encoding='utf-8'))
    source=(root/'cloudflare-rh/src/latex-research-console.js').read_text(encoding='utf-8')
    presets=json.loads(re.search(r'^export const RESEARCH_PRESETS=(.*);
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=Path(__file__).resolve().parent.parent);p.add_argument('--chromium');p.add_argument('--isolated-dom',action='store_true');p.add_argument('--pages',nargs='+',choices=tuple(PAGES),default=list(PAGES));p.add_argument('--budget-ms',type=float,default=10000);args=p.parse_args(argv)
    need(math.isfinite(args.budget_ms) and 0<args.budget_ms<=60000,'invalid UI budget');need(len(args.pages)==len(set(args.pages)),'duplicate pages')
    need(not args.isolated_dom or 'compute' not in args.pages,'compute requires HTTP, real browser module loading and a Worker; use --pages hub measurement review for isolated DOM')
    root=args.root.resolve();data=assets(root,args.pages)
    report={'schema':'rhmath-web-ui-audit/1','status':'failed','mode':'isolated-dom' if args.isolated_dom else 'http','pages':args.pages,'budgetMs':args.budget_ms,'assets':{name:hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest() for name,raw in data.items()},'rows':[],'scope':'lightweight pages and independent compute through actual native browser source modules and Worker; no production bundle, Python execution or live AI calls; isolated DOM mode excludes compute and does not verify HTTP or CSP'}
    server=None
    try:
        from playwright.sync_api import sync_playwright
        base=None
        if not args.isolated_dom:
            class Handler(http.server.BaseHTTPRequestHandler):
                def do_GET(self):
                    name=urlsplit(self.path).path[1:];raw=data.get(name)
                    if raw is None:self.send_error(404);return
                    self.send_response(200);self.send_header('Content-Type',('text/html' if name.endswith('.html') else 'text/javascript')+'; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Content-Security-Policy',CSP+("; worker-src 'self'" if name=='research-compute.html' else ''));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw)
                def log_message(self,*unused):pass
            server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
        with sync_playwright() as pw:
            options={'headless':True}
            if args.chromium:options['executable_path']=args.chromium
            browser=pw.chromium.launch(**options);report['chromium']=browser.version
            try:
                for profile,viewport in PROFILES.items():
                    for name in args.pages:
                        context=browser.new_context(viewport=viewport,has_touch=profile=='mobile',accept_downloads=True);page=context.new_page();page.set_default_timeout(int(args.budget_ms));errors=[];external=[];page.on('pageerror',lambda e:errors.append(str(e)[:300]));page.on('request',lambda r:external.append(r.url[:300]) if base is None or not r.url.startswith(base+'/') else None)
                        row={'profile':profile,'page':name,'status':'failed','checks':[],'pageErrors':errors,'externalRequests':external};start=time.monotonic();report['rows'].append(row)
                        try:
                            html,scripts=PAGES[name]
                            if args.isolated_dom:
                                page.set_content(re.sub(r'<script\b[^>]*>\s*</script>','',data[html].decode(),flags=re.I))
                                for script in scripts:page.add_script_tag(content=data[script].decode())
                            else:page.goto(base+'/'+html,wait_until='domcontentloaded')
                            row['checks']=hub(page,root) if name=='hub' else measurement(page) if name=='measurement' else compute(page,base,root) if name=='compute' else review(page)
                            layout=page.evaluate('()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth})');row['layout']=layout
                            need(layout['scroll']<=layout['width']+2,'horizontal overflow');need(not errors and not external,'browser errors or unexpected network');row['status']='passed'
                        except Exception as e:row['error']=str(e)[:500]
                        finally:
                            row['ms']=round((time.monotonic()-start)*1000,3)
                            if row['ms']>args.budget_ms:row.update(status='failed',error='UI budget exceeded')
                            context.close()
            finally:browser.close()
        report['status']='passed' if len(report['rows'])==len(PROFILES)*len(args.pages) and all(r['status']=='passed' for r in report['rows']) else 'failed'
    except Exception as e:report['error']=str(e)[:500]
    finally:
        if server is not None:server.shutdown();server.server_close()
    print(json.dumps(report,ensure_ascii=False,allow_nan=False));return 0 if report['status']=='passed' else 1

if __name__=='__main__':sys.exit(main())
,source,re.M).group(1))
    need(sorted(groups['rhLocal'])==sorted(p['op'] for p in local if p['op']!='external_engine_job'),'local method coverage mismatch')
    need(sorted(groups['rhMethod'])==sorted(p['job']['operation'] for p in catalog),'method coverage mismatch')
    need(sorted(groups['rhDiscipline'])==sorted(set(disciplines.values())),'discipline coverage mismatch')
    need(sorted(groups['rhRecipe'])==sorted(r['id'] for r in recipes) and groups['rhView']==['plan'],'workflow coverage mismatch')
    for selector in ('details:first-of-type > summary','section:last-of-type details > summary'):
        page.locator(selector).first.click();need(page.locator(selector).first.evaluate('(e)=>e.parentElement.open'),'details failed to expand')
    return ['all-method-links','all-discipline-links','all-recipe-links','expand']


def review(page):
    from playwright.sync_api import expect
    page.locator('#question').fill('Example research question');page.locator('#criteria').fill('Independent studies');page.locator('#create').click()
    page.locator('#source').fill('Fixture');page.locator('#query').fill('Synthetic records');page.locator('#date').fill('2026-12-05')
    ris=''.join(f'TY  - JOUR\nTI  - Study {i}\nDO  - 10.1234/test{i}\nER  - \n\n' for i in range(1,4))
    page.locator('#records').set_input_files({'name':'fixture.ris','mimeType':'text/plain','buffer':ris.encode()});page.locator('#add').click()
    expect(page.locator('#counts')).to_contain_text('识别 3')
    for i in range(1,4):
        page.locator('#list button').nth(i-1).click()
        for stage in ('title','fulltext'):
            page.locator('#stage').select_option(stage)
            for reviewer in ('A','B'):
                page.locator('#reviewer').select_option(reviewer);page.locator('#choice').select_option('include');page.locator('#vote').click()
        for name,value in [('design','trial'),('population','example'),('outcome','log RR'),('effect',str(i)),('se','.5'),('reference','Table 1')]:page.locator('#'+name).fill(value)
        page.locator('#extract').click()
    expect(page.locator('#counts')).to_contain_text('已提取 3')
    page.locator('#meta-ids').fill('1:1,1:2,1:3');page.locator('#meta-preview').click();need(not page.locator('#meta-result').inner_text(),'unconfirmed meta plan accepted')
    page.locator('#meta-confirm').check();page.locator('#meta-preview').click();plan=json.loads(page.locator('#meta-result').inner_text());need(plan['effects']==[1,2,3] and plan['variances']==[.25]*3,'meta values mismatch')
    record=json.loads(download(page,'#meta-project'));need(record['jobs'][0]['operation']=='scipy_meta_paule_mandel','wrong numerical operation')
    trace=json.loads(download(page,'#meta-trace'));need(len(trace['evidence'])==3 and trace['project']==record,'meta provenance mismatch')
    saved=download(page,'#save');page.on('dialog',lambda d:d.accept());page.locator('#restore').set_input_files({'name':'review.json','mimeType':'application/json','buffer':saved});expect(page.locator('#notice')).to_contain_text('已载入项目');expect(page.locator('#counts')).to_contain_text('已提取 3')
    return ['RIS-import','two-role-screening','extraction','meta-confirmation','project-and-trace-export','restore']


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=Path(__file__).resolve().parent.parent);p.add_argument('--chromium');p.add_argument('--isolated-dom',action='store_true');p.add_argument('--pages',nargs='+',choices=tuple(PAGES),default=list(PAGES));p.add_argument('--budget-ms',type=float,default=10000);args=p.parse_args(argv)
    need(math.isfinite(args.budget_ms) and 0<args.budget_ms<=60000,'invalid UI budget');need(len(args.pages)==len(set(args.pages)),'duplicate pages')
    root=args.root.resolve();data=assets(root,args.pages)
    report={'schema':'rhmath-web-ui-audit/1','status':'failed','mode':'isolated-dom' if args.isolated_dom else 'http','pages':args.pages,'budgetMs':args.budget_ms,'assets':{name:hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest() for name,raw in data.items()},'rows':[],'scope':'lightweight pages only; isolated DOM bypasses HTTP loading, not CSP or local-lab integration evidence; excludes scientific engine execution and production network'}
    server=None
    try:
        from playwright.sync_api import sync_playwright
        base=None
        if not args.isolated_dom:
            class Handler(http.server.BaseHTTPRequestHandler):
                def do_GET(self):
                    name=self.path[1:];raw=data.get(name)
                    if raw is None:self.send_error(404);return
                    self.send_response(200);self.send_header('Content-Type',('text/html' if name.endswith('.html') else 'text/javascript')+'; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Content-Security-Policy',CSP);self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw)
                def log_message(self,*unused):pass
            server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
        with sync_playwright() as pw:
            options={'headless':True}
            if args.chromium:options['executable_path']=args.chromium
            browser=pw.chromium.launch(**options);report['chromium']=browser.version
            try:
                for profile,viewport in PROFILES.items():
                    for name in args.pages:
                        context=browser.new_context(viewport=viewport,has_touch=profile=='mobile',accept_downloads=True);page=context.new_page();page.set_default_timeout(int(args.budget_ms));errors=[];external=[];page.on('pageerror',lambda e:errors.append(str(e)[:300]));page.on('request',lambda r:external.append(r.url[:300]) if base is None or not r.url.startswith(base+'/') else None)
                        row={'profile':profile,'page':name,'status':'failed','checks':[],'pageErrors':errors,'externalRequests':external};start=time.monotonic();report['rows'].append(row)
                        try:
                            html,scripts=PAGES[name]
                            if args.isolated_dom:
                                page.set_content(re.sub(r'<script\b[^>]*>\s*</script>','',data[html].decode(),flags=re.I))
                                for script in scripts:page.add_script_tag(content=data[script].decode())
                            else:page.goto(base+'/'+html,wait_until='domcontentloaded')
                            row['checks']=hub(page,root) if name=='hub' else measurement(page) if name=='measurement' else review(page)
                            layout=page.evaluate('()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth})');row['layout']=layout
                            need(layout['scroll']<=layout['width']+2,'horizontal overflow');need(not errors and not external,'browser errors or unexpected network');row['status']='passed'
                        except Exception as e:row['error']=str(e)[:500]
                        finally:
                            row['ms']=round((time.monotonic()-start)*1000,3)
                            if row['ms']>args.budget_ms:row.update(status='failed',error='UI budget exceeded')
                            context.close()
            finally:browser.close()
        report['status']='passed' if len(report['rows'])==len(PROFILES)*len(args.pages) and all(r['status']=='passed' for r in report['rows']) else 'failed'
    except Exception as e:report['error']=str(e)[:500]
    finally:
        if server is not None:server.shutdown();server.server_close()
    print(json.dumps(report,ensure_ascii=False,allow_nan=False));return 0 if report['status']=='passed' else 1

if __name__=='__main__':sys.exit(main())
,source,re.M).group(1))
    expect(get('tool')).to_be_enabled()
    need(get('tool').locator('option').count()==len(presets)+len(templates),'compute catalog mismatch')
    # Check actual Worker execution using supplied data, not default examples.
    get('tool').select_option(str(next(i for i,p in enumerate(presets) if p['op']=='describe')))
    get('data').fill('x,y\n1,2\n2,4\n3,6');get('run').click()
    expect(get('status')).to_contain_text('计算已返回')
    result=json.loads(get('output').text_content())
    need(result['kind']=='descriptive-statistics' and result['totalRows']==3 and [x['mean'] for x in result['columns']]==[2,4],'scientific reference mismatch')
    saved=download(page,'[data-research="export"]');record=json.loads(saved)
    need(record['result']==result and record['schema']=='rhmath-research-record/1' and len(record['inputSha256'])==len(record['resultSha256'])==64,'record fingerprint missing')
    get('data').fill('x,y\n4,8\n5,10');expect(get('export')).to_be_disabled()
    get('record-file').set_input_files({'name':'record.json','mimeType':'application/json','buffer':saved})
    expect(get('status')).to_contain_text('记录指纹一致')
    get('run').click();expect(get('status')).to_contain_text('计算已返回')
    need(json.loads(get('output').text_content())==result,'recomputed result differs')
    # A professional deep link selects a registered manifest, but must not execute Python.
    job=templates[0]['job']
    page.goto(base+'/research-compute.html?rhMethod='+job['operation']+'#rhResearchConsole',wait_until='domcontentloaded')
    expect(get('tool')).to_have_value('external:'+job['operation'])
    get('run').click();expect(get('status')).to_contain_text('尚未执行')
    manifest=json.loads(get('output').text_content());need(manifest['manifest']==job and manifest['status']=='awaiting-external-execution','external manifest mismatch')
    get('project-import').evaluate("(e)=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
    get('project-import').set_input_files({'name':'project.json','mimeType':'application/json','buffer':json.dumps(job).encode()})
    expect(get('project-status')).to_contain_text('已导入并核验')
    loaded=json.loads(get('project-json').input_value());need(loaded['jobs']==[job],'project import changed input')
    exported=json.loads(download(page,'[data-research="project-export"]'));need(exported==loaded,'project roundtrip mismatch')
    get('project-import').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'{}'})
    expect(get('project-status')).to_contain_text('科研项目须包含')
    need(json.loads(get('project-json').input_value())==loaded,'invalid project replaced valid project')
    return ['all-tools','worker-computation','record-export-and-replay','stale-result-invalidation','professional-deep-link','manifest-only','project-roundtrip','invalid-project-rejection']


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=Path(__file__).resolve().parent.parent);p.add_argument('--chromium');p.add_argument('--isolated-dom',action='store_true');p.add_argument('--pages',nargs='+',choices=tuple(PAGES),default=list(PAGES));p.add_argument('--budget-ms',type=float,default=10000);args=p.parse_args(argv)
    need(math.isfinite(args.budget_ms) and 0<args.budget_ms<=60000,'invalid UI budget');need(len(args.pages)==len(set(args.pages)),'duplicate pages')
    root=args.root.resolve();data=assets(root,args.pages)
    report={'schema':'rhmath-web-ui-audit/1','status':'failed','mode':'isolated-dom' if args.isolated_dom else 'http','pages':args.pages,'budgetMs':args.budget_ms,'assets':{name:hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest() for name,raw in data.items()},'rows':[],'scope':'lightweight pages only; isolated DOM bypasses HTTP loading, not CSP or local-lab integration evidence; excludes scientific engine execution and production network'}
    server=None
    try:
        from playwright.sync_api import sync_playwright
        base=None
        if not args.isolated_dom:
            class Handler(http.server.BaseHTTPRequestHandler):
                def do_GET(self):
                    name=self.path[1:];raw=data.get(name)
                    if raw is None:self.send_error(404);return
                    self.send_response(200);self.send_header('Content-Type',('text/html' if name.endswith('.html') else 'text/javascript')+'; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Content-Security-Policy',CSP);self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw)
                def log_message(self,*unused):pass
            server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
        with sync_playwright() as pw:
            options={'headless':True}
            if args.chromium:options['executable_path']=args.chromium
            browser=pw.chromium.launch(**options);report['chromium']=browser.version
            try:
                for profile,viewport in PROFILES.items():
                    for name in args.pages:
                        context=browser.new_context(viewport=viewport,has_touch=profile=='mobile',accept_downloads=True);page=context.new_page();page.set_default_timeout(int(args.budget_ms));errors=[];external=[];page.on('pageerror',lambda e:errors.append(str(e)[:300]));page.on('request',lambda r:external.append(r.url[:300]) if base is None or not r.url.startswith(base+'/') else None)
                        row={'profile':profile,'page':name,'status':'failed','checks':[],'pageErrors':errors,'externalRequests':external};start=time.monotonic();report['rows'].append(row)
                        try:
                            html,scripts=PAGES[name]
                            if args.isolated_dom:
                                page.set_content(re.sub(r'<script\b[^>]*>\s*</script>','',data[html].decode(),flags=re.I))
                                for script in scripts:page.add_script_tag(content=data[script].decode())
                            else:page.goto(base+'/'+html,wait_until='domcontentloaded')
                            row['checks']=hub(page,root) if name=='hub' else measurement(page) if name=='measurement' else review(page)
                            layout=page.evaluate('()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth})');row['layout']=layout
                            need(layout['scroll']<=layout['width']+2,'horizontal overflow');need(not errors and not external,'browser errors or unexpected network');row['status']='passed'
                        except Exception as e:row['error']=str(e)[:500]
                        finally:
                            row['ms']=round((time.monotonic()-start)*1000,3)
                            if row['ms']>args.budget_ms:row.update(status='failed',error='UI budget exceeded')
                            context.close()
            finally:browser.close()
        report['status']='passed' if len(report['rows'])==len(PROFILES)*len(args.pages) and all(r['status']=='passed' for r in report['rows']) else 'failed'
    except Exception as e:report['error']=str(e)[:500]
    finally:
        if server is not None:server.shutdown();server.server_close()
    print(json.dumps(report,ensure_ascii=False,allow_nan=False));return 0 if report['status']=='passed' else 1

if __name__=='__main__':sys.exit(main())
,source,re.M).group(1))
    need(sorted(groups['rhLocal'])==sorted(p['op'] for p in local if p['op']!='external_engine_job'),'local method coverage mismatch')
    need(sorted(groups['rhMethod'])==sorted(p['job']['operation'] for p in catalog),'method coverage mismatch')
    need(sorted(groups['rhDiscipline'])==sorted(set(disciplines.values())),'discipline coverage mismatch')
    need(sorted(groups['rhRecipe'])==sorted(r['id'] for r in recipes) and groups['rhView']==['plan'],'workflow coverage mismatch')
    for selector in ('details:first-of-type > summary','section:last-of-type details > summary'):
        page.locator(selector).first.click();need(page.locator(selector).first.evaluate('(e)=>e.parentElement.open'),'details failed to expand')
    return ['all-method-links','all-discipline-links','all-recipe-links','expand']


def review(page):
    from playwright.sync_api import expect
    page.locator('#question').fill('Example research question');page.locator('#criteria').fill('Independent studies');page.locator('#create').click()
    page.locator('#source').fill('Fixture');page.locator('#query').fill('Synthetic records');page.locator('#date').fill('2026-12-05')
    ris=''.join(f'TY  - JOUR\nTI  - Study {i}\nDO  - 10.1234/test{i}\nER  - \n\n' for i in range(1,4))
    page.locator('#records').set_input_files({'name':'fixture.ris','mimeType':'text/plain','buffer':ris.encode()});page.locator('#add').click()
    expect(page.locator('#counts')).to_contain_text('识别 3')
    for i in range(1,4):
        page.locator('#list button').nth(i-1).click()
        for stage in ('title','fulltext'):
            page.locator('#stage').select_option(stage)
            for reviewer in ('A','B'):
                page.locator('#reviewer').select_option(reviewer);page.locator('#choice').select_option('include');page.locator('#vote').click()
        for name,value in [('design','trial'),('population','example'),('outcome','log RR'),('effect',str(i)),('se','.5'),('reference','Table 1')]:page.locator('#'+name).fill(value)
        page.locator('#extract').click()
    expect(page.locator('#counts')).to_contain_text('已提取 3')
    page.locator('#meta-ids').fill('1:1,1:2,1:3');page.locator('#meta-preview').click();need(not page.locator('#meta-result').inner_text(),'unconfirmed meta plan accepted')
    page.locator('#meta-confirm').check();page.locator('#meta-preview').click();plan=json.loads(page.locator('#meta-result').inner_text());need(plan['effects']==[1,2,3] and plan['variances']==[.25]*3,'meta values mismatch')
    record=json.loads(download(page,'#meta-project'));need(record['jobs'][0]['operation']=='scipy_meta_paule_mandel','wrong numerical operation')
    trace=json.loads(download(page,'#meta-trace'));need(len(trace['evidence'])==3 and trace['project']==record,'meta provenance mismatch')
    saved=download(page,'#save');page.on('dialog',lambda d:d.accept());page.locator('#restore').set_input_files({'name':'review.json','mimeType':'application/json','buffer':saved});expect(page.locator('#notice')).to_contain_text('已载入项目');expect(page.locator('#counts')).to_contain_text('已提取 3')
    return ['RIS-import','two-role-screening','extraction','meta-confirmation','project-and-trace-export','restore']


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=Path(__file__).resolve().parent.parent);p.add_argument('--chromium');p.add_argument('--isolated-dom',action='store_true');p.add_argument('--pages',nargs='+',choices=tuple(PAGES),default=list(PAGES));p.add_argument('--budget-ms',type=float,default=10000);args=p.parse_args(argv)
    need(math.isfinite(args.budget_ms) and 0<args.budget_ms<=60000,'invalid UI budget');need(len(args.pages)==len(set(args.pages)),'duplicate pages')
    root=args.root.resolve();data=assets(root,args.pages)
    report={'schema':'rhmath-web-ui-audit/1','status':'failed','mode':'isolated-dom' if args.isolated_dom else 'http','pages':args.pages,'budgetMs':args.budget_ms,'assets':{name:hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest() for name,raw in data.items()},'rows':[],'scope':'lightweight pages only; isolated DOM bypasses HTTP loading, not CSP or local-lab integration evidence; excludes scientific engine execution and production network'}
    server=None
    try:
        from playwright.sync_api import sync_playwright
        base=None
        if not args.isolated_dom:
            class Handler(http.server.BaseHTTPRequestHandler):
                def do_GET(self):
                    name=self.path[1:];raw=data.get(name)
                    if raw is None:self.send_error(404);return
                    self.send_response(200);self.send_header('Content-Type',('text/html' if name.endswith('.html') else 'text/javascript')+'; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Content-Security-Policy',CSP);self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw)
                def log_message(self,*unused):pass
            server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
        with sync_playwright() as pw:
            options={'headless':True}
            if args.chromium:options['executable_path']=args.chromium
            browser=pw.chromium.launch(**options);report['chromium']=browser.version
            try:
                for profile,viewport in PROFILES.items():
                    for name in args.pages:
                        context=browser.new_context(viewport=viewport,has_touch=profile=='mobile',accept_downloads=True);page=context.new_page();page.set_default_timeout(int(args.budget_ms));errors=[];external=[];page.on('pageerror',lambda e:errors.append(str(e)[:300]));page.on('request',lambda r:external.append(r.url[:300]) if base is None or not r.url.startswith(base+'/') else None)
                        row={'profile':profile,'page':name,'status':'failed','checks':[],'pageErrors':errors,'externalRequests':external};start=time.monotonic();report['rows'].append(row)
                        try:
                            html,scripts=PAGES[name]
                            if args.isolated_dom:
                                page.set_content(re.sub(r'<script\b[^>]*>\s*</script>','',data[html].decode(),flags=re.I))
                                for script in scripts:page.add_script_tag(content=data[script].decode())
                            else:page.goto(base+'/'+html,wait_until='domcontentloaded')
                            row['checks']=hub(page,root) if name=='hub' else measurement(page) if name=='measurement' else review(page)
                            layout=page.evaluate('()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth})');row['layout']=layout
                            need(layout['scroll']<=layout['width']+2,'horizontal overflow');need(not errors and not external,'browser errors or unexpected network');row['status']='passed'
                        except Exception as e:row['error']=str(e)[:500]
                        finally:
                            row['ms']=round((time.monotonic()-start)*1000,3)
                            if row['ms']>args.budget_ms:row.update(status='failed',error='UI budget exceeded')
                            context.close()
            finally:browser.close()
        report['status']='passed' if len(report['rows'])==len(PROFILES)*len(args.pages) and all(r['status']=='passed' for r in report['rows']) else 'failed'
    except Exception as e:report['error']=str(e)[:500]
    finally:
        if server is not None:server.shutdown();server.server_close()
    print(json.dumps(report,ensure_ascii=False,allow_nan=False));return 0 if report['status']=='passed' else 1

if __name__=='__main__':sys.exit(main())
