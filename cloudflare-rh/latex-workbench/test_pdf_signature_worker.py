"""Real signing and validation with disposable self-signed certificate."""
import base64, datetime, io, json, subprocess, sys, tempfile
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID
from pdf_signature import inspect_pdf, sign_pdf_local
from pyhanko.pdf_utils.writer import PdfFileWriter
from pyhanko.pdf_utils import generic
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter

worker = Path(__file__).with_name("professional_worker.py")
def call(data):
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp) / "result.json"
        t = {"op":"pdf-verify-signature","data":base64.b64encode(data).decode()}
        subprocess.run([sys.executable,"-I","-B",str(worker),str(dest)], input=json.dumps(t).encode(), check=True, timeout=60)
        return json.loads(dest.read_text())
w = PdfFileWriter()
stream = w.add_object(generic.StreamObject(stream_data=b"0 0 10 10 re f\n"))
page = generic.DictionaryObject({generic.pdf_name("/Type"):generic.pdf_name("/Page"),generic.pdf_name("/MediaBox"):generic.ArrayObject([generic.NumberObject(n) for n in (0,0,300,400)]),generic.pdf_name("/Resources"):generic.DictionaryObject(),generic.pdf_name("/Contents"):stream})
w.insert_page(page)
out = io.BytesIO(); w.write(out); original = out.getvalue()
assert inspect_pdf(original)["signatureCount"] == 0
with tempfile.TemporaryDirectory() as tmp:
    key = rsa.generate_private_key(public_exponent=65537,key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,"RHMath disposable test")])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(now-datetime.timedelta(days=1))
            .not_valid_after(now+datetime.timedelta(days=1))
            .add_extension(x509.KeyUsage(True,True,False,False,False,False,False,False,False),critical=True)
            .sign(key,hashes.SHA256()))
    pw = b"fixture-password"
    pfx = Path(tmp)/"fixture.p12"
    pfx.write_bytes(pkcs12.serialize_key_and_certificates(b"fixture",key,cert,None,serialization.BestAvailableEncryption(pw)))
    signed = sign_pdf_local(original,pfx,pw)
    row = inspect_pdf(signed)["signatures"][0]
    assert row["wholeFileCryptographicallyValid"] and row["certificateTrust"] == "not-established"
    r = call(signed); assert r["engine"] == "pyHanko"
    assert json.loads(base64.b64decode(r["data"]))["signatures"][0]["wholeFileCryptographicallyValid"]
    # Incremental change preserves the earlier signature but not full current file coverage.
    inc = IncrementalPdfFileWriter(io.BytesIO(signed))
    inc.root[generic.pdf_name("/RHMathTest")] = generic.TextStringObject("changed")
    inc.update_root()
    changed = io.BytesIO(); inc.write(changed)
    row = inspect_pdf(changed.getvalue())["signatures"][0]
    assert not row.get("wholeFileCryptographicallyValid",False), row
    # Tamper a covered byte in the PDF header without altering xref offsets.
    tampered = signed.replace(b"%PDF-1.7",b"%PDF-1.6",1)
    if tampered == signed:
        tampered = signed[:7]+(b"6" if signed[7:8]!=b"6" else b"7")+signed[8:]
    row = inspect_pdf(tampered)["signatures"][0]
    assert not row.get("wholeFileCryptographicallyValid",False),row
    try:
        sign_pdf_local(signed,pfx,pw)
        raise AssertionError("re-sign unexpectedly accepted")
    except ValueError:
        pass
assert "error" in call(b"not PDF")
print("PASS real PDF signing, unsigned report, tamper and incremental update detection")
