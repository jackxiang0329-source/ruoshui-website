import copy
import unittest
from rhmath_siglum_icu_probe_policy import FIXTURES, REBUILT_FIXTURES, LOCAL_FONTS, POSITIVE_CONTROLS, validate_probe_report


def fixture_report(negative=False, rebuilt=None):
    rows = []
    if rebuilt is None:
        rebuilt = not negative
    for key in (REBUILT_FIXTURES if rebuilt else FIXTURES):
        row = {"id": key, "phase": "compile", "success": True, "textVerified": True,
               "pdfBytes": 1000, "error": "", "finalState": {"phase": "done", "id": key}}
        if key == "xe-ctexbook":
            row["chineseTextVerified"] = True
        if key.startswith("xe-primitive-"):
            row["primitiveMilestones"] = ["before-font", "after-font", "after-shipout"]
        if key in LOCAL_FONTS:
            row["nativeControl"] = {"textVerified": True, "fontSha256": "a" * 64}
            row["finalState"]["fontSha256"] = "a" * 64
        if negative and key not in POSITIVE_CONTROLS:
            row.update(success=False, textVerified=False, error="TeX compilation failed (exit code 3)",
                       errors=["[TeX ERR] internal error; cannot read font names"])
        row["finalState"]["outcome"] = {"success": row["success"], "error": row["error"]}
        rows.append(row)
    runtime = {"remoteReadback": {"status": "verified"}}
    if rebuilt:
        fonts = {name: {"bytes": 1000, "sha256": "a"*64} for name in
                 ("FandolSong-Regular.otf", "FandolSong-Bold.otf", "FandolHei-Regular.otf",
                  "FandolHei-Bold.otf", "FandolKai-Regular.otf", "FandolFang-Regular.otf")}
        runtime["fandolFixture"] = {"source": "native-texlive-fandol", "texLiveVersion": "XeTeX fixture", "assets": fonts}
        rows[-1]["finalState"]["fandolAssets"] = copy.deepcopy(fonts)
        rows[-1]["nativeChineseControl"] = {"pdfBytes": 1000, "textVerified": True, "chineseTextVerified": True, "assets": copy.deepcopy(fonts)}
    return {"schema": "rhmath-sdk-differential-v1", "runtimeIdentity": runtime,
            "fixtures": rows}


class PolicyTest(unittest.TestCase):
    def test_fixed_source_all_pass(self):
        self.assertEqual(validate_probe_report(fixture_report(), "rebuilt")["passed"], 8)

    def test_negative_controls_are_evidence_only(self):
        for mode in ("control", "candidate"):
            result = validate_probe_report(fixture_report(True), mode)
            self.assertEqual(result["passed"], 2)
            self.assertEqual(len(result["observedPinnedFontFailures"]), 5)
            self.assertFalse(result["releaseReady"])

    def test_rebuilt_must_pass_every_fixture(self):
        with self.assertRaises(ValueError):
            validate_probe_report(fixture_report(True, rebuilt=True), "rebuilt")

    def test_unrelated_failure_cannot_pass_as_negative_control(self):
        for mode in ("control", "candidate"):
            for change in ({"error": "timeout"}, {"errors": []}, {"probeError": "browser crash"},
                           {"finalState": {"phase": "cleanup-failed"}}):
                report = fixture_report(True)
                report["fixtures"][1].update(change)
                with self.assertRaises(ValueError):
                    validate_probe_report(report, mode)

    def test_missing_duplicate_unverified_identity(self):
        for change in ("missing", "duplicate", "identity"):
            report = fixture_report()
            if change == "missing": report["fixtures"].pop()
            elif change == "duplicate": report["fixtures"][-1] = copy.deepcopy(report["fixtures"][0])
            else: report["runtimeIdentity"]["remoteReadback"]["status"] = "failed"
            with self.assertRaises(ValueError):
                validate_probe_report(report, "rebuilt")

    def test_positive_controls_must_pass(self):
        report = fixture_report(True)
        report["fixtures"][0].update(success=False, error="exit code 3", errors=["internal error; cannot read font names"])
        with self.assertRaises(ValueError):
            validate_probe_report(report, "control")

    def test_native_control_required_even_on_baseline_failure(self):
        report = fixture_report(True)
        report["fixtures"][-1]["nativeControl"]["fontSha256"] = "b" * 64
        with self.assertRaises(ValueError):
            validate_probe_report(report, "candidate")

    def test_success_rejects_boolean_size_and_conflicting_status(self):
        for change in ({"pdfBytes": True}, {"phase": "init"}, {"error": "compile failed"}):
            with self.subTest(change=change):
                report = fixture_report()
                report["fixtures"][1].update(change)
                with self.assertRaises(ValueError):
                    validate_probe_report(report, "rebuilt")

    def test_negative_control_rejects_other_exit_codes(self):
        for code in (30, 31, 300):
            with self.subTest(code=code):
                report = fixture_report(True)
                report["fixtures"][1]["error"] = f"TeX compilation failed (exit code {code})"
                report["fixtures"][1]["finalState"]["outcome"]["error"] = report["fixtures"][1]["error"]
                with self.assertRaises(ValueError):
                    validate_probe_report(report, "control")

    def test_success_requires_pdf_text(self):
        report = fixture_report()
        report["fixtures"][1]["textVerified"] = False
        with self.assertRaises(ValueError):
            validate_probe_report(report, "rebuilt")

    def test_reject_mismatched_compiler_outcome(self):
        for change in ({"id": "other"}, {"outcome": None},
                       {"outcome": {"success": 1, "error": ""}},
                       {"outcome": {"success": False, "error": ""}},
                       {"outcome": {"success": True, "error": "unexpected"}}):
            with self.subTest(change=change):
                report = fixture_report()
                report["fixtures"][1]["finalState"].update(change)
                with self.assertRaises(ValueError):
                    validate_probe_report(report, "rebuilt")

    def test_negative_control_must_match_final_error(self):
        report = fixture_report(True)
        report["fixtures"][1]["finalState"]["outcome"]["error"] = "unrelated error"
        with self.assertRaises(ValueError):
            validate_probe_report(report, "control")

    def test_successful_primitive_requires_all_milestones(self):
        for stages in (None, ["before-font"], ["before-font", "after-font"],
                       ["after-shipout", "before-font", "after-font"]):
            with self.subTest(stages=stages):
                report = fixture_report()
                next(row for row in report["fixtures"] if row["id"] == "xe-primitive-ttf-local")["primitiveMilestones"] = stages
                with self.assertRaises(ValueError):
                    validate_probe_report(report, "rebuilt")


    def test_rebuilt_requires_fandol_identity(self):
        for change in ("missing", "digest", "size", "browser"):
            with self.subTest(change=change):
                report = fixture_report()
                assets = report["runtimeIdentity"]["fandolFixture"]["assets"]
                name = "FandolSong-Regular.otf"
                if change == "missing":
                    assets.pop(name)
                elif change == "digest":
                    assets[name]["sha256"] = "invalid"
                elif change == "size":
                    assets[name]["bytes"] = True
                else:
                    report["fixtures"][-1]["finalState"]["fandolAssets"].pop(name)
                with self.assertRaises(ValueError):
                    validate_probe_report(report, "rebuilt")

    def test_rebuilt_requires_native_chinese_control(self):
        for change in ("source", "version", "missing", "digest", "text", "size"):
            with self.subTest(change=change):
                report = fixture_report()
                fixture = report["runtimeIdentity"]["fandolFixture"]
                native = report["fixtures"][-1]["nativeChineseControl"]
                if change == "source":
                    fixture["source"] = "remote-unverified"
                elif change == "version":
                    fixture["texLiveVersion"] = ""
                elif change == "missing":
                    report["fixtures"][-1].pop("nativeChineseControl")
                elif change == "digest":
                    native["assets"]["FandolSong-Regular.otf"]["sha256"] = "b"*64
                elif change == "text":
                    native["chineseTextVerified"] = False
                else:
                    native["pdfBytes"] = True
                with self.assertRaises(ValueError):
                    validate_probe_report(report, "rebuilt")

    def test_rebuilt_requires_chinese_book_pdf(self):
        for field, value in (("chineseTextVerified", False), ("textVerified", False), ("pdfBytes", 0)):
            with self.subTest(field=field):
                report = fixture_report()
                report["fixtures"][-1][field] = value
                with self.assertRaises(ValueError):
                    validate_probe_report(report, "rebuilt")
        report = fixture_report()
        report["fixtures"].pop()
        with self.assertRaises(ValueError):
            validate_probe_report(report, "rebuilt")


if __name__ == "__main__":
    unittest.main(verbosity=2)
