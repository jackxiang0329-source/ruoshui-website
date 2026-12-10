"""Orchestration tests; mocked Docker/browser, actual evidence files."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import run_capacity_comparison as runner


class ComparisonTests(unittest.TestCase):
    def run_case(self, results):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            out = root / "evidence"
            argv = ["run_capacity_comparison.py", "--image", "sha256:" + "a"*64,
                    "--overlay", str(root / "overlay"), "--candidate", str(root / "candidate"),
                    "--output", str(out)]
            with patch("sys.argv", argv), patch.object(runner, "fixed_assets", return_value={}), \
                    patch.object(runner, "candidate_identities", return_value={"test": "synthetic"}), \
                    patch.object(runner, "verified_overlay", return_value=root / "report.json"), \
                    patch.object(runner, "trial", side_effect=results) as trial:
                status = runner.main()
                self.assertEqual(trial.call_count, 2)
                self.assertIsNone(trial.call_args_list[0].args[4])
                self.assertEqual(trial.call_args_list[1].args[4], root / "candidate")
                self.assertEqual(trial.call_args_list[1].args[6], 3)
            report = json.loads((out / "comparison.json").read_text())
            self.assertFalse(report["releaseReady"])
            self.assertEqual(report["scope"], runner.SCOPE)
            return status, report["trials"]

    def test_both_pass(self):
        self.assertEqual(self.run_case([0, 0]), (0, {"baseline": {"exitCode": 0}, "candidate": {"exitCode": 0}}))

    def test_baseline_failure_preserved(self):
        self.assertEqual(self.run_case([1, 0]), (1, {"baseline": {"exitCode": 1}, "candidate": {"exitCode": 0}}))

    def test_candidate_failure_preserved(self):
        self.assertEqual(self.run_case([0, 1]), (1, {"baseline": {"exitCode": 0}, "candidate": {"exitCode": 1}}))

    def test_infrastructure_failure_does_not_suppress_other_trial(self):
        status, rows = self.run_case([RuntimeError("test infrastructure"), 0])
        self.assertEqual(status, 1)
        self.assertEqual(rows["baseline"], {"exitCode": None, "infrastructureError": "test infrastructure"})
        self.assertEqual(rows["candidate"], {"exitCode": 0})


if __name__ == "__main__":
    unittest.main()
