"""Exercise the actual isolated Office worker; reopen each package independently."""
import io
import json
import subprocess
import sys
import zipfile
from pathlib import Path
from docx import Document
from openpyxl import load_workbook
from pptx import Presentation

WORKER = Path(__file__).with_name("office_worker.py")

def call(target, spec, valid=True):
    result = subprocess.run([sys.executable, "-I", "-B", str(WORKER), target], input=json.dumps(spec, ensure_ascii=False).encode(), capture_output=True, timeout=20)
    if not valid:
        assert result.returncode != 0 and not result.stdout, target
        return None
    assert result.returncode == 0, result.stderr.decode()
    with zipfile.ZipFile(io.BytesIO(result.stdout)) as z:
        assert z.testzip() is None and "[Content_Types].xml" in z.namelist()
        assert not any("vbaproject" in name.lower() for name in z.namelist())
    return result.stdout

word = {"title":"数学报告", "blocks":[{"kind":"heading","text":"实验"},{"kind":"paragraph","text":"函数 x² 的样本"},{"kind":"table","rows":[["项目","结果"],["A","12"]]}]}
excel = {"sheets":[{"name":"测量", "rows":[["项目","数值"],["A",12],["B",18],["合计",{"formula":"SUM(B2:B3)"}],["=HYPERLINK(\"https://example.com\")",0]]},{"name":"备注","rows":[["备注"],["原始数据"]]}]}
ppt = {"title":"科研汇报","slides":[{"title":"实验目的","bullets":["观察样本","记录结果"]},{"title":"结论","bullets":["需继续复核"]}]}
doc = Document(io.BytesIO(call("docx",word)))
assert doc.paragraphs[0].text == "数学报告" and doc.paragraphs[2].text == "函数 x² 的样本"
assert doc.tables[0].cell(1,1).text == "12"
book = load_workbook(io.BytesIO(call("xlsx",excel)), data_only=False)
assert book.sheetnames == ["测量","备注"] and book["测量"]["B2"].value == 12
assert book["测量"]["B4"].value == "=SUM(B2:B3)" and book["测量"]["B4"].data_type == "f"
assert book["测量"]["A5"].data_type == "s" and book["测量"]["A5"].value.startswith("=HYPERLINK")
book.close()
slides = Presentation(io.BytesIO(call("pptx",ppt)))
assert len(slides.slides) == 2
assert any("记录结果" in shape.text for shape in slides.slides[0].shapes if shape.has_text_frame)
for target, spec in [
    ("docx", {"title":"x","blocks":[{"kind":"script","text":"x"}]}),
    ("docx", {"title":"x","blocks":[{"kind":"table","rows":[["a","b"],["c"]]}]}),
    ("xlsx", {"sheets":[{"name":"x","rows":[["a"],[{"formula":"WEBSERVICE(A1)"}]]}]}),
    ("xlsx", {"sheets":[{"name":"x","rows":[["a"],[{"formula":"SUM(A1:A2)"}]]}]}),
    ("xlsx", {"sheets":[{"name":"x/y","rows":[["a"],[1]]}]}),
    ("pptx", {"title":"x","slides":[{"title":"x","bullets":["a"*66]}]}),
    ("pptx", {"title":"x","slides":[{"title":"x","bullets":["a"],"code":"x"}]}),
    ("pdf", word),
]:
    call(target,spec,False)
print("Office native subprocess: 3 real packages reopened, 8 invalid specs rejected")

# Editable chart and two-column presentation layouts.
import copy
chart_spec = {"title":"数据报告","theme":"business","slides":[
    {"title":"实验结果","bullets":["样本比较","根据真实数据绘图"],"chart":{"kind":"column","title":"测量值","categories":["甲","乙","丙"],"values":[2,4,6]}},
    {"title":"变化趋势","bullets":["样本趋势"],"chart":{"kind":"line","title":"趋势","categories":["甲","乙","丙"],"values":[2,4,6]}}
]}
chart_bytes = call("pptx", chart_spec)
chart_deck = Presentation(io.BytesIO(chart_bytes))
charts = [shape.chart for slide in chart_deck.slides for shape in slide.shapes if shape.has_chart]
assert len(charts) == 2 and all(tuple(c.series[0].values) == (2,4,6) for c in charts)
for bad in ['=WEBSERVICE("https://example.com")','https://example.com','@SUM(A1)']:
    bad_spec = copy.deepcopy(chart_spec)
    bad_spec["slides"][0]["chart"]["title"] = bad
    call("pptx", bad_spec, False)
print("Office native charts: two editable charts; three unsafe chart labels rejected")
# Optional fixed fixture export for an administrator's independent LibreOffice acceptance.
if len(sys.argv) == 3 and sys.argv[1] == "--fixtures-dir":
    fixture_dir = Path(sys.argv[2])
    fixture_dir.mkdir(parents=True, exist_ok=True)
    (fixture_dir / "sample.pptx").write_bytes(chart_bytes)
