"""Administrator-side publication PDF checks using installed Poppler tools.

Use only trusted build outputs in an isolated administrator environment.
This is not PDF/A validation or mathematical/visual proofreading.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import threading
import tempfile
import time

MAX_PDF = 64 * 1024 * 1024
MAX_TEXT = 16 * 1024 * 1024
MAX_METADATA = 1024 * 1024
MAX_PDF_PAGES = 10000
FONT_ROW = re.compile(r"^(\S+)\s+.+?\s+(yes|no)\s+(yes|no)\s+(yes|no)\s+(\d+)\s+(\d+)\s*$")


def font_rows(text):
    lines = text.splitlines()
    if len(lines) < 2 or not lines[0].startswith("name ") or not lines[1].startswith("---"):
        raise ValueError("Invalid pdffonts table")
    rows = []
    for line in lines[2:]:
        if not line.strip():
            continue
        match = FONT_ROW.fullmatch(line)
        if not match:
            raise ValueError("Unrecognized pdffonts row")
        name, embedded, subset, unicode_map, number, generation = match.groups()
        if (len(name.encode("utf-16-le")) // 2 > 512
                or any(ord(ch) < 32 or ord(ch) == 127 for ch in name)
                or len(number) > 16 or len(generation) > 5
                or int(number) > 9007199254740991 or int(generation) > 65535):
            raise ValueError("Invalid PDF font record")
        rows.append({"name": name, "embedded": embedded == "yes",
                     "subset": subset == "yes", "explicitUnicodeMap": unicode_map == "yes",
                     "object": int(number), "generation": int(generation)})
        if len(rows) > 4096:
            raise ValueError("Too many PDF font records")
    return rows



def pdf_page_count(text):
    match = re.search(r"^Pages:[ \t]+([0-9]{1,5})[ \t]*\r?$", text, re.M)
    if not match or not 1 <= int(match.group(1)) <= MAX_PDF_PAGES:
        raise ValueError("Invalid PDF page count")
    return int(match.group(1))


def inspect_pdf_command(args, pdf, limit, deadline, *, cwd=None, env=None):
    """Spool tool output to disk; read at most the approved size into memory."""
    with tempfile.TemporaryFile(dir=cwd) as out:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise subprocess.TimeoutExpired(args, 0)
        subprocess.run(args, input=pdf, stdout=out, stderr=subprocess.DEVNULL,
                       cwd=cwd, env=env, timeout=remaining, check=True)
        if out.tell() > limit:
            raise ValueError("PDF inspection output exceeds limit")
        out.seek(0)
        return out.read(limit + 1).decode("utf-8", "strict")


def publication_audit(pdf, *, expected_pages=None, markers=(), require_unicode_maps=False):
    if (not isinstance(pdf, bytes) or not 100 <= len(pdf) <= MAX_PDF
            or not pdf.startswith(b"%PDF-") or not pdf[-2048:].rstrip().endswith(b"%%EOF")):
        raise ValueError("Invalid or oversized PDF")
    if expected_pages is not None and (type(expected_pages) is not int or not 1 <= expected_pages <= MAX_PDF_PAGES):
        raise ValueError("Invalid expected page count")
    if (not isinstance(markers, (tuple, list)) or len(markers) > 64
            or any(not isinstance(m, str) or not m.strip() or len(m) > 256 for m in markers)):
        raise ValueError("Invalid text markers")
    # A single deadline covers all three administrator commands.
    deadline = time.monotonic() + 90
    def run(args, limit):
        return inspect_pdf_command(args, pdf, limit, deadline)
    pages = pdf_page_count(run(["pdfinfo", "-"], MAX_METADATA))
    fonts = font_rows(run(["pdffonts", "-"], MAX_METADATA))
    extracted = run(["pdftotext", "-enc", "UTF-8", "-", "-"], MAX_TEXT)
    compact = "".join(extracted.split())
    missing = [i + 1 for i, m in enumerate(markers) if "".join(m.split()) not in compact]
    blockers = []
    if expected_pages is not None and pages != expected_pages:
        blockers.append("page-count")
    if not fonts or any(not row["embedded"] for row in fonts):
        blockers.append("font-embedding")
    if missing:
        blockers.append("text-markers")
    without_maps = sum(not row["explicitUnicodeMap"] for row in fonts)
    if require_unicode_maps and without_maps:
        blockers.append("explicit-unicode-maps")
    return {"schema": 1, "scope": "pdf-publication-preflight",
            "pdfSha256": hashlib.sha256(pdf).hexdigest(), "pages": pages,
            "expectedPages": expected_pages, "fonts": fonts,
            "fontsWithoutExplicitUnicodeMap": without_maps,
            "markersChecked": len(markers), "missingMarkerPositions": missing,
            "requireExplicitUnicodeMaps": require_unicode_maps,
            "blockers": blockers, "passed": not blockers}


def automatic_pdf_preflight(pdf, *, cwd, env):
    """Small optional structural report, without extracting document text.

    Run only on fresh worker PDF bytes inside the existing isolated container.
    A failed or unavailable inspection must not discard a successful build.
    """
    digest = hashlib.sha256(pdf).hexdigest()
    base = {"schema": 1, "scope": "automatic-pdf-preflight", "pdfSha256": digest}
    try:
        deadline = time.monotonic() + 12
        def inspect(args):
            return inspect_pdf_command(args, pdf, MAX_METADATA, deadline, cwd=cwd, env=env)
        pages = pdf_page_count(inspect(["pdfinfo", "-"]))
        fonts = font_rows(inspect(["pdffonts", "-"]))
        embedded = sum(row["embedded"] for row in fonts)
        return {**base, "status": "checked", "pages": pages,
                "fontRecords": len(fonts), "embeddedFonts": embedded,
                "fontsWithoutExplicitUnicodeMap": sum(not row["explicitUnicodeMap"] for row in fonts),
                "embeddingPassed": bool(fonts) and embedded == len(fonts)}
    except subprocess.TimeoutExpired:
        reason = "timeout"
    except (OSError, subprocess.SubprocessError):
        reason = "tool-unavailable"
    except (UnicodeError, ValueError):
        reason = "invalid-output"
    return {**base, "status": "unavailable", "reason": reason}


# Fixed-DPI visual evidence is separate from structural/font preflight.
DPI = 72
MAX_PAGES = 2000
MAX_PIXELS = 16_000_000
MAX_TOTAL_PIXELS = 1_200_000_000


def ppm_pages(stream):
    """Read Ghostscript P6 output without retaining raster pages in memory."""
    pages = []
    total = 0
    while True:
        magic = stream.readline(256)
        if not magic:
            break
        if magic != b"P6\n" or len(pages) >= MAX_PAGES:
            raise ValueError("Invalid raster header or page limit exceeded")
        dims = stream.readline(256)
        if dims.startswith(b"#") and dims.endswith(b"\n"):
            dims = stream.readline(256)
        match = re.fullmatch(rb"([1-9][0-9]{0,5}) ([1-9][0-9]{0,5})\n", dims)
        if not match or stream.readline(16) != b"255\n":
            raise ValueError("Invalid raster dimensions or sample depth")
        width, height = map(int, match.groups())
        pixels = width * height
        total += pixels
        if pixels > MAX_PIXELS or total > MAX_TOTAL_PIXELS:
            raise ValueError("Raster pixel budget exceeded")
        digest = hashlib.sha256()
        remaining = pixels * 3
        while remaining:
            chunk = stream.read(min(remaining, 65536))
            if not chunk:
                raise ValueError("Truncated raster page")
            digest.update(chunk)
            remaining -= len(chunk)
        pages.append((width, height, digest.hexdigest()))
    if not pages:
        raise ValueError("No raster pages")
    return pages


def raster_pages(pdf, root, env, timeout=180):
    args = ["gs", "-q", "-dSAFER", "-dBATCH", "-dNOPAUSE", "-sDEVICE=ppmraw",
            "-r" + str(DPI), "-sOutputFile=-", str(pdf)]
    with subprocess.Popen(args, cwd=root, env=env, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL) as p:
        expired = threading.Event()

        def expire():
            expired.set()
            p.kill()

        timer = threading.Timer(timeout, expire)
        timer.daemon = True
        timer.start()
        try:
            pages = ppm_pages(p.stdout)
            if p.wait() or expired.is_set():
                raise ValueError("Raster rendering failed or timed out")
            return pages
        finally:
            timer.cancel()
            if p.poll() is None:
                p.kill()
            p.wait()
            timer.join()


def compare_pages(warm, clean):
    differences = []
    count = 0
    for i in range(max(len(warm), len(clean))):
        if i >= len(warm) or i >= len(clean) or warm[i] != clean[i]:
            count += 1
            if len(differences) < 20:
                differences.append(i + 1)
    def summary(rows):
        digest = hashlib.sha256()
        for w, h, sha in rows:
            digest.update(f"{w}:{h}:{sha}\n".encode("ascii"))
        return {"pages": len(rows), "sha256": digest.hexdigest()}
    return {"dpi": DPI, "device": "ppmraw", "warm": summary(warm),
            "clean": summary(clean), "sameRaster": count == 0,
            "differentPages": count, "firstDifferentPages": differences}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("--pages", type=int)
    parser.add_argument("--marker", action="append", default=[])
    parser.add_argument("--require-unicode-maps", action="store_true")
    args = parser.parse_args()
    with args.pdf.open("rb") as stream:
        pdf = stream.read(MAX_PDF + 1)
    report = publication_audit(pdf, expected_pages=args.pages, markers=args.marker,
                               require_unicode_maps=args.require_unicode_maps)
    print(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True))
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
