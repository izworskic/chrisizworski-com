#!/usr/bin/env python3
"""Bounded evidence acquisition. Real observations, never synthetic or a berth verdict."""
import csv, datetime as dt, hashlib, json, math, pathlib, subprocess, sys, urllib.request
out=pathlib.Path("artifacts/sturgeon-bay-source");out.mkdir(parents=True,exist_ok=True)
def get(url,limit=5_000_000):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"SturgeonBayWatchResearch/1.0 (+https://chrisizworski.com/)"}),timeout=30) as r:
        raw=r.read(limit+1)
        if len(raw)>limit: raise ValueError("response exceeds cap")
        return json.loads(raw),r.headers.get("ETag")
def attempt(name,fn):
    try: result=fn()
    except Exception as e: result={"state":"NOT_VERIFIED","error":str(e)}
    (out/(name+".json")).write_text(json.dumps(result,indent=2))
    print(name,json.dumps(result)[:2200],flush=True)
# NOAA VesselTypeCodes2018: AIS cargo 70-79 plus documented freight classes.
def cargo_type(code):
    return 70<=code<80 or code in (1003,1004,1016)
assert all(cargo_type(x) for x in (70,79,1003,1004,1016))
assert not any(cargo_type(x) for x in (0,69,80,1002,1015))
def archive():
    day="2025-01-21";url=f"https://noaaocm.blob.core.windows.net/ais/csv2/csv2025/ais-{day}.csv.zst";file=pathlib.Path("/tmp")/f"ais-{day}.csv.zst"
    h=hashlib.sha256();size=0
    with urllib.request.urlopen(url,timeout=45) as r,file.open("wb") as f:
        etag=r.headers.get("ETag")
        while chunk:=r.read(1024*1024):
            size+=len(chunk)
            if size>400_000_000: raise ValueError("archive cap")
            h.update(chunk);f.write(chunk)
    count=0;tracks={};conflicts=set()
    with subprocess.Popen(["zstd","-dc",str(file)],text=True,stdout=subprocess.PIPE) as proc:
        for row in csv.DictReader(proc.stdout):
            count+=1
            if count>12_000_000: proc.kill();raise ValueError("row cap")
            try:
                lat,lon=float(row["latitude"]),float(row["longitude"])
                if not (44.75<=lat<=44.95 and -87.55<=lon<=-87.24): continue
                typ=int(row["vessel_type"]);speed=float(row["sog"]);course=float(row["cog"])
                if not cargo_type(typ) or not (0<=speed<=40 and 0<=course<360): continue
                stamp=dt.datetime.strptime(row["base_date_time"],"%Y-%m-%d %H:%M:%S").replace(tzinfo=dt.timezone.utc)
                if stamp.date().isoformat()!=day: continue
                ident=row["mmsi"];key=(ident,stamp.isoformat());p=[lat,lon,speed,course,row.get("vessel_name","")]
                if key in tracks and tracks[key]!=p: conflicts.add(key)
                tracks[key]=p
                if len(tracks)>100000: proc.kill();raise ValueError("local row cap")
            except (ValueError,TypeError): continue
        if proc.wait()!=0: raise ValueError("archive decompression failed")
    file.unlink()
    data=[{"mmsi":k[0],"seen":k[1],"lat":v[0],"lon":v[1],"speedKnots":v[2],"course":v[3],"name":v[4]} for k,v in sorted(tracks.items()) if k not in conflicts]
    (out/"historical-points.json").write_text(json.dumps(data))
    local=[v for v in data if 44.79<=v["lat"]<=44.86 and -87.41<=v["lon"]<=-87.30]
    return {"state":"ARCHIVE_EXTRACTED","namedVessels":sorted({v["name"] for v in local}),"tregurthaPoints":sum("TREGURTHA" in v["name"].upper() for v in local),"url":url,"etag":etag,"sha256":h.hexdigest(),"bytes":size,"inputRows":count,"regionPoints":len(data),"harborPoints":len(local),"harborVessels":len({v["mmsi"] for v in local}),"conflictingPoints":len(conflicts),"limitation":"One pilot date chosen from canonical 2024-25 Paul R. Tregurtha reported arrival. No survey-verified passage lines or independent exact crossing timestamps; no ETA or live coverage inference."}

attempt("archive",archive)

def live():
    data,_=get("https://chrisizworski.com/api/freighter-ais?shipWatch=1")
    if data.get("ok") is not True or data.get("displayPolicy")!="authorized-ship-watch-v1": raise ValueError("authorization or feed unavailable")
    now=dt.datetime.now(dt.timezone.utc);rows=[]
    for v in data.get("vessels",[]):
        try:
            age=(now-dt.datetime.fromisoformat(v["seen"].replace("Z","+00:00"))).total_seconds()
            if 0<=age<=1800 and 44.79<=v["lat"]<=44.86 and -87.41<=v["lon"]<=-87.30 and v.get("source") in ("aishub","aisstream"): rows.append({k:v.get(k) for k in ("name","seen","source","lat","lon","shipType")})
        except (ValueError,TypeError,KeyError): continue
    return {"state":"LOCAL_REPORT_OBSERVED" if rows else "LOCAL_COVERAGE_NOT_ESTABLISHED","checkedAt":now.isoformat(),"feedCheckedAt":data.get("checkedAt"),"localReports":rows,"limitation":"Single snapshot only; not coverage reliability or verified passage."}
attempt("live-coverage",live)

# NOAA ENC Direct to GIS, Harbor.Bridge_line layer 87 and Bridge_area 141.
# Exact official chart geometry for review only; not yet a published crossing line.
def bridge_geometry():
    import urllib.parse
    base="https://gis.charttools.noaa.gov/arcgis/rest/services/encdirect/enc_harbour/MapServer"
    params={"where":"1=1","geometry":"-87.40,44.80,-87.34,44.85","geometryType":"esriGeometryEnvelope","inSR":4326,"spatialRel":"esriSpatialRelIntersects","outFields":"*","returnGeometry":"true","outSR":4326,"f":"json"}
    results=[]
    for layer in (87,141):
        url=f"{base}/{layer}/query?"+urllib.parse.urlencode(params)
        data,etag=get(url)
        if data.get("error") or not isinstance(data.get("features"),list) or data.get("exceededTransferLimit"): raise ValueError("ENC query failed or incomplete")
        results.append({"layer":layer,"url":url,"etag":etag,"features":data["features"],"spatialReference":data.get("spatialReference")})
    return {"state":"ENC_GEOMETRY_RETRIEVED","checkedAt":dt.datetime.now(dt.timezone.utc).isoformat(),"layers":results,"limitation":"Requires match to three named bridges and official channel limits before passage-line use. Not for navigation."}
attempt("bridge-geometry",bridge_geometry)
