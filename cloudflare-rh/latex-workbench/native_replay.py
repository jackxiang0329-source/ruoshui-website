"""Administrator-only original-project replay across immutable native images."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import tempfile
import zipfile

from native_bridge import (ENGINES, MAIN, MAX_INPUT, MAX_OUTPUT, IMAGE, JobState,
                           native_environment_lock, resolve_image, run_job)
from native_job import unpack_project, project_fingerprint, read_build_spec, MAX_FILE


def project_identity(data, main):
    if not isinstance(data, bytes) or not 22 <= len(data) <= MAX_INPUT or not MAIN.fullmatch(main):
        raise ValueError("Invalid replay project or main entry")
    with tempfile.TemporaryDirectory(prefix="rhmath-replay-") as directory:
        root = Path(directory)
        unpack_project(data, root, main)
        return project_fingerprint(root), read_build_spec(root)


def summarize_result(raw, digest, main, engine, lock, spec):
    if not isinstance(raw, bytes) or len(raw) > MAX_OUTPUT:
        raise ValueError("Replay result exceeds limit")
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        infos = archive.infolist()
        limits = {"result.json": 65536, "dependencies.json": 1024 * 1024,
                  "main.pdf": MAX_FILE, "main.log": 16 * 1024 * 1024,
                  "build.log": 16 * 1024 * 1024, "main.synctex.gz": 16 * 1024 * 1024,
                  "auxiliary.zip": 9 * 1024 * 1024}
        names = {i.filename for i in infos}
        if len(names) != len(infos) or not {"result.json", "dependencies.json"} <= names:
            raise ValueError("Invalid replay result members")
        if any(i.filename not in limits or i.file_size > limits[i.filename] or i.flag_bits & 1 for i in infos):
            raise ValueError("Invalid replay result member size or name")
        meta = json.loads(archive.read("result.json"))
        deps = json.loads(archive.read("dependencies.json"))
        if (meta.get("schema") != 2 or meta.get("projectSha256") != digest
                or meta.get("main") != main or meta.get("engine") != engine
                or meta.get("versions") != lock["versions"]
                or meta.get("indexMode") != spec["index"]
                or meta.get("mintedEnabled") is not spec["minted"]
                or meta.get("glossariesEnabled") is not spec["glossaries"]):
            raise ValueError("Replay result does not match original project or environment")
        inventory = deps.get("packageInventory", {})
        if (inventory.get("status") != "available"
                or inventory.get("tlpdbSha256") != lock["tlpdbSha256"]
                or meta.get("dependencyRecord", {}).get("tlpdbSha256") != lock["tlpdbSha256"]):
            raise ValueError("Replay database evidence mismatch")
        status, code = meta.get("status"), meta.get("exitCode")
        if status not in ("compiled", "review", "failed", "timeout") or type(code) is not int:
            raise ValueError("Invalid replay status")
        success = status in ("compiled", "review")
        prefix = main.rpartition("/")[0]
        prefix = prefix + "/" if prefix else ""
        planned = [{"tool": row["tool"], "output": prefix + Path(row["source"]).stem +
                    ("-1.mps" if row["tool"] == "metapost" else ".pdf")} for row in spec["graphics"]]
        actual = meta.get("graphicsPrebuild")
        if (not isinstance(actual, list) or actual != planned[:len(actual)]
                or success and actual != planned):
            raise ValueError("Replay graphics evidence mismatch")
        if status == "compiled" and (
                spec["minted"] and meta.get("mintedVerified") is not True
                or spec["glossaries"] and meta.get("glossariesVerified") is not True
                or spec["index"] != "makeindex" and meta.get("xindyVerified") is not True
                or engine == "latex-dvips" and meta.get("classicPipelineVerified") is not True):
            raise ValueError("Replay auxiliary build evidence incomplete")
        pdf = archive.read("main.pdf") if "main.pdf" in names else None
        if success:
            if code != 0 or not pdf or meta.get("pdfBytes") != len(pdf) or not pdf.startswith(b"%PDF-") or b"%%EOF" not in pdf[-2048:]:
                raise ValueError("Invalid replay PDF")
        elif pdf is not None or meta.get("pdfBytes") != 0 or (status == "timeout" and code != -1):
            raise ValueError("Invalid failed replay output")
        missing = deps.get("missing")
        if not isinstance(missing, list) or len(missing) > 64:
            raise ValueError("Invalid replay missing-file count")
        return {"status": status, "exitCode": code,
                "pdfBytes": len(pdf) if pdf else 0,
                "pdfSha256": hashlib.sha256(pdf).hexdigest() if pdf else None,
                "missingCount": len(missing)}


def replay_project(previous, candidate, data, main, engine):
    if not IMAGE.fullmatch(previous) or not IMAGE.fullmatch(candidate) or previous == candidate or engine not in ENGINES:
        raise ValueError("Use two distinct immutable native images and a supported engine")
    digest, spec = project_identity(data, main)
    old_lock, new_lock = native_environment_lock(previous), native_environment_lock(candidate)
    # A single pinned TLPDB cannot be silently changed to test another image.
    if spec.get("tlpdbSha256") and any(lock["tlpdbSha256"] != spec["tlpdbSha256"] for lock in (old_lock, new_lock)):
        raise ValueError("Original project environment lock prevents replay; do not rewrite it implicitly")
    results = []
    for image, lock in ((previous, old_lock), (candidate, new_lock)):
        raw = run_job(image, engine, main, data, JobState())
        results.append(summarize_result(raw, digest, main, engine, lock, spec))
    if native_environment_lock(previous) != old_lock or native_environment_lock(candidate) != new_lock:
        raise ValueError("Environment changed during replay")
    before, after = results
    passed = after["status"] == "compiled" and after["missingCount"] == 0
    return {"schema": 1, "scope": "original-project-cold-replay",
            "projectSha256": digest, "archiveSha256": hashlib.sha256(data).hexdigest(),
            "main": main, "engine": engine, "previous": old_lock, "candidate": new_lock,
            "before": before, "after": after, "candidateProjectPassed": passed,
            "reproducedFailureResolved": passed and before["status"] == "failed" and before["missingCount"] > 0,
            "activated": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", required=True)
    parser.add_argument("--candidate", required=True)
    parser.add_argument("--project", required=True, type=Path)
    parser.add_argument("--main", default="main.tex")
    parser.add_argument("--engine", choices=sorted(ENGINES), default="xelatex")
    args = parser.parse_args()
    with args.project.open("rb") as stream:
        data = stream.read(MAX_INPUT + 1)
    report = replay_project(resolve_image(args.previous), resolve_image(args.candidate), data, args.main, args.engine)
    print(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True))
    return 0 if report["candidateProjectPassed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
