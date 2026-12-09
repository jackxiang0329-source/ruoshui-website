"""CI-only Siglum ICU 78 data repair candidate. No production assets modified."""
import hashlib
import json
import sys
import tarfile
from pathlib import Path

ARCHIVE_SHA = "7d09309610344e7b89570aa22192505b4064bc3bc629e5a9c3a7952d919224b6"
WASM_SHA = "76646057f2178846311c3ed121a0028ccf7e647f01a5df2d1d3b1523446d49f1"
WORKER_SHA = "8eadd5609ef98040768b36fd803d2f3c38b8bc45186f89e97ce0538459bc531d"
ICU_BLOB = "49fcbac3ae8a124900f7ff530e9e898e5275e47e"
ICU_SIZE = 21953264

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def patch_worker(raw, icu_sha):
    if sha(raw) != WORKER_SHA:
        raise ValueError("Unexpected SDK worker; review pinned patch anchors")
    source = raw.decode("utf-8")
    env = "function configureTexEnvironment(ENV) {"
    init = "    const Module = await busytex(moduleConfig);\n    const FS = Module.FS;"
    for anchor in (env, init):
        if source.count(anchor) != 1:
            raise ValueError("ICU candidate patch anchor changed")
    source = source.replace(env, env + "\n    ENV['ICU_DATA'] = '/rhmath-icu';")
    injection = """
    // Fixed ICU data from the exact TeX Live source revision. The directory is
    // outside /texlive, which resetFS removes before every pass.
    if (!rhmathIcuDataPromise) {
        rhmathIcuDataPromise = (async () => {
            const response = await fetch('/static/latex/icudt78l.dat', {redirect:'error',credentials:'omit',cache:'no-store'});
            if (!response.ok) throw Error('ICU candidate data HTTP '+response.status);
            const bytes = new Uint8Array(await response.arrayBuffer());
            if (bytes.length !== 21953264) throw Error('ICU candidate data size mismatch');
            const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), b=>b.toString(16).padStart(2,'0')).join('');
            if (digest !== 'ICU_SHA') throw Error('ICU candidate data digest mismatch');
            return bytes;
        })();
    }
    FS.mkdirTree('/rhmath-icu');
    FS.writeFile('/rhmath-icu/icudt78l.dat', await rhmathIcuDataPromise);
    workerLog('[RHMATH ICU] verified ICU 78 data mounted');
""".replace("ICU_SHA",icu_sha)
    return ("let rhmathIcuDataPromise;\n" + source.replace(init,init+injection)).encode("utf-8")

def stage(archive, icu, dest):
    if archive.stat().st_size != 216558392:
        raise ValueError("Official runtime archive size mismatch")
    with archive.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest() != ARCHIVE_SHA:
            raise ValueError("Official archive SHA256 mismatch")
    wasm = None
    with tarfile.open(archive,"r|gz") as tar:
        for member in tar:
            if member.name.removeprefix("./").endswith("wasm/busytex.wasm"):
                if not member.isfile() or wasm is not None or not 8 <= member.size <= 128*1024*1024:
                    raise ValueError("Invalid or duplicate archived WASM")
                wasm=tar.extractfile(member).read(member.size+1)
    if wasm is None or wasm[:8]!=b"\x00asm\x01\x00\x00\x00" or sha(wasm)!=WASM_SHA:
        raise ValueError("Archived WASM does not match pinned runtime manifest")
    raw=icu.read_bytes()
    if len(raw)!=ICU_SIZE or hashlib.sha1(f"blob {len(raw)}\0".encode()+raw,usedforsecurity=False).hexdigest()!=ICU_BLOB or raw[2:4]!=b"\xda\x27":
        raise ValueError("ICU data Git object or header mismatch")
    worker=(dest/"worker.js").read_bytes()
    patched=patch_worker(worker,sha(raw))
    files={"icu-candidate.wasm":wasm,"icudt78l.dat":raw,"worker-icu-candidate.js":patched}
    for name,data in files.items():
        with (dest/name).open("xb") as f:f.write(data)
    print(json.dumps({"kind":"siglum-icu78-candidate","assets":{name:{"bytes":len(data),"sha256":sha(data)} for name,data in files.items()}},ensure_ascii=False),flush=True)

if __name__=="__main__":
    stage(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]))
