"""Generate bounded native Office packages using established Python libraries."""
import io
import json
import math
import re
import sys

MAX_TEXT = 120000
MAX_INPUT = 350000
MAX_OUTPUT = 8 * 1024 * 1024

def shape(value, keys):
    if type(value) is not dict or set(value) != set(keys.split()):
        raise ValueError("unexpected document fields")

def text(value, limit=2000):
    if type(value) is not str or not value.strip() or len(value) > limit or any(ord(c) < 32 and c not in "\n\t" or 0xD800 <= ord(c) <= 0xDFFF or ord(c) in (0xFFFE, 0xFFFF) for c in value):
        raise ValueError("invalid text")
    return value

def array(value, low, high):
    if type(value) is not list or not low <= len(value) <= high:
        raise ValueError("array limit")
    return value

def word(spec):
    from docx import Document
    from docx.shared import Pt, Cm
    from docx.oxml.ns import qn
    shape(spec, "title blocks")
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin = sec.bottom_margin = Cm(2.5)
    sec.left_margin = sec.right_margin = Cm(2.5)
    for name in ("Normal", "Title", "Heading 1", "Heading 2"):
        style = doc.styles[name]
        style.font.name = "Arial"
        style._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "宋体")
    doc.styles["Normal"].font.size = Pt(11)
    doc.styles["Normal"].paragraph_format.space_after = Pt(6)
    doc.add_heading(text(spec["title"], 120), 0)
    for block in array(spec["blocks"], 1, 150):
        if type(block) is not dict:
            raise ValueError("block type")
        kind = block.get("kind")
        if kind in ("heading", "paragraph"):
            shape(block, "kind text")
            value = text(block["text"])
            if kind == "heading":
                doc.add_heading(value, 1)
            else:
                doc.add_paragraph(value)
        elif kind == "table":
            shape(block, "kind rows")
            rows = array(block["rows"], 2, 50)
            width = len(array(rows[0], 1, 8))
            table = doc.add_table(rows=0, cols=width)
            table.style = "Light Shading Accent 1"
            for row in rows:
                cells = table.add_row().cells
                for i, value in enumerate(array(row, width, width)):
                    cells[i].text = text(value, 250)
        else:
            raise ValueError("unsupported Word block")
    result = io.BytesIO()
    doc.save(result)
    data = result.getvalue()
    checked = Document(io.BytesIO(data))
    if checked.paragraphs[0].text != spec["title"]:
        raise ValueError("Word reopen mismatch")
    return data

def excel(spec):
    from openpyxl import Workbook, load_workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.utils import get_column_letter, column_index_from_string
    shape(spec, "sheets")
    wb = Workbook()
    wb.remove(wb.active)
    seen = set()
    for sheet in array(spec["sheets"], 1, 6):
        shape(sheet, "name rows")
        name = text(sheet["name"], 31)
        if re.search(r"[\[\]:*?/\\]", name) or name.strip("'") != name or name.casefold() in seen:
            raise ValueError("invalid sheet name")
        seen.add(name.casefold())
        ws = wb.create_sheet(name)
        rows = array(sheet["rows"], 2, 200)
        width = len(array(rows[0], 1, 20))
        for i, row in enumerate(rows, 1):
            for j, value in enumerate(array(row, width, width), 1):
                cell = ws.cell(i, j)
                if type(value) is dict:
                    shape(value, "formula")
                    formula = text(value["formula"], 60)
                    m = re.fullmatch(r"(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-T])([1-9]\d{0,2}):([A-T])([1-9]\d{0,2})\)", formula)
                    if not m or not (1 <= int(m[3]) <= int(m[5]) < i) or not (1 <= column_index_from_string(m[2]) <= column_index_from_string(m[4]) <= width):
                        raise ValueError("formula must reference earlier rows of same sheet")
                    cell.value = "=" + formula
                elif type(value) is str:
                    cell.value = text(value, 500) if value else ""
                    cell.data_type = "s"
                elif value is None or type(value) is bool:
                    cell.value = value
                elif type(value) in (int, float) and math.isfinite(value) and abs(value) <= 1e12:
                    cell.value = value
                else:
                    raise ValueError("invalid cell")
                if i == 1:
                    cell.font = Font(bold=True, color="FFFFFF")
                    cell.fill = PatternFill("solid", fgColor="234E70")
                cell.alignment = Alignment(vertical="top", wrap_text=True)
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions
        for j in range(1, width+1):
            ws.column_dimensions[get_column_letter(j)].width = 18
    result = io.BytesIO()
    wb.save(result)
    data = result.getvalue()
    checked = load_workbook(io.BytesIO(data), data_only=False)
    if checked.sheetnames != wb.sheetnames:
        raise ValueError("Excel reopen mismatch")
    checked.close()
    return data

def powerpoint(spec):
    from pptx import Presentation
    from pptx.util import Inches, Pt
    from pptx.dml.color import RGBColor
    from pptx.chart.data import CategoryChartData
    from pptx.enum.chart import XL_CHART_TYPE
    if type(spec) is not dict or not {"title", "slides"} <= set(spec) <= {"title", "slides", "theme"}:
        raise ValueError("invalid presentation fields")
    theme = spec.get("theme", "academic")
    if theme not in ("academic", "business"):
        raise ValueError("invalid presentation theme")
    background, accent = ("F5F8FB", "173A52") if theme == "academic" else ("F5FAF8", "264653")
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    title = text(spec["title"], 80)
    slides = array(spec["slides"], 1, 30)
    for index, item in enumerate(slides, 1):
        if type(item) is not dict or not {"title", "bullets"} <= set(item) <= {"title", "bullets", "chart"}:
            raise ValueError("invalid slide fields")
        slide = prs.slides.add_slide(prs.slide_layouts[6])
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = RGBColor.from_string(background)
        def box(x, y, w, h, value, size, color, bold=False):
            tf = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)).text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = value
            p.font.size = Pt(size)
            p.font.bold = bold
            p.font.color.rgb = RGBColor.from_string(color)
        box(.65,.35,12,.45,title,16,"56738A")
        box(.65,.95,12,1.25,text(item["title"],60),30,accent,True)
        has_chart = "chart" in item
        for i, bullet in enumerate(array(item["bullets"], 1, 4 if has_chart else 5)):
            box(.85,2.25+i*(1.08 if has_chart else .88),5.3 if has_chart else 11.7,1.02 if has_chart else .83,"• "+text(bullet,42 if has_chart else 65),18 if has_chart else 20,"243746")
        if has_chart:
            chart = item["chart"]
            shape(chart, "kind title categories values")
            if chart["kind"] not in ("column", "line"):
                raise ValueError("unsupported chart type")
            def chart_label(value, limit):
                label = text(value, limit)
                if re.match(r"^\s*(?:[=+@-]|(?:https?|ftp|file|mailto|internal|external):)", label, re.I):
                    raise ValueError("chart label may not be a formula or hyperlink")
                return label
            categories = [chart_label(v, 30) for v in array(chart["categories"], 2, 10)]
            chart_title = chart_label(chart["title"], 60)
            values = array(chart["values"], len(categories), len(categories))
            if any(type(v) not in (int, float) or not math.isfinite(v) or abs(v) > 1e12 for v in values):
                raise ValueError("invalid chart values")
            data = CategoryChartData()
            data.categories = categories
            data.add_series(chart_title, values)
            native = slide.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED if chart["kind"] == "column" else XL_CHART_TYPE.LINE, Inches(6.35), Inches(2.25), Inches(6.25), Inches(4.35), data).chart
            native.has_title = True
            native.chart_title.text_frame.text = chart_title
        box(.65,7.02,12,.35,str(index)+" / "+str(len(slides)),12,"56738A")
    result = io.BytesIO()
    prs.save(result)
    data = result.getvalue()
    if len(Presentation(io.BytesIO(data)).slides) != len(slides):
        raise ValueError("PowerPoint reopen mismatch")
    return data

def generate(target, spec):
    raw = json.dumps(spec, ensure_ascii=False, allow_nan=False)
    if len(raw.encode("utf-8")) > MAX_INPUT or len(raw) > MAX_TEXT:
        raise ValueError("document budget")
    builders = {"docx": word, "xlsx": excel, "pptx": powerpoint}
    if target not in builders:
        raise ValueError("unsupported target")
    data = builders[target](spec)
    if not 0 < len(data) <= MAX_OUTPUT:
        raise ValueError("output budget")
    return data

if __name__ == "__main__":
    raw = sys.stdin.buffer.read(MAX_INPUT+1)
    if len(raw) > MAX_INPUT:
        raise ValueError("input budget")
    sys.stdout.buffer.write(generate(sys.argv[1], json.loads(raw)))
