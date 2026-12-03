"""Administrator CLI for auditing and verifying local native image revisions.

No download, tag changes, package installation, or service restart is performed.
"""
import argparse
import json
import secrets
import subprocess
from pathlib import Path

from native_bridge import resolve_image, native_environment_lock, verify_native_environment, docker_args


def native_font_catalog(image):
    name = "rhmath-font-catalog-" + secrets.token_hex(12)
    command = docker_args(image, name, "xelatex", "main.tex")
    command[-6:] = ["--font-catalog"]
    try:
        raw = subprocess.check_output(command, stdin=subprocess.DEVNULL, timeout=300)
        if len(raw) > 32 * 1024 * 1024:
            raise ValueError("Oversized native font catalog")
        report = json.loads(raw)
        if (not isinstance(report, dict) or report.get("schema") != 1
                or report.get("release") != "2026"
                or not isinstance(report.get("texliveFiles"), list)
                or not isinstance(report.get("fontconfigFaces"), list)
                or len(report["texliveFiles"]) > 32768 or len(report["fontconfigFaces"]) > 8192):
            raise ValueError("Invalid native font catalog")
        return {"imageId": image, **report}
    finally:
        subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=20, check=False)


def native_package_catalog(image, resources=False):
    name = "rhmath-package-catalog-" + secrets.token_hex(12)
    command = docker_args(image, name, "xelatex", "main.tex")
    command[-6:] = ["--resource-catalog" if resources else "--package-catalog"]
    try:
        raw = subprocess.check_output(command, stdin=subprocess.DEVNULL, timeout=300)
        if len(raw) > (32 if resources else 8) * 1024 * 1024:
            raise ValueError("Oversized native package catalog")
        report = json.loads(raw)
        if (not isinstance(report, dict) or report.get("schema") != 1
                or report.get("release") != "2026" or report.get("scheme") != "scheme-full"
                or not isinstance(report.get("packages"), list)
                or not 1 <= len(report["packages"]) <= 32768):
            raise ValueError("Invalid native package catalog")
        if resources:
            if not isinstance(report.get("resources"), list) or len(report["resources"]) > 65536:
                raise ValueError("Invalid resource catalog")
            if report.get("tlpdbSha256") != native_environment_lock(image).get("tlpdbSha256"):
                raise ValueError("Resource catalog environment mismatch")
        return {**report, "imageId": image}
    finally:
        subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=20, check=False)


def native_package_file_audit(image, names, lock=None):
    import re
    if (not isinstance(names, (list, tuple)) or not 1 <= len(names) <= 32
            or any(not isinstance(n, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}", n) for n in names)
            or len(set(names)) != len(names)):
        raise ValueError("Invalid package file audit selection")
    lock = native_environment_lock(image) if lock is None else lock
    if lock.get("imageId") != image:
        raise ValueError("Audit environment image mismatch")
    name = "rhmath-package-files-" + secrets.token_hex(12)
    command = docker_args(image, name, "xelatex", "main.tex")
    command[-6:] = ["--audit-package=" + n for n in sorted(names)]
    try:
        raw = subprocess.check_output(command, stdin=subprocess.DEVNULL, timeout=300)
        if len(raw) > 1024 * 1024:
            raise ValueError("Oversized package file audit")
        report = json.loads(raw)
        if (not isinstance(report, dict) or report.get("schema") != 1
                or report.get("release") != "2026" or report.get("scope") != "distribution-runfile-presence"
                or report.get("tlpdbSha256") != lock.get("tlpdbSha256")
                or not re.fullmatch(r"[a-f0-9]{64}", str(report.get("tlpdbSha256")))
                or not isinstance(report.get("packages"), list)):
            raise ValueError("Invalid package file audit identity")
        rows = report["packages"]
        if len(rows) != len(names) or any(not isinstance(row, dict) for row in rows):
            raise ValueError("Invalid audited package count")
        if [row.get("name") for row in rows] != sorted(names):
            raise ValueError("Package file audit selection mismatch")
        for row in rows:
            counters = ("revision", "distributionRunfiles", "otherRunfiles", "present", "omitted")
            if any(type(row.get(k)) is not int or row[k] < 0 for k in counters):
                raise ValueError("Invalid package file audit counts")
            problems = row.get("problems")
            examples = row.get("examples")
            if (not isinstance(problems, dict) or set(problems) != {"missing", "outside", "nonregular", "unreadable"}
                    or any(type(v) is not int or v < 0 for v in problems.values())
                    or not isinstance(examples, list) or len(examples) > 20):
                raise ValueError("Invalid package file audit problems")
            seen = set()
            for example in examples:
                if (not isinstance(example, dict) or set(example) != {"path", "reason"}
                        or not isinstance(example["path"], str) or not example["path"]
                        or len(example["path"].encode("utf-8")) > 512
                        or any(ord(ch) < 32 or ord(ch) == 127 or ch in '\\:*?"<>|' for ch in example["path"])
                        or any(part in ("", ".", "..") for part in example["path"].split("/"))
                        or not isinstance(example["reason"], str) or example["reason"] not in problems
                        or example["path"] in seen):
                    raise ValueError("Invalid package file audit example")
                seen.add(example["path"])
            bad = sum(problems.values())
            if (row["present"] + bad != row["distributionRunfiles"]
                    or row["omitted"] + len(examples) != bad
                    or row.get("status") != ("issues" if bad else "present" if row["distributionRunfiles"] else "not-covered")):
                raise ValueError("Inconsistent package file audit counts")
        if sum(row["distributionRunfiles"] + row["otherRunfiles"] for row in rows) > 20000:
            raise ValueError("Package file audit exceeds runfile limit")
        return {**report, "imageId": image}
    finally:
        subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=20, check=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify", type=Path, help="Verify an existing reviewed environment lock")
    mode.add_argument("--fonts", action="store_true", help="Export installed font catalog")
    mode.add_argument("--packages", action="store_true", help="Export installed package catalog")
    mode.add_argument("--resources", action="store_true", help="Export package catalog with registered runtime resource files")
    mode.add_argument("--audit-package", action="append", metavar="PACKAGE", help="Audit selected installed distribution runfiles")
    args = parser.parse_args()
    image = resolve_image(args.image)
    if args.verify:
        verify_native_environment(image, args.verify)
        print("Verified native environment:", image)
    elif args.audit_package:
        report = native_package_file_audit(image, args.audit_package)
        print(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True))
        if any(row["status"] != "present" or row["otherRunfiles"] for row in report["packages"]):
            raise SystemExit(2)
    elif args.packages or args.resources:
        print(json.dumps(native_package_catalog(image, resources=args.resources), ensure_ascii=False, separators=(",", ":")))
    elif args.fonts:
        print(json.dumps(native_font_catalog(image), ensure_ascii=False, indent=2, sort_keys=True))
    else:
        print(json.dumps(native_environment_lock(image), ensure_ascii=False, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
