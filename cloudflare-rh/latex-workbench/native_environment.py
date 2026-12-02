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


def native_package_catalog(image):
    name = "rhmath-package-catalog-" + secrets.token_hex(12)
    command = docker_args(image, name, "xelatex", "main.tex")
    command[-6:] = ["--package-catalog"]
    try:
        raw = subprocess.check_output(command, stdin=subprocess.DEVNULL, timeout=300)
        if len(raw) > 8 * 1024 * 1024:
            raise ValueError("Oversized native package catalog")
        report = json.loads(raw)
        if (not isinstance(report, dict) or report.get("schema") != 1
                or report.get("release") != "2026" or report.get("scheme") != "scheme-full"
                or not isinstance(report.get("packages"), list)
                or not 1 <= len(report["packages"]) <= 32768):
            raise ValueError("Invalid native package catalog")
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
    args = parser.parse_args()
    image = resolve_image(args.image)
    if args.verify:
        verify_native_environment(image, args.verify)
        print("Verified native environment:", image)
    elif args.packages:
        print(json.dumps(native_package_catalog(image), ensure_ascii=False, separators=(",", ":")))
    elif args.fonts:
        print(json.dumps(native_font_catalog(image), ensure_ascii=False, indent=2, sort_keys=True))
    else:
        print(json.dumps(native_environment_lock(image), ensure_ascii=False, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
