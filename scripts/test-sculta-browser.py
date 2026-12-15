"""Actual staged Sculta browser, no real API credentials or production writes."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import functools, json, sys
from playwright.sync_api import sync_playwright, expect

root=Path(sys.argv[1] if len(sys.argv)>1 else 'dist-sculta').resolve()
assert (root/'sculta/vendor/sculta.wasm').is_file()
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' https:; style-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        self.send_header('X-Content-Type-Options','nosniff')
        super().end_headers()
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/sculta/'
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        page=browser.new_page(accept_downloads=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.locator('#run').click()
        expect(page.locator('#status')).to_contain_text('严格检查通过',timeout=30000)
        expect(page.locator('#preview')).to_be_visible()
        expect(page.locator('#export')).to_be_enabled()
        page.locator('#measure').evaluate('(el)=>el.closest("details").open=true')
        page.locator('#measure').click()
        expect(page.locator('#measureStatus')).to_contain_text('模型单位：mm',timeout=30000)
        page.locator('#nominalX').fill('80')
        page.locator('#compare').click()
        expect(page.locator('#measureStatus')).to_contain_text('在公差内')
        with page.expect_download() as receipt:
            page.locator('#saveMeasurement').click()
        assert json.loads(Path(receipt.value.path()).read_bytes())['dimensionCheck']['pass'] is True
        with page.expect_download() as dl:
            page.locator('#export').click()
        data=Path(dl.value.path()).read_bytes()
        assert data[:4]==b'glTF'
        page.locator('#interactive').click()
        expect(page.locator('#viewer canvas')).to_be_visible(timeout=30000)
        expect(page.locator('#resetView')).to_be_enabled()
        page.locator('#resetView').click()
        page.locator('#clipEnabled').evaluate('(el)=>el.closest("details").open=true')
        page.locator('#clipEnabled').check()
        expect(page.locator('#viewerStatus')).to_contain_text('仅观察剖切')
        page.locator('#clipAxis').select_option('z')
        page.locator('#clipReverse').check()
        page.locator('#wireframe').check()
        page.locator('#applyAppearance').click()
        expect(page.locator('#viewerStatus')).to_contain_text('临时预览材质已应用')
        page.locator('#resetAppearance').click()
        page.locator('#clipEnabled').uncheck()
        page.locator('#draw').evaluate('(el)=>el.closest("details").open=true')
        page.locator('#draw').click()
        expect(page.locator('#blueprint')).to_be_visible(timeout=30000)
        with page.expect_download() as drawing:
            page.locator('#saveDrawing').click()
        assert b'<svg' in Path(drawing.value.path()).read_bytes()[:1000]
        # Rendering controls must not alter engine output or invalidate the verified script.
        expect(page.locator('#export')).to_be_enabled()
        page.locator('#commitTransform').evaluate('(el)=>el.closest("details").open=true')
        before_move=page.locator('#code').input_value()
        page.locator('#transformX').fill('5')
        page.once('dialog',lambda d:d.accept())
        page.locator('#commitTransform').click()
        expect(page.locator('#transformStatus')).to_contain_text('变换已写入脚本',timeout=30000)
        assert 'move(5, 0, 0)' in page.locator('#code').input_value()
        page.locator('#undoEdit').click()
        assert page.locator('#code').input_value()==before_move
        page.locator('#run').click()
        expect(page.locator('#status')).to_contain_text('严格检查通过',timeout=30000)
        page.locator('#commitMaterial').evaluate('(el)=>el.closest("details").open=true')
        original_code=page.locator('#code').input_value()
        page.once('dialog',lambda d:d.accept())
        page.locator('#commitMaterial').click()
        expect(page.locator('#materialStatus')).to_contain_text('材质指令已写入脚本',timeout=30000)
        assert 'mat("ruoshui_flange"' in page.locator('#code').input_value()
        page.locator('#undoEdit').click()
        assert page.locator('#code').input_value()==original_code
        expect(page.locator('#export')).to_be_disabled()
        page.locator('#run').click()
        expect(page.locator('#status')).to_contain_text('严格检查通过',timeout=30000)
        page.locator('#meshFile').evaluate('(el)=>el.closest("details").open=true')
        page.locator('#meshFile').set_input_files({'name':'sample.glb','mimeType':'model/gltf-binary','buffer':data})
        page.once('dialog',lambda d:d.accept())
        page.locator('#importMesh').click()
        expect(page.locator('#assetStatus')).to_contain_text('reference.glb',timeout=30000)
        expect(page.locator('#status')).to_contain_text('严格检查通过')
        with page.expect_download() as project:
            page.locator('#saveProject').click()
        raw=Path(project.value.path()).read_bytes()
        assert json.loads(raw)['asset']['name']=='reference.glb'
        page.locator('#projectFile').set_input_files({'name':'copy.json','mimeType':'application/json','buffer':raw})
        page.once('dialog',lambda d:d.accept())
        page.locator('#openProject').click()
        expect(page.locator('#status')).to_contain_text('尚未验证')
        expect(page.locator('#export')).to_be_disabled()
        page.locator('#run').click()
        expect(page.locator('#status')).to_contain_text('严格检查通过',timeout=30000)
        page.locator('#code').fill('units("mm")\na = box(10,20,30)\nb = box(10,20,30) | move(15,0,0)')
        page.locator('#run').click()
        expect(page.locator('#status')).to_contain_text('严格检查通过',timeout=30000)
        page.locator('#sectionQuery').evaluate('(el)=>el.closest("details").open=true')
        page.locator('#sectionZ').fill('5')
        page.locator('#sectionQuery').click()
        expect(page.locator('#queryStatus')).to_contain_text('水平截面已计算',timeout=30000)
        assert abs(json.loads(page.locator('#queryReport').inner_text())['area']-200)<0.001
        page.locator('#clearanceQuery').click()
        expect(page.locator('#queryStatus')).to_contain_text('未检测到相交或贴合',timeout=30000)
        with page.expect_download() as spatial:
            page.locator('#saveQuery').click()
        assert abs(json.loads(Path(spatial.value.path()).read_bytes())['result']['minDistance']-5)<0.001
        old_code=page.locator('#code').input_value()
        page.locator('#code').fill('units("mm")\nreplacement = box(1,2,3)')
        page.locator('#undoEdit').click()
        assert page.locator('#code').input_value()==old_code
        expect(page.locator('#export')).to_be_disabled()
        expect(page.locator('#saveQuery')).to_be_disabled()
        page.locator('#redoEdit').click()
        assert 'replacement' in page.locator('#code').input_value()
        page.locator('#undoEdit').click()
        assert page.locator('#code').input_value()==old_code
        page.locator('#code').fill('invalid = unknown_operation()')
        expect(page.locator('#redoEdit')).to_be_disabled()
        page.locator('#run').click()
        expect(page.locator('#status')).to_contain_text('失败',timeout=30000)
        expect(page.locator('#export')).to_be_disabled()
        expect(page.locator('#saveDrawing')).to_be_disabled()
        expect(page.locator('#clipEnabled')).to_be_disabled()
        assert not errors,errors
        mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        mobile.goto(url)
        mobile.locator('#run').click()
        expect(mobile.locator('#preview')).to_be_visible(timeout=30000)
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        browser.close()
    print('Sculta real Chromium desktop/mobile layout, WASM, GLB, WebGL, project roundtrip and rejection passed')
finally:
    server.shutdown()
