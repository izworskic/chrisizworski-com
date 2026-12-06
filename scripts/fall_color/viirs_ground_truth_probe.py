"""Qualify independent USA-NPN colored-leaves status/intensity observations.
Access and coverage audit only. Do not infer a regional visual peak from a yes.
Source: https://doi.org/10.5066/F78S4N1V ; CC BY 4.0.
Data were provided by the USA National Phenology Network and the many
participants who contribute to its Nature's Notebook program.
"""
import argparse
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import urllib.parse
import urllib.request
from viirs_sample_design import candidates, GRID_VERSION

BASE="https://services.usanpn.org/npn_portal/"
PHASE_ID=498
MAX_BYTES=24*1024*1024
ACK="Data were provided by the USA National Phenology Network and the many participants who contribute to its Nature's Notebook program."
GENERA={"Acer","Betula","Fagus","Populus","Quercus","Carya","Fraxinus","Tilia","Ulmus","Prunus","Liriodendron","Nyssa","Liquidambar","Juglans","Carpinus","Ostrya"}

def request(endpoint,params=None):
    body=None if params is None else urllib.parse.urlencode(params).encode()
    req=urllib.request.Request(BASE+endpoint,data=body,headers={"Accept":"application/json","User-Agent":"chrisizworski.com fall color research"})
    with urllib.request.urlopen(req,timeout=90) as resp:
        if urllib.parse.urlsplit(resp.geturl()).hostname!="services.usanpn.org":
            raise ValueError("unexpected provider host")
        raw=resp.read(MAX_BYTES+1)
    if len(raw)>MAX_BYTES:
        raise ValueError("response exceeds bounded download")
    data=json.loads(raw)
    if not isinstance(data,list) or any(not isinstance(r,dict) for r in data):
        raise ValueError("unexpected observation schema")
    return data,hashlib.sha256(raw).hexdigest()

def distance_km(lat,lon,site):
    a,b=map(math.radians,(lat,site[0]))
    dlon=math.radians(lon-site[1])
    v=math.sin((a-b)/2)**2+math.cos(a)*math.cos(b)*math.sin(dlon/2)**2
    return 6371*2*math.asin(min(1,math.sqrt(max(0,v))))

def coverage(rows,start,end):
    grid=candidates()
    counters=Counter()
    site_days=defaultdict(set)
    matched=defaultdict(set)
    intensity=Counter()
    keys=sorted({key for row in rows for key in row})
    for r in rows:
        try:
            if int(r["phenophase_id"])!=PHASE_ID: raise ValueError("phase mismatch")
            if r["state"]!="MI": raise ValueError("state mismatch")
            day=date.fromisoformat(str(r["observation_date"])[:10])
            if not start<=day<=end: raise ValueError("date mismatch")
            status=int(r["phenophase_status"])
            if status not in (0,1): counters["uncertain"]+=1; continue
            genus=str(r.get("genus") or r.get("scientific_name") or "").split()
            if not genus or genus[0] not in GENERA: counters["non_target_or_unknown_taxon"]+=1; continue
            site_id=r.get("station_id",r.get("site_id"))
            if site_id is None or str(site_id) in {"","-9999"}: raise ValueError("missing site")
            lat,lon=float(r["latitude"]),float(r["longitude"])
            if not 41.5<=lat<=48.5 or not -90.6<=lon<=-82: raise ValueError("coordinate outside Michigan envelope")
        except (KeyError,ValueError,TypeError):
            counters["rejected_schema_or_scope"]+=1; continue
        counters["qualified_status_records"]+=1
        site_days[str(site_id)].add(day.isoformat())
        site,d=min(((s,distance_km(lat,lon,coords)) for s,coords in grid.items()),key=lambda item:item[1])
        if d<=4:
            matched[site].add((str(site_id),day.isoformat()))
            counters["within_candidate_footprint"]+=1
        if status==1:
            val=r.get("intensity_value")
            if val is not None and str(val).strip() not in {"","-9999","None"}:
                counters["positive_with_intensity"]+=1
                # Inventory only, not numeric conversion of categorical bins.
                label=str(val)[:80]
                if len(intensity)<40 or label in intensity: intensity[label]+=1
    return {"returnedRecords":len(rows),"availableFields":keys,"counts":dict(counters),
            "targetSiteCount":len(site_days),"targetSiteDays":sum(map(len,site_days.values())),
            "matchedCandidateSites":{s:len(v) for s,v in sorted(matched.items())},
            "intensityCategoryCounts":dict(intensity),"gridVersion":GRID_VERSION,
            "forecastEligible":False}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("output",type=Path)
    a=p.parse_args();a.output.mkdir(parents=True,exist_ok=True)
    report=[]
    for year in (2024,2025,2026):
        for month,last in ((9,30),(10,30),(11,15)):
            # October 31 is outside the bounded probe, not silent full coverage.
            start=date(year,month,1);end=date(year,month,last)
            params={"request_src":"chrisizworski.com","climate_data":"0",
                    "state[1]":"MI","phenophase_id[1]":str(PHASE_ID),
                    "start_date":start.isoformat(),"end_date":end.isoformat()}
            receipt={"start":start.isoformat(),"end":end.isoformat(),"query":params}
            try:
                rows,digest=request("observations/getObservations.json",params)
                receipt.update(coverage(rows,start,end))
                receipt.update(status="RECEIVED",sha256=digest)
            except Exception as e:
                receipt.update(status="SOURCE_UNQUALIFIED",errorType=type(e).__name__,http=getattr(e,"code",None))
            report.append(receipt)
            print(json.dumps(receipt,allow_nan=False),flush=True)
    result={"source":"USA National Phenology Network, Plant and Animal Phenology Data, Status and Intensity",
            "doi":"https://doi.org/10.5066/F78S4N1V","accessedAt":datetime.now(timezone.utc).isoformat(),
            "license":"CC BY 4.0","acknowledgment":ACK,"requests":report,
            "successfulRequests":sum(r["status"]=="RECEIVED" for r in report),
            "forecastEligible":False,"backtestComplete":False}
    (a.output/"npn-ground-truth-coverage.json").write_text(json.dumps(result,indent=2,allow_nan=False))
    if result["successfulRequests"]!=len(report) or not any(r.get("counts",{}).get("qualified_status_records",0) for r in report):
        raise SystemExit(2)

if __name__=="__main__": main()
