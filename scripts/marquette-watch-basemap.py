#!/usr/bin/env python3
"""Create the clipped Marquette water polygon (offline only).

Inputs: Census 2025 TIGER/Line AREAWATER zip for Marquette County; pyshp and
shapely in a disposable research environment. No production dependencies.
"""
import hashlib
import json
from pathlib import Path
import sys

import shapefile
from shapely.geometry import box, shape, mapping
from shapely.ops import unary_union

SOURCE = "https://www2.census.gov/geo/tiger/TIGER2025/AREAWATER/tl_2025_26103_areawater.zip"
BBOX = [-87.411, 46.557, -87.316, 46.609]

def rounded(coords):
    return round(coords, 6) if isinstance(coords, float) else [rounded(c) for c in coords]

def main(path):
    with path.open("rb") as f:
        checksum = hashlib.file_digest(f, "sha256").hexdigest()
    reader = shapefile.Reader(str(path))
    clip = box(*BBOX)
    water = [shape(item.shape.__geo_interface__).intersection(clip)
             for item in reader.iterShapeRecords(bbox=BBOX)
             if str(item.record.as_dict().get("FULLNAME") or "").casefold() in {"lake superior", "lk superior"}]
    geometry = unary_union(water).simplify(0.000020, preserve_topology=True)
    if geometry.is_empty or geometry.geom_type not in ("Polygon", "MultiPolygon"):
        raise ValueError("Expected a clipped Lake Superior polygon")
    feature = mapping(geometry)
    feature["coordinates"] = rounded(feature["coordinates"])
    return {"version": 1, "source": SOURCE, "sourceSha256": checksum, "bounds": BBOX,
            "geometry": feature}

if __name__ == "__main__":
    print(json.dumps(main(Path(sys.argv[1])), separators=(",", ":")))
