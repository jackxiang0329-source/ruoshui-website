"""Offline, trusted RHMath Office page inspection; not a public upload service.
Requires LibreOffice, PyMuPDF, python-pptx and Node. Never overwrites original.
"""
import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

import fitz
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

ROOT = Path(__file__).resolve().parents[2]
CLI = ROOT / "scripts/rh-office-visual-cli.mjs"
MAX_BYTES = 8 * 1024 * 1024
MAX_PAGES = 60

def run(command, *, input=None, timeout=90):
    p = subprocess.run(command, input=input, capture_output=True, timeout=timeout, check=True)
    return p.stdout

def diagnose(payload):
    return json.loads(run(["node", str(CLI)], input=json.dumps(payload).encode(), timeout=15))

def audit(source, work):
    work.mkdir()
    profile = (work / "profile").as_uri()
    run(["libreoffice", "-env:UserInstallation=" + profile, "--headless",
         "--convert-to", "pdf", "--outdir", str(work), str(source)])
    pdf = work / (source.stem + ".pdf")
    if not pdf.is_file() or pdf.stat().st_size > 30 * 1024 * 1024:
        raise ValueError("missing or oversized rendered PDF")
    pages, text = [], []
    with fitz.open(pdf) as doc:
        total = len(doc)
        if not 1 <= total <= MAX_PAGES:
            return {"complete": False, "totalPages": total, "pages": []}
        for i, page in enumerate(doc):
            # Bound raster workload even for oversized page dimensions.
            scale = min(1.5, 1400 / max(page.rect.width, page.rect.height))
            pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), colorspace=fitz.csRGB, alpha=True)
            rgba = work / ("page-%03d.rgba" % i)
            rgba.write_bytes(pix.samples)
            info = diagnose({"mode": "page", "path": str(rgba), "width": pix.width, "height": pix.height})
            rgba.unlink()
            normalized = "".join(page.get_text().split())
            text.append(normalized)
            pages.append(info)
    fingerprint = None
    if all(text) and all("\ufffd" not in p for p in text):
        fingerprint = hashlib.sha256(json.dumps(text, ensure_ascii=False).encode()).hexdigest()
    return {"complete": True, "totalPages": total, "pages": pages, "textSha256": fingerprint}

def make_inset_trial(source, target):
    """Translate protruding top-level text shapes inward, without scaling or rewriting content."""
    deck = Presentation(source)
    margin = 182880  # 0.2 inch
    changed = 0
    for slide in deck.slides:
        for shape in slide.shapes:
            # No groups, charts, images, placeholders, or rotated objects are altered.
            if shape.shape_type != MSO_SHAPE_TYPE.TEXT_BOX or shape.rotation != 0:
                continue
            w, h = shape.width, shape.height
            if w > deck.slide_width - 2*margin or h > deck.slide_height - 2*margin:
                continue
            x = min(max(shape.left, margin), deck.slide_width - margin - w)
            y = min(max(shape.top, margin), deck.slide_height - margin - h)
            if (x, y) != (shape.left, shape.top):
                shape.left, shape.top = x, y
                changed += 1
    if changed:
        deck.save(target)
    return changed

def inspect(source, candidate_dir=None):
    source = source.resolve(strict=True)
    if source.suffix.lower() not in (".docx", ".xlsx", ".pptx") or not 0 < source.stat().st_size <= MAX_BYTES:
        raise ValueError("expected a bounded trusted Office file")
    # Render a byte-exact snapshot, not a path that could change between hashing and rendering.
    with source.open("rb") as f:
        original = f.read(MAX_BYTES + 1)
    if not 0 < len(original) <= MAX_BYTES:
        raise ValueError("invalid snapshot size")
    identity = {"target": source.suffix.lower()[1:], "bytes": len(original),
                "sha256": hashlib.sha256(original).hexdigest()}
    with tempfile.TemporaryDirectory(prefix="rh-office-visual-") as tmp:
        root = Path(tmp)
        snapshot = root / ("original" + source.suffix.lower())
        snapshot.write_bytes(original)
        before = audit(snapshot, root / "before")
        result = {"schema": "rhmath-office-visual-v1", "source": identity,
                  "baseline": before, "trial": {"accepted": False, "reason": "not-attempted"}}
        if candidate_dir is None or source.suffix.lower() != ".pptx" or not before.get("complete") or not any(p["edgeRisk"] for p in before["pages"]):
            return result
        trial = root / "layout-candidate.pptx"
        if not make_inset_trial(snapshot, trial):
            result["trial"]["reason"] = "no-eligible-text-shape"
            return result
        after = audit(trial, root / "after")
        comparison = diagnose({"mode": "compare", "before": before, "after": after})
        result["trial"] = {**comparison, "after": after}
        if comparison["accepted"]:
            candidate_dir.mkdir(parents=True, exist_ok=True)
            target = candidate_dir / (source.stem + "-layout-candidate.pptx")
            # Exclusive create: never replace user files or an earlier candidate.
            data = trial.read_bytes()
            if not 0 < len(data) <= MAX_BYTES:
                result["trial"] = {"accepted": False, "reason": "candidate-size-limit", "after": after}
                return result
            with target.open("xb") as f:
                f.write(data)
            result["trial"]["candidate"] = str(target)
            result["trial"]["candidateIdentity"] = {"target": "pptx", "bytes": len(data),
                                                    "sha256": hashlib.sha256(data).hexdigest()}
        return result

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="trusted locally generated Office file")
    parser.add_argument("--candidate-dir", type=Path, help="opt-in PPTX text inset trial")
    args = parser.parse_args()
    print(json.dumps(inspect(args.source, args.candidate_dir), ensure_ascii=False, indent=2))
