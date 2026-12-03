"""Administrator-only experiment. No network API; no persisted build state.

Run in the existing disposable native container, with trusted manuscripts.
Three independent workspaces are used, not a new security boundary.
"""
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import subprocess
import zipfile

from native_job import unpack_project, read_build_spec, compile_job, job_environment, read_regular, project_fingerprint
from native_seed import eligible_changes, seed_from_result, seed_fingerprint, check_experiment_evidence, prefix_seed
from native_visual import raster_pages, compare_pages

MIB = 1024 * 1024


def read_pair(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        infos = z.infolist()
        if len(infos) != 2 or {i.filename for i in infos} != {"baseline.zip", "edited.zip"}:
            raise ValueError("Expected exactly baseline.zip and edited.zip")
        for i in infos:
            if i.orig_filename != i.filename or i.flag_bits & 1 or not 22 <= i.file_size <= 22 * MIB:
                raise ValueError("Invalid experiment input")
        return z.read("baseline.zip"), z.read("edited.zip")


def snapshot(data, main, root):
    root.mkdir()
    try:
        unpack_project(data, root, main)
        files = {p.relative_to(root).as_posix(): p for p in root.rglob("*") if p.is_file()}
        if len(files) > 2048 or sum(p.stat().st_size for p in files.values()) > 100 * MIB:
            raise ValueError("Experiment project capacity exceeded")
        spec = read_build_spec(root)
        if spec["graphics"] or spec["glossaries"] or spec["minted"] or spec["index"] != "makeindex":
            raise ValueError("Experiment excludes special build tools")
        hashes = {}
        for name, path in files.items():
            with path.open("rb") as stream:
                hashes[name] = hashlib.file_digest(stream, "sha256").hexdigest()
        return hashes, project_fingerprint(root)
    finally:
        shutil.rmtree(root)


def summarize(raw, paths, main, root, env, *, visual=False, expected_digest, input_seed):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        meta = json.loads(z.read("result.json"))
        check_experiment_evidence(meta, expected_digest, input_seed)
        if meta["status"] != "compiled" or "main.pdf" not in z.namelist():
            raise ValueError("Experiment requires successful reviewed-free compilation: " + meta["status"])
        if meta["auxiliaryRecord"]["omitted"]:
            raise ValueError("Experiment auxiliary evidence incomplete")
        seed = seed_from_result(z.read("auxiliary.zip"), paths, main)
        if not seed or main[:-4] + ".aux" not in seed:
            raise ValueError("No generated main auxiliary state")
        pdf = root / "comparison.pdf"
        pdf.write_bytes(z.read("main.pdf"))
        text = root / "comparison.txt"
        subprocess.run(["gs", "-q", "-dSAFER", "-dBATCH", "-dNOPAUSE",
                        "-sDEVICE=txtwrite", "-sOutputFile=" + str(text), str(pdf)],
                       cwd=root, env=env, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=90, check=True)
        content = read_regular(text, 16 * MIB)
        if content is None:
            raise ValueError("PDF text comparison unavailable")
        # Compare exactly the extracted text bytes, not a claim of visual equality.
        log = z.read("build.log") if "build.log" in z.namelist() else b""
        return {"projectSha256": meta["projectSha256"], "timing": meta["timing"],
                "texPasses": len(re.findall(rb"Run number \d+ of rule ['\"](?:pdf|xe|lua)latex['\"]", log)),
                "pdfTextSha256": hashlib.sha256(content).hexdigest(),
                "pdfBytes": pdf.stat().st_size, "seedSha256": seed_fingerprint(seed),
                "seedFiles": len(seed)}, seed, raster_pages(pdf, root, env) if visual else None


def compare_incremental(data, main, engine, timeout, versions, root, cache, *, policy='full'):
    if policy not in ('full', 'prefix-only'):
        raise ValueError('Unknown experimental seed policy')
    baseline, edited = read_pair(data)
    before, before_digest = snapshot(baseline, main, root / "baseline-input")
    after, after_digest = snapshot(edited, main, root / "edited-input")
    if not eligible_changes(before, after, main, engine):
        raise ValueError("Only existing .tex content edits with identical remaining inputs are eligible")
    changed = sorted(name for name in before if before[name] != after[name])

    def run(label, body, paths, expected_digest, seed=None):
        work = root / label
        biber = cache / label
        work.mkdir()
        biber.mkdir()
        try:
            env = job_environment(work, biber)
            result = compile_job(body, main, engine, timeout, versions, work, env, internal_seed=seed)
            return summarize(result, paths, main, work, env, visual=label != "baseline-cold",
                             expected_digest=expected_digest, input_seed=seed)
        finally:
            shutil.rmtree(work)
            shutil.rmtree(biber)

    old, seed, _ = run("baseline-cold", baseline, before, before_digest)
    original_seed = seed
    if policy == "prefix-only":
        seed, selection = prefix_seed(seed, before, after, main, engine)
    else:
        selection = {"policy": "full", "reason": "legacy-experiment",
                     "retained": sorted(seed), "discarded": []}
    warm, _, warm_pages = run("edited-warm", edited, after, after_digest, seed if seed else None)
    clean, _, clean_pages = run("edited-cold", edited, after, after_digest)
    visual = compare_pages(warm_pages, clean_pages)
    checks = {"sameEditedInput": warm["projectSha256"] == clean["projectSha256"] == after_digest,
              "sameExtractedText": warm["pdfTextSha256"] == clean["pdfTextSha256"],
              "sameSelectedAux": warm["seedSha256"] == clean["seedSha256"],
              "sameRaster": visual["sameRaster"],
              "observedTeXPasses": all(row["texPasses"] > 0 for row in (old, warm, clean))}
    return {"schema": 1, "mode": "experimental-only", "engine": engine, "main": main,
            "changed": changed, "baseline": old, "warm": warm, "clean": clean,
            "seededFiles": len(seed), "seededBytes": sum(map(len, seed.values())),
            "availableSeedFiles": len(original_seed), "seedSelection": selection,
            "seededAuxiliary": bool(seed),
            "texPassesSaved": clean["texPasses"] - warm["texPasses"],
            "elapsedMsSaved": clean["timing"]["elapsedMs"] - warm["timing"]["elapsedMs"],
            **checks, "comparisonPassed": all(checks.values()),
            "blockers": [name for name, passed in checks.items() if not passed],
            "visual": visual,
            "note": "Raster evidence at 72 DPI is not complete visual or mathematical equivalence; never publish the warm result as final."}
