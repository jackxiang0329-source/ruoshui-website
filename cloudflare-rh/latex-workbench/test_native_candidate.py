"""Candidate review policy; Docker and compatibility runner mocked here."""
import unittest
from unittest.mock import patch
from native_candidate import REQUIRED, package_map, compare_packages, review_candidate

OLD = "sha256:" + "a" * 64
NEW = "sha256:" + "b" * 64


def lock(image):
    return {"schema": 1, "release": "2026", "scheme": "scheme-full",
            "imageId": image, "tlpdbSha256": image[7:], "versions": {}}


def catalog(image, changes=None):
    rows = {name: (1, "Scheme" if name == "scheme-full" else "Package") for name in REQUIRED}
    rows["extra-package"] = (10, "Package")
    for name, value in (changes or {}).items():
        if value is None:
            del rows[name]
        else:
            rows[name] = value
    return {**lock(image), "packages": [{"name": n, "revision": r, "category": c}
                                         for n, (r, c) in rows.items()]}


class CandidateTests(unittest.TestCase):
    def test_catalog_validation(self):
        result = catalog(OLD)
        self.assertIn("amsmath", package_map(result, lock(OLD)))
        for invalid in ({**result, "imageId": NEW}, {**result, "tlpdbSha256": "0" * 64},
                        {**result, "packages": result["packages"] + [result["packages"][0]]},
                        catalog(OLD, {"amsmath": None}),
                        catalog(OLD, {"scheme-full": (1, "Package")}),
                        catalog(OLD, {"extra-package": (True, "Package")})):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                package_map(invalid, lock(OLD))

    def test_changes(self):
        changes = compare_packages({"a": (2, "Package"), "b": (1, "Package"), "c": (1, "Package")},
                                   {"a": (1, "Collection"), "b": (2, "Package"), "d": (1, "Package")})
        self.assertEqual(changes, {"added": ["d"], "removed": ["c"], "updated": ["b"],
                                   "downgraded": ["a"], "categoryChanged": ["a"]})

    def test_candidate_gate(self):
        with patch("native_candidate.native_environment_lock", side_effect=lock), \
             patch("native_candidate.native_package_catalog", side_effect=lambda image:
                   catalog(image, {"extra-package": (11, "Package")} if image == NEW else {})), \
             patch("native_candidate.subprocess.run") as run:
            draft = review_candidate(OLD, NEW, False)
            self.assertFalse(draft["eligibleForManualReview"])
            run.assert_not_called()
            result = review_candidate(OLD, NEW, True)
            self.assertTrue(result["eligibleForManualReview"])
            self.assertFalse(result["activated"])
            self.assertEqual(result["compatibilityMatrix"], "passed")
            self.assertEqual(result["changes"]["updated"]["names"], ["extra-package"])
            self.assertEqual(run.call_args.args[0][-2:], ["--image", NEW])
            self.assertEqual(result["previous"]["imageId"], OLD)

    def test_blockers_skip_matrix(self):
        for change in (None, (9, "Package"), (10, "Collection")):
            with patch("native_candidate.native_environment_lock", side_effect=lock), \
                 patch("native_candidate.native_package_catalog", side_effect=lambda image:
                       catalog(image, {"extra-package": change} if image == NEW else {})), \
                 patch("native_candidate.subprocess.run") as run:
                report = review_candidate(OLD, NEW, True)
                self.assertTrue(report["blockers"])
                self.assertFalse(report["eligibleForManualReview"])
                run.assert_not_called()

    def test_failed_matrix_is_not_approval(self):
        import subprocess
        with patch("native_candidate.native_environment_lock", side_effect=lock), \
             patch("native_candidate.native_package_catalog", side_effect=catalog), \
             patch("native_candidate.subprocess.run", side_effect=subprocess.CalledProcessError(1, ["matrix"])):
            with self.assertRaises(subprocess.CalledProcessError):
                review_candidate(OLD, NEW, True)

    def test_changed_environment_rejected(self):
        with patch("native_candidate.native_environment_lock",
                   side_effect=[lock(OLD), lock(NEW), {**lock(NEW), "tlpdbSha256": "0" * 64}]), \
             patch("native_candidate.native_package_catalog", side_effect=catalog), \
             patch("native_candidate.subprocess.run"):
            with self.assertRaisesRegex(ValueError, "changed"):
                review_candidate(OLD, NEW, True)


    def test_original_project_gate(self):
        for passed in (True, False):
            replay = {"previous": lock(OLD), "candidate": lock(NEW),
                      "candidateProjectPassed": passed}
            with self.subTest(passed=passed), \
                 patch("native_candidate.native_environment_lock", side_effect=lock), \
                 patch("native_candidate.native_package_catalog", side_effect=catalog), \
                 patch("native_candidate.replay_project", return_value=replay) as check, \
                 patch("native_candidate.subprocess.run") as run:
                report = review_candidate(OLD, NEW, True, project_data=b"original",
                                          main="book/main.tex", engine="xelatex")
                check.assert_called_once_with(OLD, NEW, b"original", "book/main.tex", "xelatex")
                self.assertEqual(report["eligibleForManualReview"], passed)
                self.assertEqual("original-project-replay" in report["blockers"], not passed)
                self.assertEqual(run.called, passed)
                self.assertFalse(report["activated"])

    def test_selected_file_audit_blocks_replay_and_matrix(self):
        for status, other in (("issues", 0), ("not-covered", 0), ("present", 1)):
            audit = {"packages": [{"name": "amsmath", "revision": 1,
                                   "status": status, "otherRunfiles": other}]}
            with self.subTest(status=status, other=other), \
                 patch("native_candidate.native_environment_lock", side_effect=lock), \
                 patch("native_candidate.native_package_catalog", side_effect=catalog), \
                 patch("native_candidate.native_package_file_audit", return_value=audit), \
                 patch("native_candidate.replay_project") as replay, \
                 patch("native_candidate.subprocess.run") as run:
                report = review_candidate(OLD, NEW, True, project_data=b"original",
                                          audit_packages=["amsmath"])
                self.assertIn("selected-runfile-audit", report["blockers"])
                self.assertFalse(report["eligibleForManualReview"])
                replay.assert_not_called()
                run.assert_not_called()

if __name__ == "__main__":
    unittest.main()
