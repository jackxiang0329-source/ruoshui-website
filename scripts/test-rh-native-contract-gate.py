"""Fail-closed lightweight unittest gate. No native runtime or deployment required."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "cloudflare-rh" / "latex-workbench"
SUITES = ("test_native_job.py", "test_native_sync_query.py", "test_native_sync_gateway.py")


def run_suite(pattern, *, root=ROOT, runner=None):
    if pattern not in SUITES or not (root / pattern).is_file():
        raise RuntimeError("Required native contract suite missing: " + pattern)
    loader = unittest.TestLoader()
    suite = loader.discover(str(root), pattern=pattern)
    count = suite.countTestCases()
    if loader.errors or count == 0:
        raise RuntimeError("Native contract discovery failed or empty: " + pattern)
    result = (runner or unittest.TextTestRunner(verbosity=2)).run(suite)
    skips = len(result.skipped)
    print(f"CONTRACT {pattern}: discovered={count} ran={result.testsRun} skipped={skips}", flush=True)
    for case, reason in result.skipped:
        print(f"SKIPPED {case.id()}: {reason}", flush=True)
    return result.wasSuccessful() and result.testsRun == count and count > skips


def main():
    ok = True
    for pattern in SUITES:
        ok = run_suite(pattern) and ok
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
