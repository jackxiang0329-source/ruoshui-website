"""Policy tests for the administrator updater; no Docker or network."""
import json
import subprocess
import unittest
from unittest.mock import patch

from native_update import build_candidate, update_command, REPOSITORY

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


if __name__ == "__main__":
    unittest.main()
