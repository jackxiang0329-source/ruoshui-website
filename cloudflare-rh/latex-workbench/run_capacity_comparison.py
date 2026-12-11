"""Matched local-only trials on two disposable containers of the same image."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

from capacity_candidate import candidate_identities, fixed_assets, identity, SCOPE
from local_publication_network import LocalPublicationNetwork
from verify_chinese_overlay import validate_report

HERE = Path(__file__).resolve().parent
RESOURCE_ROOT = "/usr/share/nginx/html/texlyre/core/busytex"
OVERLAY_FILES = ("texlive-rhmath-zh.js", "texlive-rhmath-zh.data", "rhmath-chinese-overlay.json")


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True, timeout=180).strip()


def verified_overlay(directory, pins):
    report = directory / OVERLAY_FILES[2]
    identity(report, 64 * 1024 * 1024)
    parsed = validate_report(report.read_bytes())
    if parsed["baseLoader"] != pins["texlive-extra.js"]:
        raise ValueError("Incorrect overlay base loader")
    for name in OVERLAY_FILES[:2]:
        if identity(directory / name, pins[name]["bytes"]) != pins[name] or parsed["assets"][name] != pins[name]:
            raise ValueError("Incorrect fixed overlay identity: " + name)
    return report


def trial(label, image, overlay, report, candidate, output, repetitions, fixture="article"):
    cid = docker("run", "--detach", "--rm", "--pull", "never",
                 "--security-opt", "no-new-privileges:true",
                 "--publish", "127.0.0.1::80", image)
    if not re.fullmatch(r"[a-f0-9]{64}", cid):
        raise RuntimeError("Unexpected container identity")
    try:
        inspected = json.loads(docker("inspect", cid))[0]
        if inspected["Image"] != image or inspected["Mounts"]:
            raise RuntimeError("Unexpected container image or mounted volumes")
        published = inspected["NetworkSettings"]["Ports"]
        if set(published) != {"80/tcp"} or len(published["80/tcp"]) != 1:
            raise RuntimeError("Unexpected published ports")
        port = published["80/tcp"][0]
        if port["HostIp"] != "127.0.0.1":
            raise RuntimeError("Capacity trial must be loopback-only")
        origin = "http://127.0.0.1:" + port["HostPort"]
        network = LocalPublicationNetwork(origin)
        for name in OVERLAY_FILES:
            docker("cp", str(overlay / name), cid + ":" + RESOURCE_ROOT + "/" + name)
        if candidate is not None:
            for name in ("busytex.js", "busytex.wasm"):
                docker("cp", str(candidate / name), cid + ":" + RESOURCE_ROOT + "/" + name)
        for _ in range(30):
            try:
                with network.open(origin + "/texlyre/rhmath-quick/", timeout=3) as response:
                    if response.status == 200:
                        break
            except (OSError, ValueError):
                time.sleep(1)
        else:
            raise RuntimeError("Local test editor did not start")
        flags = ["--capacity-baseline"] if candidate is None else ["--capacity-engine-dir", str(candidate)]
        if fixture == "book":
            flags.append("--capacity-book-trials")
        elif fixture == "longbook":
            flags.append("--capacity-longbook-trials")
        mode_args = ["--mode", "full"] if fixture == "full" else ["--mode", "chinese-fonts", "--engine", "lua", "--font-repetitions", str(repetitions)]
        command = [sys.executable, "-u", str(HERE / "test-browser.py"), *mode_args,
                   "--local-only", "--require-chinese-overlay", "--overlay-report", str(report), *flags]
        with (output / (label + ".log")).open("x", encoding="utf-8") as log:
            result = subprocess.run(command, cwd=HERE, env={**os.environ, "LATEX_TEST_ORIGIN": origin},
                                    stdout=log, stderr=subprocess.STDOUT, timeout=5700)
        return result.returncode
    finally:
        docker("stop", "--time", "5", cid)


def summarize_trial_log(path, repetitions, exit_code, fixture="article", expected_limit=None):
    """Require one explicit terminal result per planned trial; no inferred pass."""
    if fixture not in ("article", "book", "longbook"):
        raise ValueError("Unexpected trial fixture")
    if expected_limit is not None and (type(expected_limit) is not int or expected_limit not in (603979776, 1073741824)):
        raise ValueError("Unexpected fixed runtime limit")
    rows = {f"lua/{fixture}/cold-{i}": {"status": "missing"} for i in range(1, repetitions + 1)}
    started = set()
    cold_processes = set()
    issues = []
    if not path.is_file():
        return {"complete": False, "trials": rows, "issues": ["missing browser log"]}
    with path.open(encoding="utf-8", errors="replace") as handle:
        for line in handle:
            line = line.rstrip("\r\n")
            match = re.fullmatch(r"START: (lua/(?:article|book|longbook)/cold-\d+)", line)
            if match:
                label = match[1]
                if label not in rows or label in started:
                    issues.append("unexpected or duplicate start: " + label)
                else:
                    started.add(label)
                continue
            match = re.fullmatch(r"COLD-PROCESS: (lua/(?:article|book|longbook)/cold-\d+)", line)
            if match:
                label = match[1]
                if label not in started or label in cold_processes or rows[label]["status"] != "missing":
                    issues.append("unexpected or duplicate cold process: " + label)
                else:
                    cold_processes.add(label)
                    rows[label]["freshBrowser"] = True
                continue
            match = re.fullmatch(r"TRIAL-RESULT: (lua/(?:article|book|longbook)/cold-\d+) (pass|fail)", line)
            if match:
                label, status = match.groups()
                if label not in started or label not in rows or rows[label]["status"] != "missing":
                    issues.append("unexpected or duplicate terminal result: " + label)
                else:
                    rows[label]["status"] = status
                continue
            match = re.fullmatch(r"CAPACITY: (lua/(?:article|book|longbook)/cold-\d+) (.+)", line)
            if match:
                label, raw = match.groups()
                try:
                    value = json.loads(raw)
                    if (label not in rows or rows[label]["status"] != "fail"
                            or "capacity" in rows[label] or not isinstance(value, dict)
                            or set(value) != {"requestedBytes", "limitBytes"}
                            or any(type(v) is not int for v in value.values())
                            or label not in cold_processes
                            or not 0 < value["limitBytes"] < value["requestedBytes"]
                            or (expected_limit is not None and value["limitBytes"] != expected_limit)):
                        raise ValueError("invalid capacity evidence")
                    rows[label]["capacity"] = value
                except (ValueError, TypeError):
                    issues.append("invalid capacity evidence: " + label)
                continue
            # Reject unexpected engine labels and malformed reserved evidence, not ordinary compiler output.
            if line.startswith(("START: ", "COLD-PROCESS: ", "TRIAL-RESULT: ", "CAPACITY: ")):
                issues.append("unexpected or malformed evidence: " + line[:200])
    complete = not issues and started == set(rows) and all(
        r["status"] != "missing" and label in cold_processes
        for label, r in rows.items())
    if complete and (type(exit_code) is not int or (exit_code == 0) != all(r["status"] == "pass" for r in rows.values())):
        issues.append("exit code disagrees with terminal trial results")
        complete = False
    return {"complete": complete, "trials": rows, "issues": issues}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", required=True, help="already built overlay-enabled editor immutable image ID")
    parser.add_argument("--overlay", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--repetitions", type=int, choices=range(1, 6), default=3)
    parser.add_argument("--fixture", choices=("article", "book", "longbook"), default="article")
    args = parser.parse_args()
    if not re.fullmatch(r"sha256:[a-f0-9]{64}", args.image):
        parser.error("Image must be an immutable local sha256 ID, never a tag")
    if not all(p.is_absolute() for p in (args.overlay, args.candidate, args.output)):
        parser.error("Artifact and output directories must be absolute")
    pins = fixed_assets()
    candidate = candidate_identities(args.candidate, pins)
    report = verified_overlay(args.overlay, pins)
    args.output.mkdir(mode=0o700)
    results = {}
    for label, pair in (("baseline", None), ("candidate", args.candidate)):
        try:
            results[label] = {"exitCode": trial(label, args.image, args.overlay, report, pair,
                                                args.output, args.repetitions, args.fixture)}
        except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
            results[label] = {"exitCode": None, "infrastructureError": str(error)[:2000]}
        results[label]["browserEvidence"] = summarize_trial_log(
            args.output / (label + ".log"), args.repetitions, results[label]["exitCode"], args.fixture,
            expected_limit=603979776 if pair is None else 1073741824)
        # Persist after each run, even if the next trial fails.
        evidence = {"schema": 1, "scope": SCOPE, "image": args.image,
                    "candidate": candidate, "repetitions": args.repetitions, "fixture": args.fixture,
                    "trials": results, "releaseReady": False}
        (args.output / "comparison.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(evidence, indent=2))
    # A baseline failure must never become a green release gate.
    return 0 if all(row["exitCode"] == 0 and row["browserEvidence"]["complete"]
                    for row in results.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
