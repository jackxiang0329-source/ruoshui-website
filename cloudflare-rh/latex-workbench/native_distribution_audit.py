"""Read-only administrator audit of all installed individual TeX Live packages."""
import argparse
import json
import re
import subprocess
import sys


NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}\Z")
SHA = re.compile(r"[a-f0-9]{64}\Z")


def audit_distribution(image, lock, catalog, audit_batch, batch_size=32, progress=None):
    if type(batch_size) is not int or not 1 <= batch_size <= 32:
        raise ValueError("Invalid audit batch size")
    fingerprint = lock.get("tlpdbSha256")
    if (not re.fullmatch(r"sha256:[a-f0-9]{64}", image)
            or lock.get("imageId") != image or not isinstance(fingerprint, str)
            or not SHA.fullmatch(fingerprint) or catalog.get("imageId") != image
            or catalog.get("tlpdbSha256") != fingerprint
            or catalog.get("schema") != 1 or catalog.get("release") != "2026"
            or catalog.get("scheme") != "scheme-full"):
        raise ValueError("Catalog and immutable environment lock mismatch")
    packages = catalog.get("packages")
    if not isinstance(packages, list) or not 1 <= len(packages) <= 32768:
        raise ValueError("Invalid installed catalog size")
    seen, selected = set(), {}
    for p in packages:
        if not isinstance(p, dict):
            raise ValueError("Invalid catalog record")
        name, revision, category = p.get("name"), p.get("revision"), p.get("category")
        if (not isinstance(name, str) or not NAME.fullmatch(name) or name in seen
                or type(revision) is not int or not 0 <= revision <= 999999999
                or not isinstance(category, str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,31}", category)):
            raise ValueError("Invalid or duplicate catalog record")
        seen.add(name)
        if category == "Package":
            selected[name] = revision
    if not selected:
        raise ValueError("No installed individual packages")
    names = sorted(selected)
    rows = []
    failed = []
    for start in range(0, len(names), batch_size):
        batch = names[start:start + batch_size]
        try:
            result = audit_batch(image, batch, lock)
            data = result.get("packages")
            if (result.get("imageId") != image or result.get("tlpdbSha256") != fingerprint
                    or result.get("schema") != 1 or result.get("release") != "2026"
                    or result.get("scope") != "distribution-runfile-presence"
                    or not isinstance(data, list) or [p.get("name") for p in data] != batch
                    or any(p.get("revision") != selected[p["name"]] for p in data)):
                raise ValueError("Audit batch identity mismatch")
            # The existing native_package_file_audit validates detailed counts and paths.
            rows.extend(data)
        except (ValueError, OSError, subprocess.SubprocessError, AttributeError, KeyError, TypeError):
            # Do not leak container stderr, paths or arbitrary exception messages.
            failed.extend(batch)
        if progress:
            progress(min(start + len(batch), len(names)), len(names))
    counts = {"packages": len(names), "audited": len(rows), "failed": len(failed),
              "distributionRunfiles": sum(p["distributionRunfiles"] for p in rows),
              "present": sum(p["present"] for p in rows),
              "otherRunfiles": sum(p["otherRunfiles"] for p in rows),
              "packagesWithIssues": sum(p["status"] == "issues" for p in rows),
              "packagesWithoutDistributionRunfiles": sum(p["status"] == "not-covered" for p in rows)}
    complete = not failed and len(rows) == len(names)
    passed = complete and counts["distributionRunfiles"] > 0 and counts["present"] == counts["distributionRunfiles"] and not counts["packagesWithIssues"]
    return {"schema": 1, "scope": "installed-individual-package-distribution-runfile-presence",
            "release": "2026", "imageId": image, "tlpdbSha256": fingerprint,
            "complete": complete, "distributionPresencePassed": passed,
            "counts": counts, "failedPackages": failed, "packages": rows}


def self_test():
    import unittest
    image = "sha256:" + "a" * 64
    lock = {"imageId": image, "tlpdbSha256": "b" * 64}
    catalog = {**lock, "schema": 1, "release": "2026", "scheme": "scheme-full",
               "packages": [{"name": n, "revision": i, "category": c} for i, (n, c) in enumerate(
                   [("z", "Package"), ("scheme-full", "Scheme"), ("a", "Package"), ("b", "Package")])]}
    def fake(img, names, identity):
        assert img == image and identity is lock
        revisions = {p["name"]: p["revision"] for p in catalog["packages"]}
        return {**lock, "schema": 1, "release": "2026", "scope": "distribution-runfile-presence",
                "packages": [{"name": n, "revision": revisions[n], "distributionRunfiles": 1,
                              "present": 1, "otherRunfiles": int(n == "b"), "status": "present"} for n in names]}
    class Tests(unittest.TestCase):
        def test_batches_and_scope(self):
            calls = []
            result = audit_distribution(image, lock, catalog, fake, 2, lambda a, b: calls.append((a, b)))
            self.assertEqual(calls, [(2, 3), (3, 3)])
            self.assertEqual([p["name"] for p in result["packages"]], ["a", "b", "z"])
            self.assertTrue(result["distributionPresencePassed"])
            self.assertEqual(result["counts"]["otherRunfiles"], 1)
        def test_partial_failure_and_wrong_identity(self):
            def broken(img, names, identity):
                if names == ["a"]:
                    raise subprocess.TimeoutExpired("docker", 1)
                result = fake(img, names, identity)
                if names == ["b"]:
                    result["tlpdbSha256"] = "c" * 64
                return result
            result = audit_distribution(image, lock, catalog, broken, 1)
            self.assertEqual(result["failedPackages"], ["a", "b"])
            self.assertFalse(result["complete"])
            self.assertFalse(result["distributionPresencePassed"])
        def test_missing_file_and_empty_scope(self):
            def missing(*args):
                result = fake(*args)
                result["packages"][0].update(present=0, status="issues")
                return result
            self.assertFalse(audit_distribution(image, lock, catalog, missing)["distributionPresencePassed"])
            def empty(*args):
                result = fake(*args)
                for p in result["packages"]:
                    p.update(distributionRunfiles=0, present=0, status="not-covered")
                return result
            self.assertFalse(audit_distribution(image, lock, catalog, empty)["distributionPresencePassed"])
        def test_bad_catalog(self):
            with self.assertRaises(ValueError):
                audit_distribution(image, lock, {**catalog, "tlpdbSha256": "c" * 64}, fake)
            with self.assertRaises(ValueError):
                audit_distribution(image, lock, {**catalog, "packages": catalog["packages"] * 2}, fake)
            with self.assertRaises(ValueError):
                audit_distribution(image, lock, catalog, fake, 33)
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(Tests)
    return unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--image", help="Locally available reviewed native image")
    mode.add_argument("--self-test", action="store_true")
    parser.add_argument("--batch-size", type=int, choices=range(1, 33), default=32)
    args = parser.parse_args()
    if args.self_test:
        return 0 if self_test() else 1
    from native_bridge import resolve_image, native_environment_lock
    from native_environment import native_package_catalog, native_package_file_audit
    image = resolve_image(args.image)
    lock = native_environment_lock(image)
    catalog = native_package_catalog(image)
    report = audit_distribution(image, lock, catalog, native_package_file_audit, args.batch_size,
                                lambda n, total: print(f"Audited or attempted {n}/{total}", file=sys.stderr))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["distributionPresencePassed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
