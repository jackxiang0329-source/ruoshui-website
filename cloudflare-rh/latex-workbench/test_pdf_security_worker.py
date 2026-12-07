"""Real pikepdf worker acceptance; no production credentials."""
import base64, io, json, subprocess, sys, tempfile
from pathlib import Path
import pikepdf

worker = Path(__file__).with_name("professional_worker.py")
def call(task):
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "result.json"
        subprocess.run([sys.executable, "-I", "-B", str(worker), str(output)],
                       input=json.dumps(task).encode(), check=True, timeout=50)
        return json.loads(output.read_text())
def enc(data):
    return base64.b64encode(data).decode()
def raw(result):
    return base64.b64decode(result["data"])
with pikepdf.new() as d:
    for _ in range(2):
        p = d.add_blank_page(page_size=(300, 400))
        p.Contents = d.make_stream(b"0 0 10 10 re f\n")
    b = io.BytesIO()
    d.save(b)
original = b.getvalue()
owner, user = "Owner-secret-123", "User-secret-456"
task = dict(op="pdf-encrypt", data=enc(original), ownerPassword=owner, userPassword=user)
encrypted = raw(call(task))
for pw, match in [(owner, "owner_password_matched"), (user, "user_password_matched")]:
    with pikepdf.open(io.BytesIO(encrypted), password=pw) as d:
        assert d.is_encrypted and d.encryption.R == 6 and d.encryption.bits == 256
        assert getattr(d, match) and len(d.pages) == 2
        assert d.pages[0].Contents.read_bytes() == b"0 0 10 10 re f\n"
for pw in ("", "wrong"):
    try:
        with pikepdf.open(io.BytesIO(encrypted), password=pw):
            raise AssertionError("wrong password accepted")
    except pikepdf.PasswordError:
        pass
decrypt = dict(op="pdf-decrypt", data=enc(encrypted), ownerPassword=owner)
plain = raw(call(decrypt))
with pikepdf.open(io.BytesIO(plain)) as d:
    assert not d.is_encrypted and len(d.pages) == 2
    assert d.pages[1].Contents.read_bytes() == b"0 0 10 10 re f\n"
for bad in [
    {**decrypt, "ownerPassword": user},
    {**decrypt, "ownerPassword": "wrong"},
    {**decrypt, "ownerPassword": ""},
    {**decrypt, "data": enc(original)},
    {**task, "userPassword": owner},
    {**task, "userPassword": "short"},
    {**task, "data": enc(encrypted)},
    {**task, "data": enc(b"not pdf")},
]:
    assert "error" in call(bad), "invalid task accepted"
with pikepdf.open(io.BytesIO(original)) as d:
    d.Root.Perms = pikepdf.Dictionary()
    b = io.BytesIO()
    d.save(b)
assert "error" in call({**task, "data": enc(b.getvalue())})
print("PASS real AES-256 PDF protection, owner authorization, content and rejection tests")
