import tempfile
import unittest
from pathlib import Path
from produce import chunks, read_script, check_asset

class PilotTests(unittest.TestCase):
    def test_chunks_preserve_all_words(self):
        text = "Soo Locks. " * 90 + "\n\nMackinac Bridge. " * 55
        self.assertEqual(" ".join(" ".join(chunks(text)).split()), " ".join(text.split()))

    def test_reject_unbreakable_input(self):
        with self.assertRaises(ValueError):
            chunks("x" * 501)

    def test_reject_empty_or_bad_script(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "script.txt"
            for data in (b"", b" \n", b"a\x00b", b"x" * 20001):
                path.write_bytes(data)
                with self.assertRaises(ValueError):
                    read_script(path)

    def test_reject_wrong_checksum(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "model"
            path.write_bytes(b"untrusted")
            with self.assertRaises(ValueError):
                check_asset(path, "0" * 64)

if __name__ == "__main__":
    unittest.main()
