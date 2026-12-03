"""Administrator-only experiment. No network API; no persisted build state.

Run in the existing disposable native container, with trusted manuscripts.
A fresh baseline and independent workspaces for each paired trial are used,
not a new security boundary.
"""
import hashlib
import io
import json
from pathlib import Path
from statistics import median
import re
import shutil
import subprocess
import zipfile

from native_job import unpack_project, read_build_spec, compile_job, job_environment, read_regular, project_fingerprint
from native_seed import eligible_changes, seed_from_result, seed_fingerprint, check_experiment_evidence, prefix_seed
from native_pdf_audit import raster_pages, compare_pages
from native_resume import permitted_sources, inspect_tree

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


def summarize(raw, paths, main, root, env, *, visual=False, expected_digest, input_seed, input_resume=None):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        meta = json.loads(z.read("result.json"))
        check_experiment_evidence(meta, expected_digest, input_seed)
        if (input_resume is None and "experimentalResume" in meta
                or input_resume is not None and meta.get("experimentalResume") != input_resume):
            raise ValueError("Persistent experiment state evidence mismatch")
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


def benchmark_summary(pairs):
    """Aggregate completed paired trials; timings are observations, not gates."""
    if not 1 <= len(pairs) <= 3:
        raise ValueError("Expected one to three benchmark pairs")
    first = pairs[0]
    checks = {key: all(pair["checks"][key] for pair in pairs)
              for key in first["checks"]}
    # A pair can match internally while both outputs vary across runs.
    def identity(pair):
        clean = pair["clean"]
        return (clean["projectSha256"], clean["pdfTextSha256"], clean["seedSha256"],
                pair["visual"]["clean"]["pages"], pair["visual"]["clean"]["sha256"])
    checks["repeatableColdEvidence"] = all(identity(pair) == identity(first) for pair in pairs)
    samples = []
    for i, pair in enumerate(pairs, 1):
        warm, clean = pair["warm"], pair["clean"]
        samples.append({"trial": i, "order": pair["order"],
                        "warmMs": warm["timing"]["elapsedMs"],
                        "coldMs": clean["timing"]["elapsedMs"],
                        "warmTeXPasses": warm["texPasses"], "coldTeXPasses": clean["texPasses"],
                        "elapsedMsSaved": clean["timing"]["elapsedMs"] - warm["timing"]["elapsedMs"],
                        "texPassesSaved": clean["texPasses"] - warm["texPasses"],
                        "comparisonPassed": all(pair["checks"].values()),
                        "blockers": [key for key, passed in pair["checks"].items() if not passed],
                        "evidence": {kind: {
                            "projectSha256": pair[kind]["projectSha256"],
                            "pdfTextSha256": pair[kind]["pdfTextSha256"],
                            "seedSha256": pair[kind]["seedSha256"],
                            "raster": pair["visual"][kind]}
                            for kind in ("warm", "clean")}})
    return checks, {
        "trials": len(samples), "samples": samples,
        "medianWarmMs": median(s["warmMs"] for s in samples),
        "medianColdMs": median(s["coldMs"] for s in samples),
        "medianPairedMsSaved": median(s["elapsedMsSaved"] for s in samples),
        "medianTeXPassesSaved": median(s["texPassesSaved"] for s in samples),
        "fasterTrials": sum(s["elapsedMsSaved"] > 0 for s in samples),
        "fewerPassTrials": sum(s["texPassesSaved"] > 0 for s in samples),
        "allComparisonsPassed": all(checks.values()),
        "note": "Small paired sample; no statistical speedup claim. Baseline, text extraction and raster checks are excluded from compile timing."}


def compare_incremental(data, main, engine, timeout, versions, root, cache, *, policy='full', repeats=1):
    if policy not in ('full', 'prefix-only'):
        raise ValueError('Unknown experimental seed policy')
    if type(repeats) is not int or not 1 <= repeats <= 3:
        raise ValueError("Expected one to three incremental trials")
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
    pairs = []
    for i in range(repeats):
        order = ["warm", "clean"] if i % 2 == 0 else ["clean", "warm"]
        trial = {}
        rasters = {}
        for kind in order:
            trial[kind], _, rasters[kind] = run(
                f"edited-{kind}-{i+1}", edited, after, after_digest,
                seed if kind == "warm" and seed else None)
        warm, clean = trial["warm"], trial["clean"]
        visual = compare_pages(rasters["warm"], rasters["clean"])
        checks = {"sameEditedInput": warm["projectSha256"] == clean["projectSha256"] == after_digest,
                  "sameExtractedText": warm["pdfTextSha256"] == clean["pdfTextSha256"],
                  "sameSelectedAux": warm["seedSha256"] == clean["seedSha256"],
                  "sameRaster": visual["sameRaster"],
                  "observedTeXPasses": all(row["texPasses"] > 0 for row in (old, warm, clean))}
        pairs.append({"order": order, "warm": warm, "clean": clean, "visual": visual, "checks": checks})
    checks, benchmark = benchmark_summary(pairs)
    # Preserve the historical first-pair fields for existing CI consumers.
    warm, clean, visual = pairs[0]["warm"], pairs[0]["clean"], pairs[0]["visual"]
    return {"schema": 1, "mode": "experimental-only", "engine": engine, "main": main,
            "changed": changed, "baseline": old, "warm": warm, "clean": clean,
            "seededFiles": len(seed), "seededBytes": sum(map(len, seed.values())),
            "availableSeedFiles": len(original_seed), "seedSelection": selection,
            "seededAuxiliary": bool(seed),
            "texPassesSaved": clean["texPasses"] - warm["texPasses"],
            "elapsedMsSaved": clean["timing"]["elapsedMs"] - warm["timing"]["elapsedMs"],
            "benchmark": benchmark,
            **checks, "comparisonPassed": all(checks.values()),
            "blockers": [name for name, passed in checks.items() if not passed],
            "visual": visual,
            "note": "Raster evidence at 72 DPI is not complete visual or mathematical equivalence; never publish the warm result as final."}


def compare_persistent(data, main, engine, timeout, versions, root, cache):
    """Keep actual latexmk state within one disposable administrator job only."""
    baseline, edited = read_pair(data)
    before, before_digest = snapshot(baseline, main, root / "baseline-input")
    after, after_digest = snapshot(edited, main, root / "edited-input")
    if not permitted_sources(before) or not eligible_changes(before, after, main, engine):
        raise ValueError("Persistent experiment requires content edits of existing ASCII TeX-only inputs")
    changed = sorted(name for name in before if before[name] != after[name])
    work, clean_work = root / "persistent-work", root / "persistent-cold"
    warm_cache, cold_cache = cache / "persistent-work", cache / "persistent-cold"
    for directory in (work, clean_work, warm_cache, cold_cache):
        directory.mkdir()
    try:
        env = job_environment(work, warm_cache)
        clean_env = job_environment(clean_work, cold_cache)
        old_result = compile_job(baseline, main, engine, timeout, versions, work, env)
        old, _, _ = summarize(old_result, before, main, work, env,
                              expected_digest=before_digest, input_seed=None)
        state = inspect_tree(work / "project", before, main, require_state=True)
        if any(state[name] != before[name] for name in before):
            raise ValueError("Baseline changed original project inputs")
        resume = {"schema": 1, "changed": changed,
                  "baselineDatabaseSha256": state[main[:-4] + ".fdb_latexmk"]}
        warm_result = compile_job(edited, main, engine, timeout, versions, work, env,
                                  internal_resume=before)
        warm, _, warm_pages = summarize(warm_result, after, main, work, env, visual=True,
                                        expected_digest=after_digest, input_seed=None, input_resume=resume)
        clean_result = compile_job(edited, main, engine, timeout, versions, clean_work, clean_env)
        clean, _, clean_pages = summarize(clean_result, after, main, clean_work, clean_env, visual=True,
                                           expected_digest=after_digest, input_seed=None)
        for path in (work / "project", clean_work / "project"):
            final = inspect_tree(path, after, main, require_state=True)
            if any(final[name] != after[name] for name in after):
                raise ValueError("Edited compilation changed original project inputs")
        visual = compare_pages(warm_pages, clean_pages)
        checks = {"sameEditedInput": warm["projectSha256"] == clean["projectSha256"] == after_digest,
                  "sameExtractedText": warm["pdfTextSha256"] == clean["pdfTextSha256"],
                  "sameSelectedAux": warm["seedSha256"] == clean["seedSha256"],
                  "sameRaster": visual["sameRaster"],
                  "observedTeXPasses": all(row["texPasses"] > 0 for row in (old, warm, clean))}
        return {"schema": 1, "mode": "persistent-experiment-only", "main": main, "engine": engine,
                "changed": changed, "resume": resume, "baseline": old, "warm": warm, "clean": clean,
                **checks, "comparisonPassed": all(checks.values()),
                "blockers": [name for name, passed in checks.items() if not passed],
                "visual": visual, "texPassesSaved": clean["texPasses"] - warm["texPasses"],
                "elapsedMsSaved": clean["timing"]["elapsedMs"] - warm["timing"]["elapsedMs"],
                "note": "Same disposable workspace, no exported build cache or warm PDF. Cold comparison remains mandatory."}
    finally:
        for directory in (work, clean_work, warm_cache, cold_cache):
            shutil.rmtree(directory)
