from pathlib import Path
import unittest

ROOT = Path('cloudflare-rh/latex-workbench').resolve()
SUITES = ('test_native_job.py', 'test_native_sync_query.py', 'test_native_sync_gateway.py')
EXPECTED_OPTIONAL = {'test_real_cli_round_trip', 'test_real_include_single_line_explicit_paragraph'}


def run_contract(root, runner=None):
    ok = True
    for pattern in SUITES:
        if not (root / pattern).is_file():
            raise RuntimeError('Required native contract missing: ' + pattern)
        loader = unittest.TestLoader()
        suite = loader.discover(str(root), pattern=pattern)
        count = suite.countTestCases()
        if loader.errors or count == 0:
            raise RuntimeError('Native contract discovery failed or empty: ' + pattern)
        result = (runner or unittest.TextTestRunner(verbosity=2)).run(suite)
        allowed = EXPECTED_OPTIONAL if pattern == 'test_native_sync_query.py' else set()
        skips = {case.id().rsplit('.', 1)[-1] for case, _ in result.skipped}
        valid = (result.wasSuccessful() and result.testsRun == count
                 and count > len(result.skipped) and skips <= allowed
                 and len(skips) == len(result.skipped))
        print(f'CONTRACT {pattern}: discovered={count} ran={result.testsRun} skipped={len(result.skipped)} passed={valid}', flush=True)
        ok = valid and ok
    return ok


if __name__ == '__main__':
    raise SystemExit(0 if run_contract(ROOT) else 1)
