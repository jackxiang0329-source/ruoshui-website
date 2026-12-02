"""Bounded, streaming raster evidence for trusted native comparison experiments."""
import hashlib
import re
import subprocess
import threading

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
