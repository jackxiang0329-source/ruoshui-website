"""Verify actual supplement delivery against an independently retained build report."""
import hashlib
import json
import re
from urllib.request import Request

ASSETS = ("texlive-rhmath-zh.js", "texlive-rhmath-zh.data")
REQUIRED = {"ctexbook.cls", "ctexart.cls", "xeCJK.sty", "luatexja.sty", "busytex-fontindex.txt",
            "FandolSong-Regular.otf", "FandolSong-Bold.otf", "FandolHei-Regular.otf",
            "FandolHei-Bold.otf", "FandolKai-Regular.otf", "FandolFang-Regular.otf"}
REPORT_LIMIT = 64 * 1024 * 1024
MAX_ASSET = 768 * 1024 * 1024


def bounded_report(handle):
    raw = handle.read(REPORT_LIMIT + 1)
    if not raw or len(raw) > REPORT_LIMIT:
        raise ValueError("Invalid overlay report size")
    return raw


def validate_report(raw):
    report = json.loads(raw)
    if report.get("schema") != 1 or report.get("kind") != "rhmath-chinese-overlay" or report.get("status") != "candidate-not-compiled":
        raise ValueError("Invalid overlay build report")
    if report.get("resourceRoot") != "/texmf/texmf-dist/":
        raise ValueError("Unexpected supplemental search root")
    if set(report.get("required", [])) != REQUIRED:
        raise ValueError("Incorrect fixed Chinese resource requirements")
    if set(report.get("assets", {})) != set(ASSETS):
        raise ValueError("Unexpected overlay assets")
    files = report.get("files", {})
    if not isinstance(files, dict) or not files or len(files) > 200000:
        raise ValueError("Invalid overlay file inventory")
    listed = set()
    for path, info in files.items():
        if not path.startswith("/texmf/texmf-dist/") or not valid_identity(info):
            raise ValueError("Invalid overlay resource identity")
        if info["bytes"] > 0:
            listed.add(path.rsplit("/", 1)[-1])
    if "ls-R" not in listed:
        raise ValueError("Missing supplemental kpathsea database")
    if not REQUIRED <= listed:
        raise ValueError("Missing required nonempty Chinese files")
    if not all(valid_identity(report["assets"][name]) and report["assets"][name]["bytes"] > 0 for name in ASSETS):
        raise ValueError("Invalid overlay asset identity")
    return report


def valid_identity(info):
    return (isinstance(info, dict) and type(info.get("bytes")) is int and
            0 <= info["bytes"] <= MAX_ASSET and
            isinstance(info.get("sha256"), str) and re.fullmatch(r"[a-f0-9]{64}", info["sha256"]) is not None)


def verify_overlay_delivery(origin, local_report, opener):
    with local_report.open("rb") as handle:
        raw = bounded_report(handle)
    report = validate_report(raw)
    prefix = origin + "/texlyre/core/busytex/"
    target = prefix + "rhmath-chinese-overlay.json"
    with opener(target, timeout=30) as response:
        if response.status != 200 or response.geturl() != target or bounded_report(response) != raw:
            raise ValueError("Served overlay report differs from local build report")
    for name in ASSETS:
        target = prefix + name
        expected = report["assets"][name]
        with opener(Request(target, headers={"Accept-Encoding": "identity"}), timeout=60) as response:
            mime = response.headers.get_content_type()
            if (response.status != 200 or response.geturl() != target or
                    response.headers.get("Content-Length") != str(expected["bytes"]) or
                    mime not in (("application/octet-stream",) if name.endswith(".data") else ("application/javascript", "text/javascript"))):
                raise ValueError("Overlay HTTP identity or MIME mismatch: " + name)
            count = 0
            digest = hashlib.sha256()
            while chunk := response.read(1024 * 1024):
                count += len(chunk)
                if count > expected["bytes"]:
                    raise ValueError("Overlay HTTP resource grew: " + name)
                digest.update(chunk)
            if count != expected["bytes"] or digest.hexdigest() != expected["sha256"]:
                raise ValueError("Overlay HTTP digest mismatch: " + name)
        print("PASS: actual overlay HTTP bytes", name, count, digest.hexdigest(), flush=True)
    return report
