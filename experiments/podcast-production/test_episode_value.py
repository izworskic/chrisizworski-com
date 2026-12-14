import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from episode_value import VETOES, WEIGHTS, evaluate, review_value
from produce import sha
from verify_audio import REVISION, alignment


class EpisodeValueTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.text = "Ship traffic at the Soo Locks is a seasonal Great Lakes story."
        for name, data in {
            "episode.mp3": b"mock for unit tests",
            "script.txt": self.text.encode(),
            "asr-transcript.txt": self.text.encode(),
            "sources.txt": b"Dated, attributed primary source for the test claim.",
        }.items():
            (self.root / name).write_bytes(data)
        self.report = {
            **alignment(self.text, self.text), "revision": REVISION,
            "status": "MEASURED_NOT_EDITORIALLY_VERIFIED",
            "audioSha256": sha(self.root / "episode.mp3"),
            "scriptSha256": sha(self.root / "script.txt"),
        }
        self.save_report()
        self.binding = {
            "audioSha256": self.report["audioSha256"],
            "scriptSha256": self.report["scriptSha256"],
            "asrTranscriptSha256": sha(self.root / "asr-transcript.txt"),
            "sourceLedgerSha256": sha(self.root / "sources.txt"),
        }
        self.receipt = {
            "version": 1, "reviewer": "Synthetic reviewer fixture", "binding": self.binding,
            "checks": {k: {"pass": True, "evidence": "Explicit evidence for this fixture"} for k in VETOES},
            "dimensions": {k: {"score": 92, "evidence": "Specific listening evidence for fixture"} for k in WEIGHTS},
        }

    def save_report(self):
        (self.root / "asr-metrics.json").write_text(json.dumps(self.report))

    def run_value(self, review=None, duration=330):
        with patch("episode_value.inspect_audio", return_value={"durationSeconds": duration}):
            return evaluate(self.root, review)

    def test_review_candidate_is_not_a_publish_token(self):
        report = self.run_value(self.receipt)
        self.assertEqual(report["status"], "READY_FOR_PUBLISH_REVIEW")
        self.assertEqual(report["score"], 92)
        self.assertFalse(report["publishingAuthorized"])

    def test_good_audio_without_source_or_listener_stays_held(self):
        (self.root / "sources.txt").unlink()
        report = self.run_value(duration=83)
        self.assertEqual(report["status"], "HOLD")
        self.assertIsNone(report["score"])
        self.assertTrue(any("5–7" in reason for reason in report["blockers"]))
        self.assertTrue(any("sources.txt" in reason for reason in report["blockers"]))

    def test_any_changed_approved_file_invalidates_receipt(self):
        for name in ("episode.mp3", "script.txt", "asr-transcript.txt", "sources.txt"):
            path = self.root / name
            original = path.read_bytes()
            with self.subTest(name=name):
                # A trailing newline can keep WER identical while invalidating exact bytes.
                path.write_bytes(original + b"\n")
                self.assertEqual(self.run_value(self.receipt)["status"], "HOLD")
                path.write_bytes(original)

    def test_mispronunciation_veto_and_weak_dimension_cannot_be_averaged_away(self):
        receipt = copy.deepcopy(self.receipt)
        for dim in receipt["dimensions"].values():
            dim["score"] = 100
        receipt["dimensions"]["narration"]["score"] = 84
        receipt["checks"]["critical_names_numbers_and_meaning_checked"]["pass"] = False
        score, blockers = review_value(receipt, self.binding)
        self.assertGreater(score, 90)
        self.assertEqual(len(blockers), 2)

    def test_weighting_has_no_round_up(self):
        receipt = copy.deepcopy(self.receipt)
        for dim in receipt["dimensions"].values():
            dim["score"] = 90
        self.assertEqual(review_value(receipt, self.binding), (90, []))
        receipt["dimensions"]["mix_and_accessibility"]["score"] = 89
        self.assertEqual(review_value(receipt, self.binding), (89.9, ["Weighted score below 90"]))

    def test_reported_wer_must_match_transcript_and_actual_wer_can_hold(self):
        observed = "This is completely unrelated to the episode script."
        (self.root / "asr-transcript.txt").write_text(observed)
        self.assertIn("ASR evidence does not match", self.run_value()["blockers"][0])
        self.report.update(alignment(self.text, observed))
        self.save_report()
        self.assertTrue(any("10%" in reason for reason in self.run_value()["blockers"]))

    def test_bad_or_missing_fields_fail_closed(self):
        receipt = copy.deepcopy(self.receipt)
        receipt["dimensions"]["narration"]["score"] = True
        receipt["checks"]["claims_and_dates_checked"]["evidence"] = ""
        score, blockers = review_value(receipt, self.binding)
        self.assertIsNone(score)
        self.assertEqual(len(blockers), 2)


if __name__ == "__main__":
    unittest.main()
