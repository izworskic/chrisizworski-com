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

def sample(path):
    date = re.fullmatch(r"ais-(2025-\d\d-\d\d)\.csv\.zst", path.name)
    if not date or path.stat().st_size > MAX_COMPRESSED_BYTES:
        raise ValueError(f"Not a bounded 2025 daily NOAA archive: {path.name}")
    with path.open("rb") as ar:
        sha = hashlib.file_digest(ar, "sha256").hexdigest()
    tracks = {}
    total = 0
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
            # One observation per minute, earliest UTC wins; conflicting same-time
            # positions are omitted rather than silently selecting a point.
            identity = row["mmsi"]
            track = tracks.setdefault(identity, {"name": row["vessel_name"].strip() or f"MMSI {identity}", "minutes": {}})
            minute = int(stamp.timestamp()) // 60
            point = [int(stamp.timestamp()), round(lat, 5), round(lon, 5), round(speed, 1)]
            earlier = track["minutes"].get(minute)
            if earlier is None or point[0] < earlier[0][0]:
                track["minutes"][minute] = (point, False)
            elif point[0] == earlier[0][0] and point != earlier[0]:
                track["minutes"][minute] = (earlier[0], True)
        if archive.wait() != 0:
            raise ValueError(f"Archive could not be read to completion: {path.name}")
    return {"utcDay": date[1], "archive": ARCHIVE + path.name, "sha256": sha, "inputRows": total,
            "vessels": [{"name": track["name"], "points": [p for _, (p, bad) in sorted(track["minutes"].items()) if not bad]}
                        for _, track in sorted(tracks.items())]}

if __name__ == "__main__":
    if not 1 <= len(sys.argv[1:]) <= 8:
        raise SystemExit(__doc__)
    print(json.dumps({"version": 1, "license": "CC0-1.0", "metadata": METADATA,
                      "sampleNote": "Fixed UTC pilot days; not a census of current traffic.",
                      "days": [sample(path) for path in sorted({Path(p) for p in sys.argv[1:]})]}, separators=(",", ":")))
