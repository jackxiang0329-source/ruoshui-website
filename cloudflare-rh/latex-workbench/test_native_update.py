"""Policy tests for the administrator updater; no Docker or network."""
import json
import subprocess
import unittest
from unittest.mock import patch

from native_update import build_candidate, update_command, REPOSITORY, operation_command, package_selection

OLD = "sha256:" + "a" * 64
NEW = "sha256:" + "b" * 64
GOOD_STATE = json.dumps({"Status": "exited", "ExitCode": 0, "OOMKilled": False})
GOOD_CONFIG = json.dumps({"User": "65534:65534", "Entrypoint":
                          ["python3", "-B", "/opt/rhmath/native_job.py"],
                          "Cmd": [], "Volumes": None})


class UpdateTests(unittest.TestCase):
    def test_command(self):
        args = update_command(OLD, "rhmath-update-test")
        self.assertIn("--pull=never", args)
        self.assertEqual(args[-7:], [OLD, "--repository", REPOSITORY,
                                    "--verify-repo=all", "update", "--self", "--all"])
        self.assertNotIn("--privileged", args)
        self.assertNotIn("--volume", args)
        with self.assertRaises(ValueError):
            update_command("latest", "rhmath-update-test")

    def test_success_never_activates(self):
        with patch("native_update.native_environment_lock", return_value={"imageId": OLD}), \
             patch("native_update.subprocess.check_output",
                   side_effect=["null", GOOD_STATE, NEW, GOOD_CONFIG]) as output, \
             patch("native_update.subprocess.run") as run, \
             patch("native_update.review_candidate", return_value={"blockers": []}) as review:
            report = build_candidate(OLD)
            self.assertEqual(report["candidateImageId"], NEW)
            self.assertFalse(report["activated"])
            review.assert_called_once_with(OLD, NEW, False)
            self.assertEqual(run.call_args_list[-1].args[0][:3], ["docker", "rm", "-f"])
            self.assertIn("USER 65534:65534", output.call_args_list[2].args[0])
            self.assertNotIn("tag", [call.args[0][1] for call in run.call_args_list])

    def test_declared_volumes_rejected_before_create(self):
        with patch("native_update.native_environment_lock"), \
             patch("native_update.subprocess.check_output", return_value='{"/work":{}}'), \
             patch("native_update.subprocess.run") as run:
            with self.assertRaisesRegex(ValueError, "volumes"):
                build_candidate(OLD)
            run.assert_not_called()

    def test_failed_update_never_committed(self):
        with patch("native_update.native_environment_lock"), \
             patch("native_update.subprocess.check_output", return_value="null") as output, \
             patch("native_update.subprocess.run",
                   side_effect=[None, subprocess.CalledProcessError(1, "start"), None]) as run, \
             patch("native_update.review_candidate") as review:
            with self.assertRaises(subprocess.CalledProcessError):
                build_candidate(OLD)
            self.assertEqual(output.call_count, 1)
            self.assertEqual(run.call_args_list[-1].args[0][:3], ["docker", "rm", "-f"])
            review.assert_not_called()

    def test_failed_state_not_committed(self):
        with patch("native_update.native_environment_lock"), \
             patch("native_update.subprocess.check_output",
                   side_effect=["null", '{"Status":"exited","ExitCode":2}']) as output, \
             patch("native_update.subprocess.run") as run:
            with self.assertRaises(RuntimeError):
                build_candidate(OLD)
            self.assertEqual(output.call_count, 2)
            self.assertEqual(run.call_args_list[-1].args[0][:3], ["docker", "rm", "-f"])

    def test_bad_runtime_rejected(self):
        with patch("native_update.native_environment_lock"), \
             patch("native_update.subprocess.check_output",
                   side_effect=["null", GOOD_STATE, NEW, '{"User":"0:0"}']), \
             patch("native_update.subprocess.run"), \
             patch("native_update.review_candidate") as review:
            with self.assertRaisesRegex(ValueError, "configuration"):
                build_candidate(OLD)
            review.assert_not_called()


    def test_selected_install_command_and_validation(self):
        args = update_command(OLD, "rhmath-update-test", ["zeta", "alpha"])
        self.assertEqual(args[-7:], [OLD, "--repository", REPOSITORY,
                                     "--verify-repo=all", "install", "alpha", "zeta"])
        self.assertEqual(operation_command(), ["tlmgr", "--repository", REPOSITORY,
                         "--verify-repo=all", "update", "--self", "--all"])
        for invalid in (["--reinstall"], ["a/b"], ["x;id"], ["a b"], ["x", "x"],
                        ["scheme-full"], ["collection-basic"], ["00texlive.installation"],
                        ["x"*129], list(map(str, range(33))), [None], "alpha"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                package_selection(invalid)

    def test_selected_install_already_present_rejected(self):
        with patch("native_update.native_environment_lock", return_value={"imageId": OLD}), \
             patch("native_update.native_package_catalog"), \
             patch("native_update.package_map", return_value={"alpha": (1, "Package")}), \
             patch("native_update.subprocess.run") as run:
            with self.assertRaisesRegex(ValueError, "already installed"):
                build_candidate(OLD, ["alpha"])
            run.assert_not_called()

    def test_selected_install_candidate_verified(self):
        lock = {"imageId": OLD}
        new_lock = {"imageId": NEW}
        for installed in (True, False):
            with self.subTest(installed=installed), \
                 patch("native_update.native_environment_lock", return_value=lock), \
                 patch("native_update.native_package_catalog"), \
                 patch("native_update.package_map", side_effect=[{}, {"alpha": (1, "Package")} if installed else {}]), \
                 patch("native_update.subprocess.check_output", side_effect=["null", GOOD_STATE, NEW, GOOD_CONFIG]), \
                 patch("native_update.subprocess.run") as run, \
                 patch("native_update.native_package_file_audit", return_value={"packages": [{"name": "alpha", "revision": 1, "status": "present", "otherRunfiles": 0}]}) as audit, \
                 patch("native_update.review_candidate", return_value={"blockers": [], "candidate": new_lock}):
                if installed:
                    result = build_candidate(OLD, ["alpha"])
                    self.assertEqual(result["requestedPackages"], ["alpha"])
                    self.assertEqual(result["operation"], "install")
                    self.assertFalse(result["activated"])
                else:
                    with self.assertRaisesRegex(ValueError, "missing from candidate"):
                        build_candidate(OLD, ["alpha"])
                self.assertEqual(run.call_args_list[0].args[0][-2:], ["install", "alpha"])
                self.assertEqual(run.call_args_list[-1].args[0][:3], ["docker", "rm", "-f"])


    def test_reinstall_command(self):
        args = update_command(OLD, "rhmath-update-test", ["zeta", "alpha"], reinstall=True)
        self.assertEqual(args[-8:], [OLD, "--repository", REPOSITORY,
                                    "--verify-repo=all", "install", "--reinstall", "alpha", "zeta"])
        for names, flag in (([], True), (["alpha"], 1), (["--reinstall"], True)):
            with self.subTest(names=names, flag=flag), self.assertRaises(ValueError):
                operation_command(names, reinstall=flag)

    def test_reinstall_requires_registered_individual_package(self):
        for old in ({}, {"alpha": (1, "Collection")}, {"alpha": (1, "Scheme")}):
            with self.subTest(old=old), \
                 patch("native_update.native_environment_lock", return_value={"imageId": OLD}), \
                 patch("native_update.native_package_catalog"), \
                 patch("native_update.package_map", return_value=old), \
                 patch("native_update.subprocess.run") as run:
                with self.assertRaisesRegex(ValueError, "installed individual"):
                    build_candidate(OLD, ["alpha"], reinstall=True)
                run.assert_not_called()

    def test_reinstall_candidate_verifies_catalog_and_never_activates(self):
        old = {"alpha": (1, "Package")}
        for new in ({"alpha": (2, "Package")}, {}):
            with self.subTest(new=new), \
                 patch("native_update.native_environment_lock", return_value={"imageId": OLD}), \
                 patch("native_update.native_package_catalog"), \
                 patch("native_update.package_map", side_effect=[old, new]), \
                 patch("native_update.subprocess.check_output", side_effect=["null", GOOD_STATE, NEW, GOOD_CONFIG]), \
                 patch("native_update.subprocess.run") as run, \
                 patch("native_update.native_package_file_audit", return_value={"packages": [{"name": "alpha", "revision": 2, "status": "present", "otherRunfiles": 0}]}) as audit, \
                 patch("native_update.review_candidate", return_value={"blockers": [], "candidate": {"imageId": NEW}}):
                if new:
                    result = build_candidate(OLD, ["alpha"], reinstall=True)
                    self.assertEqual(result["operation"], "reinstall")
                    self.assertEqual(result["requestedPackages"], ["alpha"])
                    self.assertFalse(result["activated"])
                else:
                    with self.assertRaisesRegex(ValueError, "missing from candidate"):
                        build_candidate(OLD, ["alpha"], reinstall=True)
                self.assertEqual(run.call_args_list[0].args[0][-3:], ["install", "--reinstall", "alpha"])
                self.assertEqual(run.call_args_list[-1].args[0][:3], ["docker", "rm", "-f"])


    def test_runfile_audit_blocks_incomplete_candidate(self):
        old = {"alpha": (1, "Package")}
        new = {"alpha": (2, "Package")}
        for status, other, blocked in (("present", 0, False), ("issues", 0, True),
                                       ("not-covered", 0, True), ("present", 1, True)):
            with self.subTest(status=status, other=other), \
                 patch("native_update.native_environment_lock", return_value={"imageId": OLD}), \
                 patch("native_update.native_package_catalog"), \
                 patch("native_update.package_map", side_effect=[old, new]), \
                 patch("native_update.subprocess.check_output", side_effect=["null", GOOD_STATE, NEW, GOOD_CONFIG]), \
                 patch("native_update.subprocess.run") as run, \
                 patch("native_update.native_package_file_audit", return_value={"packages": [
                     {"name": "alpha", "revision": 2, "status": status, "otherRunfiles": other}]}), \
                 patch("native_update.review_candidate", return_value={"blockers": [], "candidate": {"imageId": NEW}}):
                report = build_candidate(OLD, ["alpha"], reinstall=True)
                self.assertEqual("selected-runfile-audit" in report["review"]["blockers"], blocked)
                self.assertEqual(report["selectedRunfileAudit"]["packages"][0]["status"], status)
                self.assertFalse(report["activated"])
                self.assertEqual(run.call_args_list[-1].args[0][:3], ["docker", "rm", "-f"])


class PackageFileAuditReportTests(unittest.TestCase):
    def test_report_identity_and_inconsistent_counts(self):
        from native_environment import native_package_file_audit
        lock = {"imageId": NEW, "tlpdbSha256": "c" * 64}
        row = {"name": "alpha", "revision": 2, "distributionRunfiles": 1,
               "otherRunfiles": 0, "present": 0, "omitted": 0,
               "problems": {"missing": 1, "outside": 0, "nonregular": 0, "unreadable": 0},
               "examples": [{"path": "tex/latex/alpha/alpha.sty", "reason": "missing"}],
               "status": "issues"}
        report = {"schema": 1, "release": "2026", "scope": "distribution-runfile-presence",
                  "tlpdbSha256": lock["tlpdbSha256"], "packages": [row]}
        for payload, valid in (
            (report, True),
            ({**report, "tlpdbSha256": "d" * 64}, False),
            ({**report, "packages": [{**row, "name": "beta"}]}, False),
            ({**report, "packages": [{**row, "present": 1}]}, False),
            ({**report, "packages": [{**row, "status": "present"}]}, False),
            ({**report, "packages": [{**row, "examples": [{"path": "../secret", "reason": "missing"}]}]}, False),
        ):
            with self.subTest(valid=valid, payload=payload), \
                 patch("native_environment.subprocess.check_output",
                       return_value=json.dumps(payload).encode("utf-8")) as output, \
                 patch("native_environment.subprocess.run") as cleanup:
                if valid:
                    self.assertEqual(native_package_file_audit(NEW, ["alpha"], lock)["imageId"], NEW)
                else:
                    with self.assertRaises(ValueError):
                        native_package_file_audit(NEW, ["alpha"], lock)
                command = output.call_args.args[0]
                self.assertIn("--network", command)
                self.assertEqual(command[command.index("--network") + 1], "none")
                self.assertIn("--read-only", command)
                self.assertEqual(command[-1], "--audit-package=alpha")
                self.assertEqual(cleanup.call_args.args[0][:3], ["docker", "rm", "-f"])


if __name__ == "__main__":
    unittest.main()
