"""Shared fixture-only compiler diagnostics. Classification never changes acceptance."""
import re
import hashlib

_RULES = {
    "font-name-read": r"cannot\s+read\s+font\s+names",
    "memory-allocation": r"not\s+enough\s+mem\s*o\s*ry\s+for\s+buffer\s+allocation|out\s+of\s+memory|cannot\s+allocate\s+memory|fatal:\s*memory exhausted",
    "memory-growth-limit": r"cannot[ \t]+enlarge[ \t]+memory,[ \t]*requested[ \t]+\d+[ \t]+bytes,[ \t]*but[ \t]+the[ \t]+limit[ \t]+is[ \t]+\d+[ \t]+bytes",
    "missing-resource": r"(?m)^[!\s]*LaTeX Error: File [^\n]{1,200} not found",
}
def classify_compile_log(log):
    # TeX can wrap a word mid-line; preserve the real marker and do not infer a root cause.
    return [key for key, pattern in _RULES.items() if re.search(pattern, log, re.IGNORECASE)]

MAX_WASM_BYTES = 128 * 1024 * 1024

def capacity_log_evidence(log):
    """Bounded exact same-line evidence; distinct pairs in log order."""
    pattern = r"cannot[ \t]+enlarge[ \t]+memory,[ \t]*requested[ \t]+(\d{1,16})[ \t]+bytes,[ \t]*but[ \t]+the[ \t]+limit[ \t]+is[ \t]+(\d{1,16})[ \t]+bytes\b"
    pairs = []
    for match in re.finditer(pattern, log, re.I):
        requested, limit = map(int, match.groups())
        row = {"requestedBytes": requested, "limitBytes": limit}
        if 0 < limit < requested <= 2**53-1 and row not in pairs:
            pairs.append(row)
        if len(pairs) == 16:
            break
    return pairs

def inspect_wasm_memory(raw):
    """Read standard wasm32 import/memory declarations without instantiation.
    Unsupported encodings are explicitly unavailable, not guessed.
    Module maxima do not establish a JS allocator or instantiated heap limit.
    """
    scope = "Static WASM declarations only; not instantiated memory or allocator limit"
    try:
        if not 8 <= len(raw) <= MAX_WASM_BYTES or raw[:8] != b"\x00asm\x01\x00\x00\x00":
            raise ValueError("Invalid WASM header or size")
        pos, end = 8, len(raw)
        memories, seen = [], set()
        def byte():
            nonlocal pos
            if pos >= end:
                raise ValueError("Truncated WASM declaration")
            value = raw[pos]
            pos += 1
            return value
        def u32():
            value = 0
            for shift in range(0, 35, 7):
                b = byte()
                value |= (b & 127) << shift
                if b < 128:
                    if value > 0xffffffff:
                        raise ValueError("WASM u32 overflow")
                    return value
            raise ValueError("Unsupported WASM integer")
        def name():
            nonlocal pos
            size = u32()
            if size > end-pos:
                raise ValueError("Truncated WASM name")
            pos += size
        def limits(memory, origin):
            flags = u32()
            if flags not in ((0,1,3) if memory else (0,1)):
                raise ValueError("Unsupported WASM limits flags")
            minimum = u32()
            maximum = u32() if flags & 1 else None
            if maximum is not None and maximum < minimum:
                raise ValueError("Invalid WASM limits")
            if memory:
                if minimum > 65536 or (maximum is not None and maximum > 65536):
                    raise ValueError("Invalid wasm32 memory pages")
                memories.append({"origin":origin,"minimumPages":minimum,"maximumPages":maximum,
                                 "minimumBytes":minimum*65536,"maximumBytes":None if maximum is None else maximum*65536,
                                 "shared":bool(flags & 2)})
                if len(memories)>16:
                    raise ValueError("Too many WASM memories")
        while pos < len(raw):
            end = len(raw)
            section = byte()
            length = u32()
            end = pos + length
            if end > len(raw):
                raise ValueError("Truncated WASM section")
            if section in (2,5):
                if section in seen:
                    raise ValueError("Duplicate WASM declaration section")
                seen.add(section)
                count = u32()
                if count > 100000 or (section==5 and count>16):
                    raise ValueError("Too many WASM declarations")
                for _ in range(count):
                    if section == 5:
                        limits(True,"defined")
                        continue
                    name()
                    name()
                    kind = byte()
                    if kind == 0:
                        u32()
                    elif kind == 1:
                        if byte() not in (0x70,0x6f):
                            raise ValueError("Unsupported WASM table type")
                        limits(False,"table")
                    elif kind == 2:
                        limits(True,"imported")
                    elif kind == 3:
                        if byte() not in (0x7f,0x7e,0x7d,0x7c,0x7b,0x70,0x6f) or byte() not in (0,1):
                            raise ValueError("Unsupported WASM global type")
                    elif kind == 4:
                        if byte()!=0:
                            raise ValueError("Unsupported WASM tag")
                        u32()
                    else:
                        raise ValueError("Unsupported WASM import type")
                if pos != end:
                    raise ValueError("Trailing WASM declaration bytes")
            pos = end
        return {"status":"declared","memories":memories,"scope":scope}
    except ValueError as error:
        return {"status":"unavailable","reason":str(error),"scope":scope}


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
    header=b"\x00asm\x01\x00\x00\x00"
    # Memory section: 1 memory, flags=1, min=1 page, max=2 pages.
    defined=header+bytes([5,4,1,1,1,2])
    assert inspect_wasm_memory(defined)["memories"]==[{"origin":"defined","minimumPages":1,"maximumPages":2,"minimumBytes":65536,"maximumBytes":131072,"shared":False}]
    # Import section: 1 import, module "e", field "m", memory min=1 max=2.
    imported=header+bytes([2,9,1,1,101,1,109,2,1,1,2])
    assert inspect_wasm_memory(imported)["memories"][0]["origin"]=="imported"
    assert inspect_wasm_memory(header+bytes([5,3,1,0,1]))["memories"][0]["maximumBytes"] is None
    for bad in [defined[:-1],defined+defined[8:],header+bytes([5,4,1,1,2,1]),header+bytes([5,3,1,4,1])]:
        assert inspect_wasm_memory(bad)["status"]=="unavailable"
    message="Cannot enlarge memory, requested 604975104 bytes, but the limit is 603979776 bytes!"
    assert classify_compile_log(message)==["memory-growth-limit"]
    assert classify_compile_log("fatal: memory exhausted (xmalloc of 6961384 bytes).")==["memory-allocation"]
    assert capacity_log_evidence(message+"\n"+message)==[{"requestedBytes":604975104,"limitBytes":603979776}]
    assert capacity_log_evidence(message.replace(", but",",\nbut"))==[]
    assert capacity_log_evidence("Cannot enlarge memory, requested 1 bytes, but the limit is 2 bytes!")==[]
    assert classify_compile_log("internal error; cannot read font names") == ["font-name-read"]
    assert classify_compile_log("not enough memo\nry for buffer allocation") == ["memory-allocation"]
    assert classify_compile_log("not enough mem\nory for buffer allocation") == ["memory-allocation"]
    assert classify_compile_log("! LaTeX Error: File `ctexart.cls' not found.") == ["missing-resource"]
    assert classify_compile_log("normal PDF; no known failure marker") == []
    assert classify_compile_log("cannot read font names\nout of memory") == ["font-name-read", "memory-allocation"]
if __name__ == "__main__":
    diagnostic_self_test()
    print("PASS: fixture compiler diagnostic markers")
