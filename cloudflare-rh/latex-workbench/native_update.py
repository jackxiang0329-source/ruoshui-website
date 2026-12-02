"""Administrator-only TeX Live 2026 candidate updater; never activates a service."""
import argparse
import json
import re
import secrets
import subprocess
import sys

from native_bridge import IMAGE, resolve_image, native_environment_lock
from native_candidate import review_candidate, package_map
from native_environment import native_package_catalog, native_package_file_audit

REPOSITORY = "https://mirror.ctan.org/systems/texlive/tlnet"
UPDATE = ["tlmgr", "--repository", REPOSITORY, "--verify-repo=all", "update", "--self", "--all"]
ENTRYPOINT = 'ENTRYPOINT ["python3","-B","/opt/rhmath/native_job.py"]'


def package_selection(packages):
    if not isinstance(packages, (list, tuple)) or len(packages) > 32:
        raise ValueError("Select at most 32 explicit package names")
    if any(not isinstance(p, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}", p)
           or p.lower().startswith(("scheme-", "collection-", "00texlive"))
           for p in packages):
        raise ValueError("Invalid individual TeX Live package name")
    if len(set(packages)) != len(packages):
        raise ValueError("Duplicate package selection")
    return tuple(sorted(packages))


def operation_command(packages=(), *, reinstall=False):
    names = package_selection(packages)
    if type(reinstall) is not bool or (reinstall and not names):
        raise ValueError("Reinstallation requires explicit package names")
    if not names:
        return list(UPDATE)
    return ["tlmgr", "--repository", REPOSITORY, "--verify-repo=all",
            "install", *(["--reinstall"] if reinstall else []), *names]


def update_command(image, name, packages=(), *, reinstall=False):
    if not IMAGE.fullmatch(image):
        raise ValueError("Immutable local image ID required")
    return ["docker", "create", "--pull=never", "--name", name, "--user", "0:0",
            "--network", "bridge", "--security-opt", "no-new-privileges",
            "--pids-limit", "256", "--memory", "4g", "--cpus", "2",
            "--entrypoint", "tlmgr", image, *operation_command(packages, reinstall=reinstall)[1:]]


def build_candidate(image, packages=(), *, reinstall=False):
    names = package_selection(packages)
    operation_command(names, reinstall=reinstall)
    previous = native_environment_lock(image)
    if names:
        old = package_map(native_package_catalog(image), previous)
        if reinstall:
            if any(p not in old or old[p][1] != "Package" for p in names):
                raise ValueError("Repair requires installed individual package records")
        elif any(p in old for p in names):
            raise ValueError("Selected package already installed; use repair for missing files or the full updater for upgrades")
    # Docker commit omits mounted volume data. Refuse images with declared
    # volumes instead of silently producing an incomplete candidate.
    volumes = json.loads(subprocess.check_output(
        ["docker", "image", "inspect", "--format", "{{json .Config.Volumes}}", image],
        timeout=15))
    if volumes is not None and volumes != {}:
        raise ValueError("Candidate update does not support images declaring volumes")
    name = "rhmath-update-" + secrets.token_hex(12)
    created = False
    try:
        subprocess.run(update_command(image, name, names, reinstall=reinstall), check=True, timeout=60,
                       stdout=sys.stderr, stderr=sys.stderr)
        created = True
        subprocess.run(["docker", "start", "-a", name], check=True, timeout=7200,
                       stdout=sys.stderr, stderr=sys.stderr)
        state = json.loads(subprocess.check_output(
            ["docker", "inspect", "--format", "{{json .State}}", name], timeout=15))
        if state.get("Status") != "exited" or state.get("ExitCode") != 0 or state.get("OOMKilled"):
            raise RuntimeError("Candidate package update did not complete successfully")
        # Restore the fixed worker entrypoint and non-root runtime user.
        candidate = subprocess.check_output(
            ["docker", "commit", "--change", "USER 65534:65534",
             "--change", ENTRYPOINT, "--change", "CMD []", name],
            timeout=900, text=True).strip()
        if not IMAGE.fullmatch(candidate) or candidate == image:
            raise ValueError("Candidate immutable image ID invalid")
        config = json.loads(subprocess.check_output(
            ["docker", "image", "inspect", "--format", "{{json .Config}}", candidate],
            timeout=15))
        if (config.get("User") != "65534:65534"
                or config.get("Entrypoint") != ["python3", "-B", "/opt/rhmath/native_job.py"]
                or config.get("Cmd") not in (None, [])
                or config.get("Volumes") not in (None, {})):
            raise ValueError("Candidate runtime configuration not restored")
        if native_environment_lock(image) != previous:
            raise ValueError("Retained previous environment changed")
        report = review_candidate(image, candidate, False)
        file_audit = None
        if names:
            installed = package_map(native_package_catalog(candidate), report["candidate"])
            if not set(names) <= installed.keys():
                raise ValueError("Requested packages missing from candidate catalog")
            file_audit = native_package_file_audit(candidate, names, report["candidate"])
            if any(row["revision"] != installed[row["name"]][0] for row in file_audit["packages"]):
                raise ValueError("Candidate runfile audit revision mismatch")
            if any(row["status"] != "present" or row["otherRunfiles"] for row in file_audit["packages"]):
                report["blockers"].append("selected-runfile-audit")
                report["eligibleForManualReview"] = False
        return {"schema": 1, "repository": REPOSITORY, "review": report,
                "candidateImageId": candidate, "activated": False,
                "operation": "reinstall" if reinstall else "install" if names else "update", "requestedPackages": list(names),
                "selectedRunfileAudit": file_audit}
    finally:
        # Also remove a partially created container if the create command
        # times out. Never remove or retag any images.
        if created:
            subprocess.run(["docker", "rm", "-f", name], check=True, timeout=30,
                           stdout=sys.stderr, stderr=sys.stderr)
        else:
            subprocess.run(["docker", "rm", "-f", name], check=False, timeout=30,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", required=True, help="Retained trusted local image")
    parser.add_argument("--apply", action="store_true", help="Explicitly allow networked CTAN update in a disposable container")
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--install", action="append", default=[], metavar="PACKAGE",
                           help="Select individual missing package; repeat up to 32 times")
    selection.add_argument("--reinstall", action="append", default=[], metavar="PACKAGE",
                           help="Repair installed individual package; repeat up to 32 times")
    args = parser.parse_args()
    try:
        reinstall = bool(args.reinstall)
        names = package_selection(args.reinstall if reinstall else args.install)
    except ValueError as exc:
        parser.error(str(exc))
    image = resolve_image(args.previous)
    if not args.apply:
        print(json.dumps({"schema": 1, "previousImageId": image,
                          "repository": REPOSITORY, "command": operation_command(names, reinstall=reinstall),
                          "operation": "reinstall" if reinstall else "install" if names else "update", "requestedPackages": list(names),
                          "executed": False, "activated": False}, indent=2))
        return 0
    report = build_candidate(image, names, reinstall=reinstall)
    print(json.dumps(report, indent=2, sort_keys=True))
    # A successfully built image is not approved; review matrix is separate.
    return 2 if report["review"]["blockers"] else 3


if __name__ == "__main__":
    sys.exit(main())
