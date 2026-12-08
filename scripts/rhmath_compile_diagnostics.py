"""Shared fixture-only compiler diagnostics. Classification never changes acceptance."""
import re
import hashlib

_RULES = {
    "font-name-read": r"cannot\s+read\s+font\s+names",
    "memory-allocation": r"not\s+enough\s+mem\s*o\s*ry\s+for\s+buffer\s+allocation|out\s+of\s+memory|cannot\s+allocate\s+memory",
    "missing-resource": r"(?m)^[!\s]*LaTeX Error: File [^\n]{1,200} not found",
}
def classify_compile_log(log):
    # TeX can wrap a word mid-line; preserve the real marker and do not infer a root cause.
    return [key for key, pattern in _RULES.items() if re.search(pattern, log, re.IGNORECASE)]

MAX_WASM_BYTES = 128 * 1024 * 1024

def verify_wasm_chunks(chunks, expected, limit=MAX_WASM_BYTES):
    """Check actual byte stream, including version header, with a hard size cap."""
    if not isinstance(expected,str) or not re.fullmatch(r"[0-9a-f]{64}",expected):
        raise ValueError("Invalid expected WASM digest")
    digest=hashlib.sha256()
    total=0
    prefix=b""
    for chunk in chunks:
        total+=len(chunk)
        if total>limit:
            raise ValueError("Remote runtime asset exceeds limit")
        if len(prefix)<8:
            prefix=(prefix+chunk[:8])[:8]
        digest.update(chunk)
    actual={"bytes":total,"sha256":digest.hexdigest()}
    if prefix!=b"\x00asm\x01\x00\x00\x00" or actual["sha256"]!=expected:
        raise ValueError("Remote WASM identity mismatch")
    return actual

def wasm_identity_self_test():
    fixture=b"\x00asm\x01\x00\x00\x00"+b"fixture"
    digest=hashlib.sha256(fixture).hexdigest()
    assert verify_wasm_chunks([fixture[:2],fixture[2:7],fixture[7:]],digest)=={"bytes":len(fixture),"sha256":digest}
    for chunks,expected,limit in [
        ([fixture],"0"*64,MAX_WASM_BYTES),
        ([b"bad"],hashlib.sha256(b"bad").hexdigest(),MAX_WASM_BYTES),
        ([fixture],digest,len(fixture)-1),
        ([fixture],"bad",MAX_WASM_BYTES)
    ]:
        try:
            verify_wasm_chunks(chunks,expected,limit)
        except ValueError:
            pass
        else:
            raise AssertionError("Invalid runtime identity accepted")

def diagnostic_self_test():
    wasm_identity_self_test()
    assert classify_compile_log("internal error; cannot read font names") == ["font-name-read"]
    assert classify_compile_log("not enough memo\nry for buffer allocation") == ["memory-allocation"]
    assert classify_compile_log("not enough mem\nory for buffer allocation") == ["memory-allocation"]
    assert classify_compile_log("! LaTeX Error: File `ctexart.cls' not found.") == ["missing-resource"]
    assert classify_compile_log("normal PDF; no known failure marker") == []
    assert classify_compile_log("cannot read font names\nout of memory") == ["font-name-read", "memory-allocation"]
if __name__ == "__main__":
    diagnostic_self_test()
    print("PASS: fixture compiler diagnostic markers")
