"""Summarize USGS modeled ice dates for named Michigan-area lakes.

Source (public domain, CC0): Winslow, L.A., Hansen, G.J.A., and Read, J.S., 2017,
"A large-scale database of modeled contemporary and future water temperature data
for 10,774 Michigan, Minnesota and Wisconsin Lakes", U.S. Geological Survey data
release, doi:10.5066/F7DV1H10.

Inputs (downloaded from ScienceBase, never committed):
  * Spatial data child item 57d97341e4b090824ffb0e6f (lake polygons: site_id, GNIS_Nm)
  * Thermal metrics child item 57d9e887e4b090824ffb1098, file NLDAS_thermal_metrics.tsv
    (contemporary run driven by observed NLDAS-2 weather)

Output: a CSV with one row per named lake whose centroid lies inside a loose
Michigan box, giving the median and middle-half range of every ice metric. The
page data file (scripts/ice/data/lake-freeze-typical.json) is curated by hand
from this CSV, so a lake only appears on the site once it has been matched by
name AND location.

Run:  python3 -I scripts/ice/build_lake_freeze_climatology.py OUTDIR
Needs pyshp (pip install pyshp).
"""
import csv, datetime, io, json, math, os, statistics, sys, time, urllib.error, urllib.request, zipfile

SPATIAL_ITEM = "57d97341e4b090824ffb0e6f"
METRICS_ITEM = "57d9e887e4b090824ffb1098"
METRICS_FILE = "NLDAS_thermal_metrics.tsv"
SB = "https://www.sciencebase.gov/catalog/item/{}?format=json"
# Loose box around Michigan; curation removes Wisconsin and Ontario neighbours.
BOX = dict(lat_min=41.6, lat_max=48.4, lon_min=-90.5, lon_max=-82.1)
UA = {"User-Agent": "lake-ice-climatology-build/1.0"}


def get(url, tries=6):
    """Open a URL, retrying ScienceBase's intermittent 5xx answers. A list of
    URLs is tried in turn on each attempt (downloadUri, then url)."""
    urls = url if isinstance(url, (list, tuple)) else [url]
    last = None
    for attempt in range(tries):
        for u in urls:
            if not u:
                continue
            try:
                return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=900)
            except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as e:
                last = e
                print(f"retry {attempt + 1}/{tries} {u}: {e}", flush=True)
        time.sleep(15 * (attempt + 1))
    raise last


def files(item):
    meta = json.load(get(SB.format(item)))
    out = {}
    for f in meta.get("files", []) or []:
        out[f["name"]] = [f.get("downloadUri"), f.get("url")]
    for facet in meta.get("facets", []) or []:
        for g in facet.get("files", []) or []:
            out.setdefault(g["name"], [g.get("downloadUri"), g.get("url")])
    return out


def ring_area_centroid(pts):
    a = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
        c = x0 * y1 - x1 * y0
        a += c
        cx += (x0 + x1) * c
        cy += (y0 + y1) * c
    a /= 2.0
    if a == 0:
        xs, ys = zip(*pts)
        return 0.0, sum(xs) / len(xs), sum(ys) / len(ys)
    return a, cx / (6 * a), cy / (6 * a)


def lakes_from_shapefile():
    import shapefile  # pyshp
    names = files(SPATIAL_ITEM)
    print("spatial files:", sorted(names), flush=True)
    parts = {}
    for n, u in names.items():
        low = n.lower()
        if low.endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(get(u).read())) as zf:
                for m in zf.namelist():
                    ext = m.lower().rsplit(".", 1)[-1]
                    if ext in ("shp", "shx", "dbf", "prj"):
                        parts.setdefault(ext, zf.read(m))
    for n, u in names.items():
        ext = n.lower().rsplit(".", 1)[-1]
        if ext in ("shp", "shx", "dbf", "prj") and ext not in parts:
            parts[ext] = get(u).read()
    print("prj:", parts.get("prj", b"")[:200], flush=True)
    r = shapefile.Reader(shp=io.BytesIO(parts["shp"]), shx=io.BytesIO(parts["shx"]),
                         dbf=io.BytesIO(parts["dbf"]))
    fields = [f[0] for f in r.fields[1:]]
    print("fields:", fields, flush=True)
    lakes = {}
    for sr in r.iterShapeRecords():
        rec = dict(zip(fields, sr.record))
        pts = sr.shape.points
        idx = list(sr.shape.parts) + [len(pts)]
        best = (0.0, None, None)
        for i in range(len(idx) - 1):
            ring = pts[idx[i]:idx[i + 1]]
            if len(ring) < 3:
                continue
            a, x, y = ring_area_centroid(ring)
            if abs(a) >= abs(best[0]):
                best = (a, x, y)
        a, lon, lat = best
        if lon is None:
            continue
        km2 = abs(a) * (111.32 ** 2) * math.cos(math.radians(lat))
        sid = str(rec.get("site_id") or "").strip()
        lakes[sid] = dict(site_id=sid, name=str(rec.get("GNIS_Nm") or "").strip(),
                          gnis_id=str(rec.get("GNIS_ID") or "").strip(),
                          lat=round(lat, 4), lon=round(lon, 4), area_km2=round(km2, 2))
    return lakes


def season_day(raw, col):
    """Return a day number on a fixed non-leap calendar, or None.

    The release documents ice dates as day of year (ice-on in January or
    February carries +365). Some files store ISO dates instead; those are
    mapped onto 2001 (Feb 29 becomes Feb 28) so leap years do not shift the
    typical date, and an ice-on date from January to June gets +365."""
    s = raw.strip()
    if not s or s.upper() in ("NA", "NAN", "NULL"):
        return None
    try:
        x = float(s)
        return x if math.isfinite(x) else None
    except ValueError:
        pass
    try:
        d = datetime.date.fromisoformat(s[:10])
    except ValueError:
        return None
    day = min(d.day, 28) if d.month == 2 and d.day == 29 else d.day
    n = datetime.date(2001, d.month, day).timetuple().tm_yday
    if col == "ice_on_date" and d.month <= 6:
        n += 365
    return float(n)


def pct(vals, q):
    v = sorted(vals)
    k = (len(v) - 1) * q
    f, c = math.floor(k), math.ceil(k)
    return v[f] if f == c else v[f] + (v[c] - v[f]) * (k - f)


def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    lakes = lakes_from_shapefile()
    keep = {k: v for k, v in lakes.items() if v["name"] and
            BOX["lat_min"] <= v["lat"] <= BOX["lat_max"] and BOX["lon_min"] <= v["lon"] <= BOX["lon_max"]}
    print(f"lakes in shapefile {len(lakes)}, named in box {len(keep)}", flush=True)
    mf = files(METRICS_ITEM)
    print("metric files:", sorted(mf), flush=True)
    reader = csv.reader(io.TextIOWrapper(get(mf[METRICS_FILE]), encoding="utf-8", newline=""),
                        delimiter="\t")
    header = next(reader)
    print("header:", header, flush=True)
    with open(os.path.join(outdir, "metrics_header.txt"), "w") as fh:
        fh.write("\n".join(header) + "\n")
    lower = [h.lower() for h in header]
    sid_i = next(i for i, h in enumerate(lower) if h in ("site_id", "lake", "nhd_id", "id"))
    year_i = next((i for i, h in enumerate(lower) if h == "year"), None)
    ice_cols = [i for i, h in enumerate(lower) if "ice" in h]
    print("site col", header[sid_i], "year col", year_i, "ice cols",
          [header[i] for i in ice_cols], flush=True)
    vals, years, sample, rows = {}, set(), [], {}
    raw_seen = {i: [] for i in ice_cols}
    for row in reader:
        if len(sample) < 60:
            sample.append(row)
        sid = row[sid_i]
        if sid not in keep:
            continue
        if year_i is not None:
            years.add(row[year_i])
        rows[sid] = rows.get(sid, 0) + 1
        d = vals.setdefault(sid, {i: [] for i in ice_cols})
        for i in ice_cols:
            if len(raw_seen[i]) < 8 and row[i].strip():
                raw_seen[i].append(row[i])
            x = season_day(row[i], lower[i])
            if x is not None:
                d[i].append(x)
    with open(os.path.join(outdir, "metrics_sample.tsv"), "w") as fh:
        for r in [header] + sample:
            fh.write("\t".join(r) + "\n")
    print("raw ice values:", {header[i]: raw_seen[i] for i in ice_cols}, flush=True)
    ys = sorted(years)
    print("years:", ys[:2], ys[-2:], len(ys), flush=True)
    cols = ["site_id", "name", "gnis_id", "lat", "lon", "area_km2", "rows"]
    for i in ice_cols:
        cols += [f"{header[i]}_n", f"{header[i]}_p25", f"{header[i]}_median", f"{header[i]}_p75"]
    with open(os.path.join(outdir, "michigan_lake_ice_climatology.csv"), "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(cols)
        for sid in sorted(vals, key=lambda s: (keep[s]["name"], s)):
            L, d = keep[sid], vals[sid]
            out = [sid, L["name"], L["gnis_id"], L["lat"], L["lon"], L["area_km2"], rows[sid]]
            for i in ice_cols:
                v = d[i]
                out += ([len(v), round(pct(v, .25), 1), round(statistics.median(v), 1), round(pct(v, .75), 1)]
                        if v else [0, "", "", ""])
            w.writerow(out)
    with open(os.path.join(outdir, "run.json"), "w") as fh:
        json.dump({"years": ys, "lakes_written": len(vals), "named_in_box": len(keep),
                   "ice_columns": [header[i] for i in ice_cols]}, fh, indent=1)
    print("wrote", len(vals), "lakes", flush=True)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "lake-ice-out")
