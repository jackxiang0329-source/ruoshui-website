"""Shared fixture-only compiler diagnostics. Classification never changes acceptance."""
import re

_RULES = {
    "font-name-read": r"cannot\s+read\s+font\s+names",
    "memory-allocation": r"not\s+enough\s+mem\s*o\s*ry\s+for\s+buffer\s+allocation|out\s+of\s+memory|cannot\s+allocate\s+memory",
    "missing-resource": r"(?m)^[!\s]*LaTeX Error: File [^\n]{1,200} not found",
}
def classify_compile_log(log):
    # TeX can wrap a word mid-line; preserve the real marker and do not infer a root cause.
    return [key for key, pattern in _RULES.items() if re.search(pattern, log, re.IGNORECASE)]

def diagnostic_self_test():
    assert classify_compile_log("internal error; cannot read font names") == ["font-name-read"]
    assert classify_compile_log("not enough memo\nry for buffer allocation") == ["memory-allocation"]
    assert classify_compile_log("not enough mem\nory for buffer allocation") == ["memory-allocation"]
    assert classify_compile_log("! LaTeX Error: File `ctexart.cls' not found.") == ["missing-resource"]
    assert classify_compile_log("normal PDF; no known failure marker") == []
    assert classify_compile_log("cannot read font names\nout of memory") == ["font-name-read", "memory-allocation"]
if __name__ == "__main__":
    diagnostic_self_test()
    print("PASS: fixture compiler diagnostic markers")
