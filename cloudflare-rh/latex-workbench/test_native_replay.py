"""Original project replay policy, using real ZIPs and mocked native containers."""
import io
import json
import unittest
import zipfile
from unittest.mock import patch
from native_replay import project_identity, replay_project, summarize_result

OLD = "sha256:" + "a" * 64
NEW = "sha256:" + "b" * 64
MAIN = "book/main.tex"
ENGINE = "xelatex"
PDF = b"%PDF-1.7\n" + b" " * 100 + b"\n%%EOF\n"


def archive(entries):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in entries.items():
            z.writestr(name, data)
    return out.getvalue()


def lock(image):
    return {"imageId": image, "tlpdbSha256": image[7:],
            "versions": {"xelatex": "TeX Live 2026"}}


def project(**manifest):
    return archive({MAIN: r"\documentclass{article}\begin{document}Replay\end{document}",
                    "rhmath-native-build.json": json.dumps({"schema": 1, **manifest})})


def result(image, digest, status="compiled", missing=(), **changes):
    pdf = PDF if status in ("compiled", "review") else None
    meta = {"schema": 2, "projectSha256": digest, "main": MAIN, "engine": ENGINE,
            "versions": lock(image)["versions"], "status": status,
            "exitCode": 0 if pdf else -1 if status == "timeout" else 2,
            "pdfBytes": len(pdf) if pdf else 0, "indexMode": "makeindex",
            "mintedEnabled": False, "glossariesEnabled": False,
            "graphicsPrebuild": [], "dependencyRecord": {"tlpdbSha256": image[7:]},
            **changes}
    deps = {"missing": list(missing), "packageInventory": {
        "status": "available", "tlpdbSha256": image[7:]}}
    entries = {"result.json": json.dumps(meta), "dependencies.json": json.dumps(deps)}
    if pdf:
        entries["main.pdf"] = pdf
    return archive(entries)


class ReplayTests(unittest.TestCase):
    def test_original_bytes_and_missing_failure(self):
        data = project()
        digest, _ = project_identity(data, MAIN)
        with patch("native_replay.native_environment_lock", side_effect=lock), \
             patch("native_replay.run_job", side_effect=[
                 result(OLD, digest, "failed", ["probe.sty"]),
                 result(NEW, digest)]) as run:
            report = replay_project(OLD, NEW, data, MAIN, ENGINE)
        self.assertTrue(report["candidateProjectPassed"])
        self.assertTrue(report["reproducedFailureResolved"])
        self.assertFalse(report["activated"])
        self.assertEqual(report["before"]["missingCount"], 1)
        self.assertEqual(report["after"]["missingCount"], 0)
        self.assertEqual([c.args[0] for c in run.call_args_list], [OLD, NEW])
        self.assertTrue(all(c.args[1:4] == (ENGINE, MAIN, data) for c in run.call_args_list))
        self.assertNotIn("probe.sty", json.dumps(report))

    def test_candidate_review_or_timeout_not_passed(self):
        data = project()
        digest, _ = project_identity(data, MAIN)
        for status, missing in (("review", []), ("timeout", []), ("compiled", ["probe.sty"])):
            with self.subTest(status=status, missing=missing), \
                 patch("native_replay.native_environment_lock", side_effect=lock), \
                 patch("native_replay.run_job", side_effect=[
                     result(OLD, digest, "failed", ["probe.sty"]),
                     result(NEW, digest, status, missing)]):
                report = replay_project(OLD, NEW, data, MAIN, ENGINE)
                self.assertFalse(report["candidateProjectPassed"])
                self.assertFalse(report["reproducedFailureResolved"])

    def test_pinned_project_is_not_rewritten(self):
        data = project(tlpdbSha256=OLD[7:])
        with patch("native_replay.native_environment_lock", side_effect=lock), \
             patch("native_replay.run_job") as run:
            with self.assertRaisesRegex(ValueError, "environment lock"):
                replay_project(OLD, NEW, data, MAIN, ENGINE)
            run.assert_not_called()

    def test_reject_wrong_result_identity(self):
        data = project()
        digest, spec = project_identity(data, MAIN)
        for changes in ({"projectSha256": "0" * 64}, {"main": "main.tex"},
                        {"engine": "pdflatex"}, {"versions": {}},
                        {"dependencyRecord": {"tlpdbSha256": OLD[7:]}},
                        {"indexMode": "xindy-english"}, {"pdfBytes": 1},
                        {"graphicsPrebuild": [{"tool": "svg-pdf", "output": "book/x.pdf"}]}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                summarize_result(result(NEW, digest, **changes),
                                 digest, MAIN, ENGINE, lock(NEW), spec)

    def test_missing_auxiliary_evidence_rejected(self):
        digest, spec = project_identity(project(minted=True), MAIN)
        raw = result(NEW, digest, mintedEnabled=True)
        with self.assertRaisesRegex(ValueError, "auxiliary build evidence"):
            summarize_result(raw, digest, MAIN, ENGINE, lock(NEW), spec)

    def test_same_image_and_bad_archive_rejected(self):
        with self.assertRaises(ValueError):
            replay_project(OLD, OLD, project(), MAIN, ENGINE)
        with self.assertRaises(ValueError):
            project_identity(archive({"../main.tex": b"bad"}), MAIN)


if __name__ == "__main__":
    unittest.main()
