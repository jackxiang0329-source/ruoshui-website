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


def trial(label, image, overlay, report, candidate, output, repetitions):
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
        command = [sys.executable, "-u", str(HERE / "test-browser.py"),
                   "--mode", "chinese-fonts", "--engine", "lua", "--font-repetitions", str(repetitions),
                   "--local-only", "--require-chinese-overlay", "--overlay-report", str(report), *flags]
        with (output / (label + ".log")).open("x", encoding="utf-8") as log:
            result = subprocess.run(command, cwd=HERE, env={**os.environ, "LATEX_TEST_ORIGIN": origin},
                                    stdout=log, stderr=subprocess.STDOUT, timeout=5700)
        return result.returncode
    finally:
        docker("stop", "--time", "5", cid)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", required=True, help="already built overlay-enabled editor immutable image ID")
    parser.add_argument("--overlay", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--repetitions", type=int, choices=range(1, 6), default=3)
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
                                                args.output, args.repetitions)}
        except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
            results[label] = {"exitCode": None, "infrastructureError": str(error)[:2000]}
        # Persist after each run, even if the next trial fails.
        evidence = {"schema": 1, "scope": SCOPE, "image": args.image,
                    "candidate": candidate, "repetitions": args.repetitions,
                    "trials": results, "releaseReady": False}
        (args.output / "comparison.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(evidence, indent=2))
    # A baseline failure must never become a green release gate.
    return 0 if all(row["exitCode"] == 0 for row in results.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
