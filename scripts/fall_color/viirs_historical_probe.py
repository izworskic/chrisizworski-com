"""Bounded historical standard-product discovery and sample retrieval.
Never treats a standard composite as an archived near-real-time observation.
"""
import argparse
import json
import os
from pathlib import Path
import re
import urllib.request
import urllib.error
from viirs_transfer import transfer, NoRedirect, MAX_BYTES
from viirs_extract import anchor_diagnostics, inventory

ROOT = "https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/5200"
TILES = ("h11v04", "h12v04")

def discover(product,year,doy):
    base = f"{ROOT}/{product}/{year}/{doy:03d}"
    try:
        opener = urllib.request.build_opener(NoRedirect())
        with opener.open(urllib.request.Request(base+".json",headers={"Accept":"application/json"}),timeout=25) as r:
            b=r.read(8*1024*1024+1)
            if len(b)>8*1024*1024: raise ValueError("index too large")
        value=json.loads(b)
        rows=value if isinstance(value,list) else value.get("content")
        if not isinstance(rows,list): raise ValueError("unknown listing schema")
    except urllib.error.HTTPError as e:
        return [{"tile":tile,"status":"INDEX_HTTP_ERROR","http":e.code} for tile in TILES]
    except Exception:
        return [{"tile":tile,"status":"INDEX_UNAVAILABLE"} for tile in TILES]
    result=[]
    for tile in TILES:
        pattern=re.compile(rf"{product}\.A{year}{doy:03d}\.{tile}\.002\.\d{{13}}\.h5")
        hits=[x for x in rows if isinstance(x,dict) and isinstance(x.get("name"),str) and pattern.fullmatch(x["name"])]
        if len(hits)!=1:
            result.append({"tile":tile,"status":"AMBIGUOUS" if hits else "NOT_LISTED"})
            continue
        name=hits[0]["name"]
        try: size=int(hits[0]["size"])
        except (KeyError,ValueError,TypeError): size=-1
        result.append({"tile":tile,"status":"LISTED" if 0<size<=MAX_BYTES else "SIZE_UNQUALIFIED",
                       "filename":name,"bytesListed":size,"url":base+"/"+name})
    return result

def main():
    p=argparse.ArgumentParser()
    p.add_argument("output",type=Path)
    args=p.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    token=os.environ.get("EARTHDATA_TOKEN","").strip()
    if not token: raise SystemExit("EARTHDATA_TOKEN unavailable")
    report=[]
    # Nine catalog requests, six actual granules maximum. DOY 273 is one
    # autumn window per year; this is schema/availability qualification only.
    for year in (2024,2025,2026):
        for doy in (257,273,289):
            for hit in discover("VJ113A1",year,doy):
                row={"year":year,"doy":doy,"product":"VJ113A1",**hit}
                if doy==273 and hit["status"]=="LISTED":
                    path=args.output/hit["filename"]
                    receipt=transfer(hit["url"],path,token)
                    row["transfer"]=receipt
                    if receipt["status"]=="BYTES_RETRIEVED":
                        (args.output/(path.name+".inventory.json")).write_text(json.dumps(inventory(path)))
                        try:
                            diagnostic=anchor_diagnostics(path)
                            (args.output/(path.name+".anchors.json")).write_text(json.dumps(diagnostic))
                            row["diagnostics"]=diagnostic
                        except Exception as exc:
                            row["diagnosticStatus"]="SCHEMA_UNQUALIFIED"
                            row["errorType"]=type(exc).__name__
                report.append(row)
                print(json.dumps(row,allow_nan=False),flush=True)
    (args.output/"historical-qualification.json").write_text(json.dumps(report,allow_nan=False,indent=2))
    ok=sum(r.get("transfer",{}).get("status")=="BYTES_RETRIEVED" and "diagnostics" in r for r in report)
    print(json.dumps({"listed":sum(r["status"]=="LISTED" for r in report),"qualifiedSampleGranules":ok,"backtestComplete":False}))
    if ok!=6: raise SystemExit(2)

if __name__=="__main__": main()
