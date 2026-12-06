"""Actual LibreOffice conversion with controlled fixtures, no production credentials."""
import base64, io, json, os, subprocess, sys, tempfile, zipfile
from pathlib import Path
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
from pptx.util import Inches

worker = Path(__file__).with_name("professional_worker.py")
def call(task, enabled=True):
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp) / "result.json"
        subprocess.run([sys.executable, "-I", "-B", str(worker), str(dest)], input=json.dumps(task).encode(),
                       env=dict(os.environ, RHMATH_ENABLE_OFFICE_RENDER="1" if enabled else "0"),
                       check=True, timeout=110)
        return json.loads(dest.read_text())
def task(kind, data):
    return dict(op="office-pdf", format=kind, data=base64.b64encode(data).decode())
def save(obj):
    buf = io.BytesIO()
    obj.save(buf)
    return buf.getvalue()
d = Document()
d.add_paragraph("Native Writer Fixture")
table = d.add_table(rows=1, cols=1)
table.cell(0,0).text = "Table Cell Fixture"
w = Workbook()
w.active["A1"] = "Native Calc Fixture"
w.active["B2"] = 123
w.active["B3"] = "=SUM(B2:B2)"
p = Presentation()
for text in ("Native Impress First", "Native Impress Second"):
    slide = p.slides.add_slide(p.slide_layouts[6])
    slide.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(1)).text = text
fixtures = [("docx",save(d),["Native Writer Fixture","Table Cell Fixture"],1),
            ("xlsx",save(w),["Native Calc Fixture","123"],1),
            ("pptx",save(p),["Native Impress First","Native Impress Second"],2)]
for kind,data,expected,pages in fixtures:
    r = call(task(kind,data))
    assert r.get("engine") == "LibreOffice", (kind, r)
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp)/"rendered.pdf"
        f.write_bytes(base64.b64decode(r["data"]))
        txt = subprocess.check_output(["pdftotext",str(f),"-"],text=True)
        info = subprocess.check_output(["pdfinfo",str(f)],text=True)
        assert all(x in txt for x in expected), (kind,txt)
        assert int(next(x.split(":")[1] for x in info.splitlines() if x.startswith("Pages:"))) == pages
    assert "error" in call(task(kind,data),False)
def mutate(data, name, content):
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as zin, zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED) as zout:
        for i in zin.infolist():
            if i.filename != name:
                zout.writestr(i,zin.read(i))
        zout.writestr(name,content)
    return out.getvalue()
assert "error" in call(task("docx",mutate(fixtures[0][1],"word/vbaProject.bin",b"not a macro")))
assert "error" in call(task("docx",mutate(fixtures[0][1],"word/_rels/document.xml.rels",b'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="x" Type="x" TargetMode="External" Target="https://example.invalid/"/></Relationships>')))
assert "error" in call(task("xlsx",mutate(fixtures[1][1],"xl/worksheets/sheet1.xml",b'<worksheet><f>WEBSERVICE("https://example.invalid")</f></worksheet>')))
assert "error" in call(task("docx",b"not ZIP"))
assert "error" in call(task("docx",fixtures[1][1]))
print("PASS three native Office renders, text and page counts, default-disabled and unsafe package rejections")

# Native OpenDocument output must be editable and readable as a package.
for kind,data,expected,_ in fixtures:
    t=task(kind,data);t["op"]="office-odf"
    r=call(t);assert r.get("engine")=="LibreOffice",(kind,r)
    ext={"docx":"odt","xlsx":"ods","pptx":"odp"}[kind]
    assert r["filename"]=="converted."+ext
    with zipfile.ZipFile(io.BytesIO(base64.b64decode(r["data"]))) as z:
        assert z.testzip() is None
        content=z.read("content.xml").decode()
        assert all(x in content for x in expected),(kind,expected)
    assert "error" in call(t,False)
    # Store each original part without compression to guarantee a reducible test fixture.
    source=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as zin,zipfile.ZipFile(source,"w",compression=zipfile.ZIP_STORED) as zout:
        for name in zin.namelist():
            zout.writestr(name,zin.read(name))
    packed=task(kind,source.getvalue());packed["op"]="office-compress"
    r=call(packed);assert r.get("engine")=="ZIP",(kind,r)
    result=base64.b64decode(r["data"])
    assert len(result)<len(source.getvalue())
    with zipfile.ZipFile(source) as a,zipfile.ZipFile(io.BytesIO(result)) as b:
        assert a.namelist()==b.namelist()
        assert all(a.read(n)==b.read(n) for n in a.namelist())
print("PASS three OpenDocument conversions and three byte-exact OOXML recompressions")
