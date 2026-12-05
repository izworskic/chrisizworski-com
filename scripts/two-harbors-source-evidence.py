#!/usr/bin/env python3
"""Bounded evidence acquisition. Real observations, never synthetic or a berth verdict."""
import csv, datetime as dt, hashlib, json, math, pathlib, subprocess, sys, urllib.request
out=pathlib.Path("artifacts/two-harbors");out.mkdir(parents=True,exist_ok=True)
def get(url,limit=5_000_000):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"TwoHarborsWatchResearch/1.0 (+https://chrisizworski.com/)"}),timeout=30) as r:
        raw=r.read(limit+1)
        if len(raw)>limit: raise ValueError("response exceeds cap")
        return json.loads(raw),r.headers.get("ETag")
def attempt(name,fn):
    try: result=fn()
    except Exception as e: result={"state":"NOT_VERIFIED","error":str(e)}
    (out/(name+".json")).write_text(json.dumps(result,indent=2))
    print(name,json.dumps(result)[:2200],flush=True)
def live():
    p,_=get("https://chrisizworski.com/api/freighter-ais?shipWatch=1")
    if p.get("ok") is not True or p.get("displayPolicy")!="authorized-ship-watch-v1" or not isinstance(p.get("vessels"),list): raise ValueError("invalid approved feed")
    now=dt.datetime.now(dt.timezone.utc)
    rows=[]
    for v in p["vessels"]:
        try:
            age=(now-dt.datetime.fromisoformat(v["seen"].replace("Z","+00:00"))).total_seconds()
            if 0<=age<=1800 and 46.98<=v["lat"]<=47.04 and -91.72<=v["lon"]<=-91.64: rows.append({k:v.get(k) for k in ("name","lat","lon","seen","source","shipType","lengthMeters")})
        except (KeyError,TypeError,ValueError): continue
    return {"state":"LOCAL_REPORT_OBSERVED" if rows else "LOCAL_COVERAGE_NOT_ESTABLISHED","checkedAt":now.isoformat(),"feedCheckedAt":p.get("checkedAt"),"localReports":rows,"limitation":"Single snapshot; neither empty harbor nor ongoing coverage established."}
def geometry():
    ways=[]
    for id in (1382019814,1382019815):
        p,etag=get(f"https://api.openstreetmap.org/api/0.6/way/{id}/full.json")
        w=next(x for x in p["elements"] if x["type"]=="way" and x["id"]==id)
        nodes={x["id"]:[x["lat"],x["lon"]] for x in p["elements"] if x["type"]=="node"}
        points=[nodes[n] for n in w["nodes"]]
        if len(points)<2 or not all(47.00<=a<=47.04 and -91.70<=b<=-91.64 for a,b in points): raise ValueError("unexpected dock geometry")
        ways.append({"id":id,"version":w.get("version"),"tags":w.get("tags"),"coordinates":points,"etag":etag})
    return {"state":"MAPPED_GEOMETRY_RETRIEVED","source":"OpenStreetMap contributors, ODbL","ways":ways,"limitation":"Mapped structures require NOAA chart/orthophoto cross-check; not surveyed berth faces."}
def archive():
    day="2025-10-15";url=f"https://noaaocm.blob.core.windows.net/ais/csv2/csv2025/ais-{day}.csv.zst";file=pathlib.Path("/tmp")/f"ais-{day}.csv.zst"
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
                if not (46.75<=lat<=47.10 and -92.05<=lon<=-91.35): continue
                typ=int(row["vessel_type"]);speed=float(row["sog"]);course=float(row["cog"])
                if not 70<=typ<80 or not (0<=speed<=40 and 0<=course<360): continue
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
    local=[v for v in data if 47.005<=v["lat"]<=47.025 and -91.69<=v["lon"]<=-91.66]
    return {"state":"ARCHIVE_EXTRACTED","url":url,"etag":etag,"sha256":h.hexdigest(),"bytes":size,"inputRows":count,"regionPoints":len(data),"harborPoints":len(local),"harborVessels":len({v["mmsi"] for v in local}),"conflictingPoints":len(conflicts),"limitation":"One fixed day; no destination field in NOAA archive; no independent arrival timestamps. Cannot calibrate deployed destination-gated arrival model from this sample alone."}
attempt("live-coverage",live)
attempt("geometry",geometry)
attempt("archive",archive)
