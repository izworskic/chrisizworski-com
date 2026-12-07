#!/usr/bin/env python3
"""Exercise the same-second reducer without downloading nationwide AIS archives."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / "scripts/marquette-watch-replay.py"
spec = spec_from_file_location("marquette_replay", path)
extractor = module_from_spec(spec)
spec.loader.exec_module(extractor)

class ReplayConflictTests(unittest.TestCase):
    def test_conflicting_later_second_in_a_sampled_minute_is_not_discarded(self):
        stamp = 1760493000
        track = {"name": "FIXTURE", "seconds": {}}
        early = [stamp + 1, 46.57892, -87.38712, 0.2]
        old = [stamp + 25, 46.57892, -87.38712, 0.2]
        moved = [stamp + 25, 46.57893, -87.38711, 4.0]
        after = [stamp + 62, 46.57894, -87.38710, 0.3]
        for point in [after, early, moved, old, old, early]:
            extractor.record_point(track, point)
        self.assertEqual(extractor.reduce_vessel("123456789", track),
                         {"name": "FIXTURE", "points": [early, after], "conflicts": [stamp + 25], "shipType": None, "lengthMeters": None})

    def test_metadata_is_used_only_when_consistent(self):
        track = {"name": "FIXTURE", "seconds": {}, "types": {70}, "lengths": {203, 205}}
        vessel = extractor.reduce_vessel("123456789", track)
        self.assertEqual(vessel["shipType"], 70)
        self.assertIsNone(vessel["lengthMeters"])

if __name__ == "__main__":
    unittest.main()
