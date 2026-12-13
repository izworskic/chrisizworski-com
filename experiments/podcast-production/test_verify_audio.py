import unittest
from verify_audio import alignment

class AlignmentTests(unittest.TestCase):
    def test_case_and_punctuation(self):
        self.assertEqual(alignment("Soo Locks, today!", "soo locks today")["wordErrorRate"], 0)
    def test_omission(self):
        self.assertEqual(alignment("one two three four", "one four")["editDistance"], 2)
    def test_insertion_and_substitution(self):
        self.assertEqual(alignment("one two", "one three four")["editDistance"], 2)
    def test_empty_audio_is_not_match(self):
        self.assertEqual(alignment("Saginaw Bay", "")["wordErrorRate"], 1)
    def test_empty_reference_rejected(self):
        with self.assertRaises(ValueError):
            alignment("", "hallucination")
