#!/usr/bin/env python3
"""Build the Michigan two-week snowfall outlook from the ECMWF 15-day ensemble.

For each 0.25 degree land point over Michigan, from the newest 00z/12z ENS run
on the public mirrors, it counts how many of the 50 members bring at least 1
and at least 6 inches of new snow over the next 7 days and the next 15 days,
and keeps the 10th, 50th and 90th percentile snowfall in inches.

Snowfall (sf) is accumulated snow water equivalent in metres since the run
started. Inches of snow = sf x 10 (snow-to-liquid ratio) / 0.0254. Lake-effect
snow is often fluffier than 10:1, so the page says so.

The ECMWF reader (run choice, index, byte-range download, GRIB decode) is
imported from a pinned checkout of izworskic/national-white-christmas
(scripts/ecmwf_open_data.py); pass its folder with --reader or ECMWF_READER_DIR.
It is not copied here.

Usage: build-ecmwf-snow-outlook.py OUTPUT.json.gz [--reader DIR] [--now ISO8601]
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import os
import sys
from pathlib import Path

SCHEMA = "mi-ecmwf-ens-snowfall/1"
MEMBERS = tuple(range(1, 51))
SNOW_RATIO = 10.0
WINDOWS = (("d7", 168), ("d15", 360))
THRESHOLDS = (1.0, 6.0)
# Michigan and its lake shores, row-major north to south, west to east.
BOX = {"name": "michigan", "south": 41.5, "north": 48.5, "west": -90.75, "east": -82.25}
# 91 printable ASCII characters without '"' or '\\'. Index 0..89 are values;
# the last character marks water. Values above 89 are stored as 89.
ALPHABET = "".join(chr(c) for c in range(35, 127) if c != 92)
NULL_INDEX = len(ALPHABET) - 1
MAX_VALUE = NULL_INDEX - 1


def load_reader(folder: str | None):
    folder = folder or os.environ.get("ECMWF_READER_DIR")
    if not folder:
        raise SystemExit("pass --reader or ECMWF_READER_DIR (folder holding ecmwf_open_data.py)")
    sys.path.insert(0, str(Path(folder).resolve()))
    import ecmwf_open_data  # noqa: PLC0415

    return ecmwf_open_data


def encode(values) -> str:
    return "".join(ALPHABET[NULL_INDEX] if v is None else ALPHABET[max(0, min(MAX_VALUE, int(v)))] for v in values)


def decode(text: str):
    lookup = {ch: i for i, ch in enumerate(ALPHABET)}
    return [None if lookup[ch] == NULL_INDEX else lookup[ch] for ch in text]


def window_stats(sf_members, land_mask):
    """sf_members: [members, rows, cols] metres of water since the run began -> int grids (None on water)."""
    import numpy as np  # noqa: PLC0415

    inches = np.asarray(sf_members, dtype="float64").clip(min=0) * SNOW_RATIO / 0.0254
    land = np.asarray(land_mask, dtype=bool)
    out = {}
    for t in THRESHOLDS:
        out[f"ge{int(t)}"] = (inches >= t - 1e-9).sum(axis=0)
    p10, p50, p90 = np.quantile(inches, [0.1, 0.5, 0.9], axis=0, method="linear")
    out["p10"], out["p50"], out["p90"] = np.floor(p10), np.rint(p50), np.ceil(p90)
    return {k: [None if not land.flat[i] else int(v.flat[i]) for i in range(v.size)] for k, v in out.items()}


def build(eod, run: dt.datetime, now: dt.datetime) -> dict:
    import numpy as np  # noqa: PLC0415

    fields, mirror, lats, lons, land, rows, cols = {}, None, None, None, None, None, None
    for wid, step in WINDOWS:
        wanted = [("sf", MEMBERS)] + ([("lsm", [1])] if land is None else [])
        mirror, got = eod.fetch_ens_messages(run, step, wanted)
        decoded = [eod.decode(m) for m in got["sf"]]
        if lats is None:
            lats, lons = decoded[0][1], decoded[0][2]
            rows, cols = eod.box_indices(lats, lons, BOX["south"], BOX["north"], BOX["west"], BOX["east"])
        for _, la, lo in decoded:
            if la.shape != lats.shape or not (np.allclose(la, lats) and np.allclose(lo, lons)):
                raise RuntimeError("members are on different grids")
        sub = np.ix_(rows, cols)
        if land is None:
            land = eod.decode(got["lsm"][0])[0][sub] >= 0.5
        fields[wid] = window_stats(np.stack([d[0][sub] for d in decoded]), land)
    land_points = int(land.sum())
    if land_points < 300:
        raise RuntimeError(f"only {land_points} land points over Michigan, refusing to publish")
    return {
        "schema": SCHEMA,
        "status": "ok",
        "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "run": run.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "members": len(MEMBERS),
        "snow_ratio": SNOW_RATIO,
        "windows": [{"id": wid, "step_hours": step, "ends": (run + dt.timedelta(hours=step)).strftime("%Y-%m-%dT%H:%M:%SZ")}
                    for wid, step in WINDOWS],
        "thresholds_inches": list(THRESHOLDS),
        "model": "ECMWF IFS ensemble (ENS), 0.25 degree, perturbed members 1-50, snowfall (sf)",
        "mirror": mirror,
        "attribution": eod.ATTRIBUTION.format(year=run.year),
        "license": "CC-BY-4.0",
        "license_url": eod.LICENSE_URL,
        "encoding": {"alphabet": ALPHABET, "null": ALPHABET[NULL_INDEX], "max": MAX_VALUE,
                     "order": "row-major, north to south, west to east"},
        "grid": {"name": BOX["name"], "north": float(lats[rows[0]]), "south": float(lats[rows[-1]]),
                 "west": float(lons[cols[0]]), "east": float(lons[cols[-1]]), "dlat": 0.25, "dlon": 0.25,
                 "nlat": int(len(rows)), "nlon": int(len(cols))},
        "fields": {wid: {k: encode(v) for k, v in stats.items()} for wid, stats in fields.items()},
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("output", type=Path)
    parser.add_argument("--reader")
    parser.add_argument("--now", help="pretend current UTC time, ISO 8601 (testing)")
    args = parser.parse_args(argv)
    eod = load_reader(args.reader)
    now = dt.datetime.fromisoformat(args.now.replace("Z", "+00:00")) if args.now else dt.datetime.now(dt.timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=dt.timezone.utc)
    run_errors = 0
    for run in eod.recent_long_runs(now, count=4):
        try:
            payload = build(eod, run, now)
        except eod.NotPublished as err:
            print(json.dumps({"status": "not_published", "run": run.isoformat(), "detail": str(err)}))
            continue
        except RuntimeError as err:
            # A mirror errored (e.g. HTTP 503 from AWS) while the others had nothing yet. Fall back to the
            # older run instead of crashing; fail the job below only if no run could be built.
            run_errors += 1
            print(json.dumps({"status": "run_error", "run": run.isoformat(), "detail": str(err)}))
            continue
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(gzip.compress(json.dumps(payload, separators=(",", ":")).encode("utf-8"), mtime=0))
        print(json.dumps({"status": "ok", "run": payload["run"], "mirror": payload["mirror"], "bytes": args.output.stat().st_size}))
        return 0
    print(json.dumps({"status": "not_published", "run_errors": run_errors}))
    return 1 if run_errors else 0


if __name__ == "__main__":
    sys.exit(main())
