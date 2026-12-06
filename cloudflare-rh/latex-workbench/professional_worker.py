"""Bounded adapters for a trusted private operator, not a public sandbox."""
import base64
import contextlib
import copy
import json
import math
import os
import xml.etree.ElementTree as ET
import re
import resource
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

LIMIT = 4 * 1024 * 1024
OUT = 8 * 1024 * 1024
FORMATS = {"markdown": ("md", "markdown-raw_html-raw_tex"), "latex": ("tex", "latex"), "html": ("html", "html"), "docx": ("docx", "docx"), "odt": ("odt", "odt"), "epub": ("epub", "epub3")}
SAGE = """import json,sys
from sage.all import matrix,ZZ
A=matrix(ZZ,json.load(sys.stdin))
D,U,V=A.smith_form()
assert U*A*V==D and abs(U.det())==1 and abs(V.det())==1
print(json.dumps({k:[[str(x) for x in r] for r in m.rows()] for k,m in [('D',D),('U',U),('V',V)]}))
"""

def fields(t, *names):
    if set(t) != {"op", *names}:
        raise ValueError("unexpected fields")

def run(args, root, data=None, timeout=35):
    p = subprocess.run(args, input=data, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=timeout, check=True)
    if len(p.stdout) > OUT:
        raise ValueError("output limit")
    return p.stdout

def input_file(t, ext, root):
    value = t["data"]
    if not isinstance(value, str) or len(value) > 4 * ((LIMIT + 2) // 3):
        raise ValueError("input limit")
    data = base64.b64decode(value, validate=True)
    if not 0 < len(data) <= LIMIT:
        raise ValueError("input limit")
    path = root / ("input." + ext)
    path.write_bytes(data)
    if ext in ("docx", "odt"):
        with zipfile.ZipFile(path) as z:
            rows = z.infolist()
            if len(rows) > 512 or sum(i.file_size for i in rows) > 64 * 1024 * 1024 or any(i.flag_bits & 1 or "vbaproject" in i.filename.lower() for i in rows):
                raise ValueError("archive limit")
    return path

def artifact(engine, filename, data, scope):
    if not 0 < len(data) <= OUT:
        raise ValueError("output limit")
    return {"engine": engine, "filename": filename, "data": base64.b64encode(data).decode("ascii"), "scope": scope}

def perform(t, root):
    if not isinstance(t, dict):
        raise ValueError("invalid request")
    op = t.get("op")
    if op == "portrait-selfie":
        fields(t, "format", "data")
        import hashlib
        import io
        import numpy as np
        from PIL import Image, ImageOps
        expected = "191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b"
        model_path = os.environ.get("RHMATH_SELFIE_MODEL", "")
        if not model_path:
            raise ValueError("selfie inference disabled")
        with open(model_path, "rb") as f:
            model_bytes = f.read(249538)
        if len(model_bytes) != 249537 or hashlib.sha256(model_bytes).hexdigest() != expected:
            raise ValueError("official selfie model digest mismatch")
        fmt = t["format"]
        if fmt not in ("png", "jpg"):
            raise ValueError("unsupported image")
        src = input_file(t, fmt, root)
        Image.MAX_IMAGE_PIXELS = 2000000
        with Image.open(src) as raw:
            if raw.format != ("PNG" if fmt == "png" else "JPEG") or getattr(raw, "n_frames", 1) != 1 or not 0 < raw.width * raw.height <= 2000000 or max(raw.size) > 4096:
                raise ValueError("image dimensions or format")
            image = ImageOps.exif_transpose(raw).convert("RGBA")
        rgb = Image.new("RGB", image.size, (255, 255, 255))
        rgb.paste(image, mask=image.getchannel("A"))
        pixels = np.asarray(rgb.resize((256, 256), Image.Resampling.BILINEAR), dtype=np.float32)[None, :, :, :] / np.float32(255)
        from ai_edge_litert.interpreter import Interpreter
        interpreter = Interpreter(model_content=model_bytes, num_threads=1)
        interpreter.allocate_tensors()
        inputs, outputs = interpreter.get_input_details(), interpreter.get_output_details()
        if len(inputs) != 1 or len(outputs) != 1 or tuple(inputs[0]["shape"]) != (1,256,256,3) or tuple(outputs[0]["shape"]) != (1,256,256,1) or inputs[0]["dtype"] != np.float32 or outputs[0]["dtype"] != np.float32:
            raise ValueError("official selfie tensor contract mismatch")
        interpreter.set_tensor(inputs[0]["index"], np.ascontiguousarray(pixels))
        interpreter.invoke()
        mask = interpreter.get_tensor(outputs[0]["index"])
        if mask.shape != (1,256,256,1) or mask.dtype != np.float32 or not np.isfinite(mask).all() or np.any(mask < -1e-6) or np.any(mask > 1+1e-6):
            raise ValueError("invalid selfie probabilities")
        mask = Image.fromarray(np.rint(np.clip(mask[0,:,:,0],0,1)*255).astype(np.uint8)).resize(image.size, Image.Resampling.BILINEAR)
        alpha = (np.asarray(image.getchannel("A"), dtype=np.uint16)*np.asarray(mask, dtype=np.uint16)+127)//255
        image.putalpha(Image.fromarray(alpha.astype(np.uint8)))
        out = io.BytesIO()
        image.save(out, format="PNG")
        return artifact("LiteRT", "portrait-selfie.png", out.getvalue(), "Google MediaPipe Selfie Segmenter square v1, Apache-2.0, foreground probability only; inspect boundaries and hair; not identity recognition. Model SHA-256: "+expected)
    if op == "portrait-mask":
        fields(t, "format", "data")
        # Administrator-owned, audited ONNX model only; never accept model/URL from request.
        import hashlib
        import io
        import numpy as np
        import onnx
        import onnxruntime as ort
        from PIL import Image, ImageOps
        model_path = os.environ.get("RHMATH_PORTRAIT_MODEL", "")
        expected = os.environ.get("RHMATH_PORTRAIT_SHA256", "")
        if not model_path or not re.fullmatch(r"[0-9a-f]{64}", expected):
            raise ValueError("portrait inference disabled")
        with open(model_path, "rb") as f:
            model_bytes = f.read(32*1024*1024+1)
        if not 0 < len(model_bytes) <= 32*1024*1024 or hashlib.sha256(model_bytes).hexdigest() != expected:
            raise ValueError("model digest mismatch")
        model = onnx.load_model_from_string(model_bytes)
        if model.functions or model.training_info or any(x.domain not in ("", "ai.onnx") for x in model.opset_import):
            raise ValueError("unsupported model")
        tensors = list(model.graph.initializer)
        if model.graph.sparse_initializer:
            raise ValueError("unsupported sparse model")
        for node in model.graph.node:
            if node.domain not in ("", "ai.onnx"):
                raise ValueError("custom operators disabled")
            for a in node.attribute:
                if a.type not in (onnx.AttributeProto.FLOAT, onnx.AttributeProto.INT, onnx.AttributeProto.STRING, onnx.AttributeProto.TENSOR, onnx.AttributeProto.FLOATS, onnx.AttributeProto.INTS, onnx.AttributeProto.STRINGS, onnx.AttributeProto.TENSORS):
                    raise ValueError("unsupported attribute")
                if a.type == onnx.AttributeProto.TENSOR:
                    tensors.append(a.t)
                if a.type == onnx.AttributeProto.TENSORS:
                    tensors.extend(a.tensors)
        if any(x.data_location == onnx.TensorProto.EXTERNAL or x.external_data for x in tensors):
            raise ValueError("external tensor data disabled")
        fmt=t["format"]
        if fmt not in ("png","jpg"):
            raise ValueError("unsupported image")
        src=input_file(t,fmt,root)
        Image.MAX_IMAGE_PIXELS=2000000
        with Image.open(src) as raw:
            if raw.format != ("PNG" if fmt=="png" else "JPEG") or getattr(raw,"n_frames",1)!=1 or not 0<raw.width*raw.height<=2000000 or max(raw.size)>4096:
                raise ValueError("image dimensions or format")
            image=ImageOps.exif_transpose(raw).convert("RGBA")
        rgb=Image.new("RGB",image.size,(255,255,255))
        rgb.paste(image,mask=image.getchannel("A"))
        pixels=np.asarray(rgb.resize((256,256),Image.Resampling.BILINEAR),dtype=np.float32)/255
        tensor=np.ascontiguousarray(pixels.transpose(2,0,1)[None,:,:,:])
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=1
        opts.inter_op_num_threads=1
        opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
        session=ort.InferenceSession(model_bytes,sess_options=opts,providers=["CPUExecutionProvider"])
        inputs,outputs=session.get_inputs(),session.get_outputs()
        if len(inputs)!=1 or len(outputs)!=1 or inputs[0].type!="tensor(float)" or outputs[0].type!="tensor(float)" or inputs[0].shape!=[1,3,256,256] or outputs[0].shape!=[1,1,256,256]:
            raise ValueError("model tensor contract mismatch")
        mask=session.run([outputs[0].name],{inputs[0].name:tensor})[0]
        if mask.shape!=(1,1,256,256) or mask.dtype!=np.float32 or not np.isfinite(mask).all() or np.any(mask<0) or np.any(mask>1):
            raise ValueError("invalid mask probabilities")
        mask=Image.fromarray(np.rint(mask[0,0]*255).astype(np.uint8)).resize(image.size,Image.Resampling.BILINEAR)
        alpha=(np.asarray(image.getchannel("A"),dtype=np.uint16)*np.asarray(mask,dtype=np.uint16)+127)//255
        image.putalpha(Image.fromarray(alpha.astype(np.uint8)))
        out=io.BytesIO()
        image.save(out,format="PNG")
        return artifact("ONNX Runtime","portrait-mask.png",out.getvalue(),"Administrator-configured probability mask, not identity recognition. Quality depends on reviewed model; inspect result. Model SHA-256: "+expected)
    if op == "pdf-verify-signature":
        fields(t, "data")
        src = input_file(t, "pdf", root)
        # -I excludes sibling imports; invoke the fixed local CLI, never user code.
        worker = Path(__file__).resolve().with_name("pdf_signature.py")
        data = run([sys.executable, "-I", "-B", str(worker), "verify", str(src)], root, timeout=45)
        report = json.loads(data)
        if report.get("schema") != "rhmath-pdf-signature-v1" or len(data) > 120000:
            raise ValueError("invalid signature report")
        return artifact("pyHanko", "signature-report.json", data, "Offline cryptographic integrity and coverage only; identity, revocation, timestamp and legal validity not certified.")
    if op == "office-compress":
        fields(t, "format", "data")
        ext = t["format"]
        main = {"docx":"word/document.xml","xlsx":"xl/workbook.xml","pptx":"ppt/presentation.xml"}
        if ext not in main:
            raise ValueError("unsupported package")
        src = input_file(t, ext, root)
        dest = root / ("compressed." + ext)
        with zipfile.ZipFile(src) as original:
            entries = original.infolist()
            names = [i.filename for i in entries]
            if len(entries)>1000 or len(set(names))!=len(names) or sum(i.file_size for i in entries)>32*1024*1024 or not {main[ext],"[Content_Types].xml","_rels/.rels"}.issubset(names):
                raise ValueError("invalid package or archive limit")
            with zipfile.ZipFile(dest,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as packed:
                packed.comment = original.comment
                for i in entries:
                    n=i.filename
                    if i.flag_bits&1 or i.file_size>8*1024*1024 or n.startswith("/") or "\\" in n or any(p in (".","..") for p in n.split("/")) or (i.external_attr>>16)&0o170000==0o120000 or any(x in n.lower() for x in ("_xmlsignatures/","vbaproject","vbadata","activex","embeddings/")):
                        raise ValueError("unsupported archive feature")
                    data=original.read(i)
                    if len(data)!=i.file_size:
                        raise ValueError("entry size mismatch")
                    if n.lower().endswith((".xml",".rels")):
                        text=data.decode("utf-8-sig",errors="strict")
                        if re.search(r"<!DOCTYPE|<!ENTITY|digital-signature|macroenabled|vbaProject|TargetMode\s*=\s*['\"]External",text,re.I) or "\x00" in text:
                            raise ValueError("unsupported XML feature")
                    packed.writestr(copy.copy(i),data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
            with zipfile.ZipFile(dest) as check:
                if check.namelist()!=names or any(check.read(i.filename)!=original.read(i) for i in entries):
                    raise ValueError("archive roundtrip mismatch")
        if dest.stat().st_size>=src.stat().st_size:
            raise ValueError("no size reduction")
        return artifact("ZIP",dest.name,dest.read_bytes(),"Lossless ZIP recompression: every OOXML entry compared byte for byte. No image quality reduction. Not a malware scan.")
    if op in ("office-pdf", "office-odf"):
        fields(t, "format", "data")
        if os.environ.get("RHMATH_ENABLE_OFFICE_RENDER") != "1":
            raise ValueError("Office rendering disabled")
        ext = t["format"]
        formats = {"docx": ("word/document.xml", "writer_pdf_Export"),
                   "xlsx": ("xl/workbook.xml", "calc_pdf_Export"),
                   "pptx": ("ppt/presentation.xml", "impress_pdf_Export")}
        if ext not in formats:
            raise ValueError("unsupported Office format")
        main_part, export = formats[ext]
        target, export = {"docx":("odt","writer8"),"xlsx":("ods","calc8"),"pptx":("odp","impress8")}[ext] if op=="office-odf" else ("pdf",export)
        src = input_file(t, ext, root)
        # Defense in depth, not a sandbox. Operator must isolate service and block network egress.
        with zipfile.ZipFile(src) as z:
            entries = z.infolist()
            names = [i.filename for i in entries]
            if len(entries) > 1000 or len(set(names)) != len(names) or sum(i.file_size for i in entries) > 32 * 1024 * 1024:
                raise ValueError("archive budget")
            if main_part not in names or "[Content_Types].xml" not in names or "_rels/.rels" not in names:
                raise ValueError("missing OOXML parts")
            for i in entries:
                n = i.filename
                low = n.lower()
                if (i.flag_bits & 1 or i.file_size > 8 * 1024 * 1024 or n.startswith("/") or "\\" in n or
                    any(s in ("..", ".") for s in n.split("/")) or
                    (i.external_attr >> 16) & 0o170000 == 0o120000 or
                    any(s in low for s in ("vbaproject", "vbadata", "activex", "embeddings/", "externallinks/", "connections.xml", "querytables/", "customui/", "oleobject"))):
                    raise ValueError("unsupported archive feature")
                if low.endswith((".xml", ".rels")):
                    text = z.read(i).decode("utf-8-sig", errors="strict")
                    if re.search(r"<!DOCTYPE|<!ENTITY", text, re.I) or "\x00" in text:
                        raise ValueError("unsafe XML")
                    xml = ET.fromstring(text)
                    for e in xml.iter():
                        tag = e.tag.rsplit("}", 1)[-1]
                        if tag == "Relationship" and (e.get("TargetMode", "").lower() == "external" or re.match(r"^[a-z][a-z0-9+.-]*:|^//", e.get("Target", ""), re.I)):
                            raise ValueError("external relationship")
                        if tag in ("instrText", "fldSimple", "externalData", "oleObject", "object", "control", "attachedTemplate"):
                            raise ValueError("active field or embedded object unsupported")
                        if tag in ("f", "formula", "formula1", "formula2", "definedName"):
                            s = e.text or ""
                            if re.search(r"[\[\]|;\"']|https?:|file:|\\", s, re.I) or any(fn.upper() not in {"SUM","AVERAGE","MIN","MAX","COUNT","PRODUCT","MEDIAN","STDEV","VAR","ROUND","ABS","IF"} for fn in re.findall(r"([A-Za-z_][\w.]*)\s*\(", s)):
                                raise ValueError("unsupported formula or name")
                        if tag in ("Override", "Default") and re.search(r"macroenabled|vba|activex", e.get("ContentType", ""), re.I):
                            raise ValueError("active content type")
        profile = root / "lo-profile"
        user_dir = profile / "user"
        user_dir.mkdir(parents=True)
        (user_dir / "registrymodifications.xcu").write_text(
            '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry">'
            '<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>'
            '<item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item></oor:items>', encoding="utf-8")
        out = root / "office-output"
        out.mkdir()
        run(["libreoffice", "-env:UserInstallation=" + profile.as_uri(), "--headless", "--nologo",
             "--nodefault", "--norestore", "--convert-to", target + ":" + export, "--outdir", str(out), str(src)], root, timeout=90)
        dest = out / ("input." + target)
        if not dest.is_file() or dest.is_symlink() or not 0 < dest.stat().st_size <= OUT:
            raise ValueError("missing or oversized PDF")
        data = dest.read_bytes()
        if op == "office-odf":
            types={"odt":"application/vnd.oasis.opendocument.text","ods":"application/vnd.oasis.opendocument.spreadsheet","odp":"application/vnd.oasis.opendocument.presentation"}
            with zipfile.ZipFile(dest) as z:
                entries=z.infolist()
                if len(entries)>1500 or sum(i.file_size for i in entries)>32*1024*1024 or z.testzip() is not None or z.read("mimetype").decode("ascii")!=types[target]:
                    raise ValueError("invalid ODF package")
                content=z.read("content.xml").decode("utf-8",errors="strict")
                if re.search(r"<!DOCTYPE|<!ENTITY",content,re.I):
                    raise ValueError("unexpected ODF XML")
                ET.fromstring(content)
            return artifact("LibreOffice","converted."+target,data,"Native editable OpenDocument conversion; layout, formula and feature compatibility require review.")
        if not data.startswith(b"%PDF-"):
            raise ValueError("invalid PDF")
        info = run(["pdfinfo", str(dest)], root, timeout=10).decode("utf-8", "replace")
        m = re.search(r"^Pages:\s+(\d+)\s*$", info, re.M)
        if not m or not 1 <= int(m[1]) <= 60:
            raise ValueError("page limit")
        return artifact("LibreOffice", "converted.pdf", data, "Native LibreOffice PDF rendering; fonts, pagination, charts and formula results may differ from Microsoft Office. Review required.")
    if op in ("pdf-encrypt", "pdf-decrypt"):
        import pikepdf
        def password(value, new=False):
            if not isinstance(value, str) or not value or len(value.encode("utf-8")) > 127 or any(ord(c) < 32 or ord(c) == 127 for c in value):
                raise ValueError("invalid password")
            if new and not re.fullmatch(r"[!-~]{12,64}", value):
                raise ValueError("new passwords must be 12–64 printable ASCII characters without spaces")
            return value
        if op == "pdf-encrypt":
            fields(t, "data", "userPassword", "ownerPassword")
            user = password(t["userPassword"], True)
            owner = password(t["ownerPassword"], True)
            if user == owner:
                raise ValueError("distinct passwords required")
            supplied = ""
            encryption = pikepdf.Encryption(owner=owner, user=user, R=6, aes=True, metadata=True)
            name = "encrypted.pdf"
        else:
            fields(t, "data", "ownerPassword")
            supplied = password(t["ownerPassword"])
            encryption = False
            name = "decrypted.pdf"
        src = input_file(t, "pdf", root)
        if not src.read_bytes().startswith(b"%PDF-"):
            raise ValueError("invalid PDF")
        dest = root / name
        with pikepdf.open(src, password=supplied, attempt_recovery=False) as pdf:
            if not 1 <= len(pdf.pages) <= 100:
                raise ValueError("page limit")
            if op == "pdf-encrypt" and pdf.is_encrypted:
                raise ValueError("already encrypted")
            if op == "pdf-decrypt" and (not pdf.is_encrypted or not pdf.owner_password_matched):
                raise ValueError("owner authorization required")
            pages = len(pdf.pages)
            # Rewriting invalidates existing signatures; refuse detected signatures.
            if "/Perms" in pdf.Root or any(isinstance(obj, pikepdf.Dictionary) and (obj.get("/Type") == pikepdf.Name("/Sig") or obj.get("/FT") == pikepdf.Name("/Sig")) for obj in pdf.objects):
                raise ValueError("signed PDF unsupported")
            pdf.save(dest, encryption=encryption)
        if not 0 < dest.stat().st_size <= OUT:
            raise ValueError("output limit")
        with pikepdf.open(dest, password=owner if op == "pdf-encrypt" else "", attempt_recovery=False) as check:
            if len(check.pages) != pages or check.is_encrypted != (op == "pdf-encrypt"):
                raise ValueError("PDF reopen mismatch")
            if op == "pdf-encrypt" and (not check.owner_password_matched or check.encryption.R != 6 or check.encryption.bits != 256):
                raise ValueError("unexpected encryption")
        if op == "pdf-encrypt":
            with pikepdf.open(dest, password=user, attempt_recovery=False) as check:
                if not check.user_password_matched or len(check.pages) != pages:
                    raise ValueError("user password reopen mismatch")
            try:
                with pikepdf.open(dest, password="", attempt_recovery=False):
                    raise ValueError("encrypted output opened without password")
            except pikepdf.PasswordError:
                pass
        return artifact("pikepdf", name, dest.read_bytes(), "PDF password protection or owner-authorized decryption; pages reopened, not a digital signature or integrity guarantee.")
    if op == "office":
        fields(t, "target", "spec")
        target = t["target"]
        if target not in ("docx", "xlsx", "pptx"):
            raise ValueError("unsupported Office target")
        worker = Path(__file__).resolve().with_name("office_worker.py")
        data = run([sys.executable, "-I", "-B", str(worker), target], root, json.dumps(t["spec"], ensure_ascii=False, allow_nan=False).encode("utf-8"), timeout=45)
        return artifact("Office", "document." + target, data, "Native editable Office package reopened by its generation library. Formula recalculation, mathematical correctness and visual compatibility are not verified.")
    if op == "pandoc":
        fields(t, "source", "target", "data")
        a, b = t["source"], t["target"]
        if a not in ("markdown", "latex", "html", "docx", "odt") or b not in FORMATS or a == b:
            raise ValueError("unsupported conversion")
        src = input_file(t, FORMATS[a][0], root)
        dest = root / ("converted." + FORMATS[b][0])
        run(["pandoc", "--sandbox", "--from=" + FORMATS[a][1], "--to=" + ("markdown" if b == "markdown" else FORMATS[b][1]), "--standalone", "--output=" + str(dest), str(src)], root)
        return artifact("Pandoc", dest.name, dest.read_bytes(), "Conversion is not lossless; linked media, macros, equations and layout require review. No unsandboxed fallback.")
    if op in ("mineru", "paddleocr"):
        fields(t, "format", "data")
        ext = t["format"]
        if ext not in ("pdf", "png", "jpg") or op == "mineru" and ext != "pdf":
            raise ValueError("unsupported scan format")
        src = input_file(t, ext, root)
        if ext == "pdf":
            if not src.read_bytes().startswith(b"%PDF-"):
                raise ValueError("invalid PDF")
            info = run(["pdfinfo", str(src)], root, timeout=10).decode("utf-8", "replace")
            match = re.search(r"^Pages:\s+(\d+)\s*$", info, re.M)
            if not match or not 1 <= int(match[1]) <= 10:
                raise ValueError("page limit")
        else:
            from PIL import Image
            with Image.open(src) as im:
                if im.format != ("PNG" if ext == "png" else "JPEG") or im.width * im.height > 16000000:
                    raise ValueError("image limit")
                im.verify()
        if op == "mineru":
            dest = root / "ocr"
            dest.mkdir()
            run(["mineru", "-p", str(src), "-o", str(dest), "-b", "pipeline"], root, timeout=150)
            files = [p for p in dest.rglob("*.md") if p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(dest.resolve())]
            if len(files) != 1 or files[0].stat().st_size > 119000:
                raise ValueError("invalid OCR output")
            text = files[0].read_text(encoding="utf-8")
        else:
            from paddleocr import PPStructureV3
            pipeline = PPStructureV3(use_formula_recognition=True, use_table_recognition=True, use_chart_recognition=False)
            pages = []
            for result in pipeline.predict(input=str(src)):
                if len(pages) >= 10:
                    raise ValueError("page limit")
                text = result.markdown.get("markdown_texts")
                if not isinstance(text, str):
                    raise ValueError("invalid OCR output")
                pages.append("## Page " + str(len(pages) + 1) + "\n\n" + text)
            text = "\n\n".join(pages)
        if not text.strip() or len(text.encode("utf-8")) > 119000:
            raise ValueError("OCR output limit")
        return artifact("MinerU" if op == "mineru" else "PaddleOCR", "recognized.md", text.encode("utf-8"), "Unverified OCR transcription; figures and linked images are not included. Check formulas against the original.")
    if op == "sage":
        fields(t, "matrix")
        a = t["matrix"]
        if not isinstance(a, list) or not 1 <= len(a) <= 8 or any(not isinstance(row, list) or not 1 <= len(row) <= 8 for row in a) or any(len(row) != len(a[0]) or any(type(v) is not int or abs(v) > 1000000 for v in row) for row in a):
            raise ValueError("matrix limit")
        result = json.loads(run(["sage", "-python", "-c", SAGE], root, json.dumps(a).encode(), timeout=45))
        return artifact("SageMath", "smith-form.txt", json.dumps({"input": a, "result": result, "check": "U*A*V=D; U,V unimodular"}, indent=2).encode(), "Exact integer Smith normal form, not general theorem verification.")
    if op == "lean":
        fields(t, "operator", "a", "b", "c")
        if t["operator"] not in ("add", "subtract", "multiply") or any(type(t[k]) is not int or abs(t[k]) > 1000000 for k in ("a", "b", "c")):
            raise ValueError("arithmetic limit")
        symbol = {"add": "+", "subtract": "-", "multiply": "*"}[t["operator"]]
        source = f"theorem rhmath_check : (({t['a']} : Int) {symbol} ({t['b']} : Int)) = ({t['c']} : Int) := by decide\n#print axioms rhmath_check\n"
        src = root / "Check.lean"
        src.write_text(source, encoding="utf-8")
        evidence = run(["lean", str(src)], root, timeout=30)
        return artifact("Lean 4", "lean-proof.txt", source.encode() + b"\nLean exit status: 0\n" + evidence, "Only the generated closed integer proposition was accepted. No arbitrary Lean source or tactics.")
    if op == "plotly":
        fields(t, "x", "y", "kind")
        x, y = t["x"], t["y"]
        if t["kind"] not in ("scatter", "line") or not isinstance(x, list) or not isinstance(y, list) or not 2 <= len(x) == len(y) <= 2000 or any(type(v) not in (int, float) or not math.isfinite(v) or abs(v) > 1e12 for v in x + y):
            raise ValueError("plot limit")
        import plotly.graph_objects as go
        import plotly.io as pio
        fig = go.Figure(go.Scatter(x=x, y=y, mode="markers" if t["kind"] == "scatter" else "lines+markers"))
        fig.update_layout(template="plotly_white", xaxis_title="x", yaxis_title="y")
        data = pio.to_html(fig, full_html=True, include_plotlyjs=True, include_mathjax=False, validate=True).encode()
        return artifact("Plotly", "interactive-chart.html", data, "Offline interactive chart of supplied samples; not a mathematical proof.")
    raise ValueError("unsupported operation")

def main():
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (16 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_CPU, (175, 180))
    raw = sys.stdin.buffer.read(5600001)
    dest = Path(sys.argv[1])
    try:
        if len(raw) > 5600000:
            raise ValueError("input limit")
        with tempfile.TemporaryDirectory(prefix="rhmath-prof-") as tmp, contextlib.redirect_stdout(sys.stderr):
            result = perform(json.loads(raw), Path(tmp))
        dest.write_text(json.dumps(result, ensure_ascii=False, allow_nan=False), encoding="utf-8")
    except Exception:
        dest.write_text('{"error":"tool unavailable, invalid input, resource limit or unsupported conversion"}', encoding="utf-8")

if __name__ == "__main__":
    main()
