"""Repeated warm/cold benchmark policy; actual compilers are exercised in CI."""
import copy
import unittest
from pathlib import Path
from unittest.mock import patch

from native_incremental import benchmark_summary, compare_incremental


def trial(order, warm_ms, cold_ms, warm_passes=2, cold_passes=2):
    def result(ms, passes):
        return {"projectSha256": "a" * 64, "pdfTextSha256": "b" * 64,
                "seedSha256": "c" * 64, "timing": {"elapsedMs": ms},
                "texPasses": passes}
    return {"order": order, "warm": result(warm_ms, warm_passes),
            "clean": result(cold_ms, cold_passes),
            "visual": {kind: {"pages": 19, "sha256": "d" * 64} for kind in ("warm", "clean")},
            "checks": {"sameEditedInput": True, "sameExtractedText": True,
                       "sameSelectedAux": True, "sameRaster": True,
                       "observedTeXPasses": True}}


class IncrementalBenchmarkTests(unittest.TestCase):
    def test_paired_medians_and_negative_savings(self):
        pairs = [trial(["warm", "clean"], 100, 300, 1, 3),
                 trial(["clean", "warm"], 400, 200),
                 trial(["warm", "clean"], 500, 500, 3, 2)]
        checks, report = benchmark_summary(pairs)
        self.assertTrue(all(checks.values()))
        self.assertEqual(report["trials"], 3)
        self.assertEqual(report["medianWarmMs"], 400)
        self.assertEqual(report["medianColdMs"], 300)
        self.assertEqual(report["medianPairedMsSaved"], 0)
        self.assertEqual(report["medianTeXPassesSaved"], 0)
        self.assertEqual(report["fasterTrials"], 1)
        self.assertEqual(report["fewerPassTrials"], 1)
        self.assertEqual([s["elapsedMsSaved"] for s in report["samples"]], [200, -200, 0])
        self.assertEqual(report["samples"][1]["order"], ["clean", "warm"])
        self.assertEqual(report["samples"][0]["evidence"]["warm"], report["samples"][0]["evidence"]["clean"])
        self.assertEqual(report["samples"][0]["evidence"]["clean"]["raster"]["pages"], 19)

    def test_single_pair_and_failed_pair(self):
        pair = trial(["warm", "clean"], 800, 700)
        checks, report = benchmark_summary([pair])
        self.assertTrue(report["allComparisonsPassed"])
        self.assertEqual(report["medianPairedMsSaved"], -100)
        bad = copy.deepcopy(pair)
        bad["checks"]["sameRaster"] = False
        checks, report = benchmark_summary([pair, bad])
        self.assertFalse(checks["sameRaster"])
        self.assertFalse(report["allComparisonsPassed"])
        self.assertEqual(report["samples"][1]["blockers"], ["sameRaster"])

    def test_across_trial_evidence_drift(self):
        pair = trial(["warm", "clean"], 800, 700)
        for field in ("projectSha256", "pdfTextSha256", "seedSha256"):
            changed = copy.deepcopy(pair)
            changed["clean"][field] = changed["warm"][field] = "f" * 64
            with self.subTest(field=field):
                checks, report = benchmark_summary([pair, changed])
                self.assertFalse(checks["repeatableColdEvidence"])
                self.assertFalse(report["allComparisonsPassed"])
                self.assertTrue(all(s["comparisonPassed"] for s in report["samples"]))
        for field, value in (("pages", 20), ("sha256", "f" * 64)):
            changed = copy.deepcopy(pair)
            changed["visual"]["clean"][field] = value
            self.assertFalse(benchmark_summary([pair, changed])[0]["repeatableColdEvidence"])

    def test_invalid_counts_rejected_before_unpack(self):
        for count in (0, 4, True, 1.5, None):
            with self.subTest(count=count), patch("native_incremental.read_pair") as read:
                with self.assertRaises(ValueError):
                    compare_incremental(b"", "main.tex", "xelatex", 180, {}, Path("."), Path("."),
                                        repeats=count)
                read.assert_not_called()
        for pairs in ([], [trial(["warm", "clean"], 1, 1)] * 4):
            with self.assertRaises(ValueError):
                benchmark_summary(pairs)


if __name__ == "__main__":
    unittest.main()
