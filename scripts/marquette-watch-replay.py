#!/usr/bin/env python3
"""Extract bounded historical NOAA broadcast points for the Upper Harbor replay.

Usage: python3 scripts/marquette-watch-replay.py PATH/*.csv.zst > replay.json
No network, no inference about cargo or future vessel movements.
"""
import csv
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

ARCHIVE = "https://noaaocm.blob.core.windows.net/ais/csv2/csv2025/"
METADATA = "https://www.fisheries.noaa.gov/inport/item/77594"
BBOX = (46.531, -87.410, 46.607, -87.320)
MAX_COMPRESSED_BYTES = 400_000_000
MAX_INPUT_ROWS = 12_000_000
MAX_REGION_ROWS = 25_000

def reduce_vessel(identity, track):
    points, conflicts, selected_minutes = [], [], set()
    for stamp, point in sorted(track["seconds"].items()):
        if point is None:
            conflicts.append(stamp)
            continue
        minute = stamp // 60
        if minute not in selected_minutes:
            points.append(point)
            selected_minutes.add(minute)
    types, lengths = track.get("types", set()), track.get("lengths", set())
    return {"name": track["name"] or f"MMSI {identity}", "points": points,
            "conflicts": conflicts, "shipType": next(iter(types)) if len(types) == 1 else None,
            "lengthMeters": next(iter(lengths)) if len(lengths) == 1 else None}

def record_point(track, point):
    seconds = track["seconds"]
    t = point[0]
    if t not in seconds:
        seconds[t] = point
    elif seconds[t] != point:
        seconds[t] = None


def sample(path):
    date = re.fullmatch(r"ais-(2025-\d\d-\d\d)\.csv\.zst", path.name)
    if not date or path.stat().st_size > MAX_COMPRESSED_BYTES:
        raise ValueError(f"Not a bounded 2025 daily NOAA archive: {path.name}")
    with path.open("rb") as ar:
        sha = hashlib.file_digest(ar, "sha256").hexdigest()
    tracks = {}
    total = region_rows = 0
    with subprocess.Popen(["zstd", "-dc", str(path)], text=True, stdout=subprocess.PIPE) as archive:
        for row in csv.DictReader(archive.stdout):
            total += 1
            if total > MAX_INPUT_ROWS:
                archive.kill()
                raise ValueError("Input exceeds row cap")
            try:
                lat, lon = float(row["latitude"]), float(row["longitude"])
                if not BBOX[0] <= lat <= BBOX[2] or not BBOX[1] <= lon <= BBOX[3]:
                    continue
                vessel_type, length = int(row["vessel_type"]), int(row["length"])
                if not 70 <= vessel_type <= 89 or length < 80 or not re.fullmatch(r"\d{9}", row["mmsi"]):
                    continue
                speed = float(row["sog"])
                if not 0 <= speed <= 40:
                    continue
                stamp = datetime.strptime(row["base_date_time"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
                if stamp.strftime("%Y-%m-%d") != date[1]:
                    raise ValueError("Timestamp day does not match archive")
            except (ValueError, TypeError):
                continue
            # Detect conflicts at every original second, including seconds that
            # are later dropped by the one-position-per-minute rule. Preserve
            # those timestamps as explicit markers in the reduced vessel track.
            region_rows += 1
            if region_rows > MAX_REGION_ROWS:
                archive.kill()
                raise ValueError("Regional input exceeds row cap")
            identity = row["mmsi"]
            track = tracks.setdefault(identity, {"name": row["vessel_name"].strip(), "seconds": {}, "types": set(), "lengths": set()})
            track["types"].add(vessel_type)
            if length <= 500:
                track["lengths"].add(length)
            point = [int(stamp.timestamp()), lat, lon, speed]
            record_point(track, point)
        if archive.wait() != 0:
            raise ValueError(f"Archive could not be read to completion: {path.name}")
    return {"utcDay": date[1], "archive": ARCHIVE + path.name, "sha256": sha, "inputRows": total,
            "vessels": [reduce_vessel(identity, track)
                        for identity, track in sorted(tracks.items())]}

if __name__ == "__main__":
    if not 1 <= len(sys.argv[1:]) <= 8:
        raise SystemExit(__doc__)
    print(json.dumps({"version": 3, "license": "CC0-1.0", "metadata": METADATA,
                      "sampleNote": "Fixed UTC pilot days; not a census of current traffic.",
                      "days": [sample(path) for path in sorted({Path(p) for p in sys.argv[1:]})]}, separators=(",", ":")))
