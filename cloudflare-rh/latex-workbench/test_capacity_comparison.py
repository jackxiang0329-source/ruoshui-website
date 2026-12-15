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
            # Orchestration cases mock already-validated browser evidence;
            # dedicated parser cases below exercise real log files.
            with patch.object(runner, "summarize_trial_log", return_value={"complete": True}) as summarize, \
                    patch("sys.argv", argv), patch.object(runner, "fixed_assets", return_value={}), \
                    patch.object(runner, "candidate_identities", return_value={"test": "synthetic"}), \
                    patch.object(runner, "verified_overlay", return_value=root / "report.json"), \
                    patch.object(runner, "trial", side_effect=results) as trial:
                status = runner.main()
                self.assertEqual(trial.call_count, 2)
                self.assertIsNone(trial.call_args_list[0].args[4])
                self.assertEqual(trial.call_args_list[1].args[4], root / "candidate")
                self.assertEqual(trial.call_args_list[1].args[6], 3)
                self.assertEqual(trial.call_args_list[1].args[7], "article")
                self.assertEqual([call.kwargs["expected_limit"] for call in summarize.call_args_list], [603979776, 1073741824])
            report = json.loads((out / "comparison.json").read_text())
            self.assertFalse(report["releaseReady"])
            self.assertEqual(report["scope"], runner.SCOPE)
            self.assertTrue(all(row.pop("browserEvidence")["complete"] for row in report["trials"].values()))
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


class BrowserEvidenceTests(unittest.TestCase):
    def summarize(self, lines, code=0, repetitions=2, fixture="article", expected_limit=None):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "browser.log"
            path.write_text("\n".join(lines), encoding="utf-8")
            return runner.summarize_trial_log(path, repetitions, code, fixture, expected_limit)

    def test_complete_pass(self):
        rows = self.summarize(["START: lua/article/cold-1", "COLD-PROCESS: lua/article/cold-1", "TRIAL-RESULT: lua/article/cold-1 pass",
                               "START: lua/article/cold-2", "COLD-PROCESS: lua/article/cold-2", "TRIAL-RESULT: lua/article/cold-2 pass"])
        self.assertTrue(rows["complete"])

    def test_book_requires_book_evidence(self):
        book = ["START: lua/book/cold-1", "COLD-PROCESS: lua/book/cold-1", "TRIAL-RESULT: lua/book/cold-1 pass"]
        self.assertTrue(self.summarize(book, repetitions=1, fixture="book")["complete"])
        self.assertFalse(self.summarize(book, repetitions=1)["complete"])
        article = [line.replace("/book/", "/article/") for line in book]
        self.assertFalse(self.summarize(article, repetitions=1, fixture="book")["complete"])
        self.assertFalse(self.summarize(book + article, repetitions=1, fixture="book")["complete"])

    def test_longbook_requires_distinct_evidence(self):
        rows = ["START: lua/longbook/cold-1", "COLD-PROCESS: lua/longbook/cold-1", "TRIAL-RESULT: lua/longbook/cold-1 pass"]
        self.assertTrue(self.summarize(rows, repetitions=1, fixture="longbook")["complete"])
        self.assertFalse(self.summarize(rows, repetitions=1, fixture="book")["complete"])

    def test_capacity_failure_distinguished(self):
        rows = self.summarize(["START: lua/article/cold-1", "COLD-PROCESS: lua/article/cold-1", "TRIAL-RESULT: lua/article/cold-1 fail",
                               'CAPACITY: lua/article/cold-1 {"requestedBytes":604975104,"limitBytes":603979776}',
                               "START: lua/article/cold-2", "COLD-PROCESS: lua/article/cold-2", "TRIAL-RESULT: lua/article/cold-2 pass"], 1)
        self.assertTrue(rows["complete"])
        self.assertEqual(rows["trials"]["lua/article/cold-1"]["capacity"]["limitBytes"], 603979776)
        self.assertNotIn("capacity", rows["trials"]["lua/article/cold-2"])

    def test_partial_log_and_duplicate_cannot_pass(self):
        start = "START: lua/article/cold-1"
        end = "TRIAL-RESULT: lua/article/cold-1 pass"
        cold = "COLD-PROCESS: lua/article/cold-1"
        self.assertTrue(self.summarize([start, cold, end], repetitions=1)["complete"])
        self.assertFalse(self.summarize([start, end], repetitions=1)["complete"])
        self.assertFalse(self.summarize([start, cold, cold, end], repetitions=1)["complete"])
        self.assertFalse(self.summarize([start, cold, end])["complete"])
        self.assertFalse(self.summarize([start, end, end], repetitions=1)["complete"])
        self.assertFalse(self.summarize([end, start], repetitions=1)["complete"])
        self.assertFalse(self.summarize([start, end], code=1, repetitions=1)["complete"])

    def test_capacity_limit_must_match_runtime_pair(self):
        rows = ["START: lua/article/cold-1", "COLD-PROCESS: lua/article/cold-1", "TRIAL-RESULT: lua/article/cold-1 fail",
                'CAPACITY: lua/article/cold-1 {"requestedBytes":603992064,"limitBytes":603979776}']
        self.assertTrue(self.summarize(rows, code=1, repetitions=1, expected_limit=603979776)["complete"])
        self.assertFalse(self.summarize(rows, code=1, repetitions=1, expected_limit=1073741824)["complete"])
        expanded = rows[:-1]+['CAPACITY: lua/article/cold-1 {"requestedBytes":1073750016,"limitBytes":1073741824}']
        self.assertTrue(self.summarize(expanded, code=1, repetitions=1, expected_limit=1073741824)["complete"])
        self.assertFalse(self.summarize(expanded, code=1, repetitions=1, expected_limit=603979776)["complete"])

    def test_failure_without_fresh_browser_is_not_complete_comparison(self):
        rows = ["START: lua/article/cold-1", "TRIAL-RESULT: lua/article/cold-1 fail"]
        self.assertFalse(self.summarize(rows, code=1, repetitions=1)["complete"])

    def test_unexpected_engine_or_malformed_terminal_is_not_ignored(self):
        rows = ["START: lua/article/cold-1", "COLD-PROCESS: lua/article/cold-1", "TRIAL-RESULT: lua/article/cold-1 pass"]
        for extra in ("START: xe/article/cold-1", "TRIAL-RESULT: lua/article/cold-1 unknown", "CAPACITY: invalid"):
            self.assertFalse(self.summarize(rows+[extra], repetitions=1)["complete"])

    def test_invalid_capacity_evidence_cannot_pass(self):
        start = "START: lua/article/cold-1"
        end = "TRIAL-RESULT: lua/article/cold-1 fail"
        for raw in ('[]', '{"requestedBytes":1,"limitBytes":2}',
                    '{"requestedBytes":true,"limitBytes":1}'):
            self.assertFalse(self.summarize([start, end, "CAPACITY: lua/article/cold-1 "+raw],
                                            code=1, repetitions=1)["complete"])


if __name__ == "__main__":
    unittest.main()
