"""Independent, site-local retrospective proxy experiment, not a live-model replay.

Outcome: fraction of observed hardwood individuals at a site/day with >=50%
of potential canopy space occupied by non-green attached leaves, per USA-NPN
colored leaves protocol. Not a regional visual peak or all leaves turned.
Use only standard VIIRS composites produced before the target day; original
historical delivery timestamps are unavailable. No data from 2026 training.
"""
from collections import defaultdict, Counter
from datetime import date, datetime, timedelta
import argparse
import hashlib
import json
import os
from pathlib import Path
import numpy as np
from viirs_ground_truth_probe import request, PHASE_ID, GENERA, ACK
from viirs_transfer import transfer
from viirs_historical_probe import discover
from viirs_extract import anchor_diagnostics
from viirs_forest_mask import PublicCogSource

HIGH={"50-74%","75-94%","95% or more"}
LOW={"Less than 5%","5-24%","25-49%"}
MIN_TRAIN_DAYS=30
MIN_TEST_DAYS=12
MIN_SITES=3
MAX_AGE=32

def labels(rows,start,end):
    # Internal IDs and precise observation coordinates are never logged or exported.
    records=defaultdict(set); locations=defaultdict(set)
    for r in rows:
        try:
            if int(r["phenophase_id"])!=PHASE_ID or r["state"]!="MI" or r["genus"] not in GENERA: continue
            d=date.fromisoformat(r["observation_date"][:10]); status=int(r["phenophase_status"])
            if not start<=d<=end or status not in (0,1): continue
            site,individual=str(r["site_id"]),str(r["individual_id"])
            if site in ("","None","-9999") or individual in ("","None","-9999"): continue
            lat,lon=float(r["latitude"]),float(r["longitude"])
            if not 41.5<=lat<=48.5 or not -90.6<=lon<=-82: continue
            v=str(r.get("intensity_value",""))
            if status==0: value=0
            elif v in HIGH: value=1
            elif v in LOW: value=0
            else: continue
            records[(site,d,individual)].add(value);locations[site].add((lat,lon))
        except (KeyError,TypeError,ValueError): continue
    return records,locations

def collect():
    all_records=defaultdict(set);locations=defaultdict(set);receipts=[]
    for year in (2024,2025,2026):
        for month,last in ((9,30),(10,31),(11,15)):
            start,end=date(year,month,1),date(year,month,last)
            params={"request_src":"chrisizworski.com","climate_data":"0","state[1]":"MI",
                    "phenophase_id[1]":str(PHASE_ID),"start_date":str(start),"end_date":str(end)}
            rows,sha=request("observations/getObservations.json",params)
            obs,loc=labels(rows,start,end)
            for k,v in obs.items(): all_records[k].update(v)
            for k,v in loc.items(): locations[k].update(v)
            receipts.append({"start":str(start),"end":str(end),"sha256":sha,"returnedRecords":len(rows)})
    # Conflicting observation labels or moving site coordinates are excluded.
    grouped=defaultdict(list)
    for (site,d,individual),values in all_records.items():
        if len(values)==1 and len(locations[site])==1: grouped[(site,d)].append(next(iter(values)))
    # At least two individual plants per site-day, avoiding single-tree generalization.
    points=[{"site":site,"date":d,"target":sum(v)/len(v),"individuals":len(v)}
            for (site,d),v in sorted(grouped.items()) if len(v)>=2]
    coords={site:next(iter(locations[site])) for site in sorted({p["site"] for p in points})}
    return points,coords,receipts

def match(points,observations,coords):
    matched=[]; counts=Counter()
    for p in points:
        # Same-year, strictly preceding production day; use oldest retained
        # pixel date for conservative 32-day staleness bound.
        options=[r for r in observations.get(p["site"],[]) if
                 r["available"].year==p["date"].year and r["available"]<p["date"] and
                 0<=(p["date"]-r["oldest"]).days<=MAX_AGE]
        if not options:
            counts[str(p["date"].year)+":unmatched"]+=1;continue
        r=max(options,key=lambda o:o["available"])
        matched.append({**p,"latitude":coords[p["site"]][0],"ndvi":r["ndvi"],
                        "age":(p["date"]-r["oldest"]).days})
    return matched,dict(counts)

def features(p,satellite):
    # Fixed features; calendar model already accounts for seasonal nonlinearity.
    t=(p["date"]-date(p["date"].year,10,1)).days/30
    x=[1,t,t*t,(p["latitude"]-44)/2]
    if satellite: x += [(p["ndvi"]-.7)/.2,p["age"]/32]
    return x

def ridge(train,test,satellite):
    X=np.asarray([features(p,satellite) for p in train]);y=np.asarray([p["target"] for p in train])
    penalty=np.eye(X.shape[1]);penalty[0,0]=0
    beta=np.linalg.solve(X.T@X+penalty,X.T@y)
    return np.clip(np.asarray([features(p,satellite) for p in test])@beta,0,1)

def cohort(rows):
    return {"siteDays":len(rows),"sites":len({p["site"] for p in rows}),
            "individualObservations":sum(p["individuals"] for p in rows),
            "daysWithAnyHighColor":sum(p["target"]>0 for p in rows),
            "daysWithAnyLowColor":sum(p["target"]<1 for p in rows)}

def evaluate(matched):
    train=[p for p in matched if p["date"].year in (2024,2025)]
    test=[p for p in matched if p["date"].year==2026]
    a,b=cohort(train),cohort(test)
    result={"train":a,"holdout":b,"status":"INSUFFICIENT_EVIDENCE","forecastEligible":False,
            "trainYears":[2024,2025],"holdoutYear":2026,"minimumTrainSiteDays":MIN_TRAIN_DAYS,
            "minimumTestSiteDays":MIN_TEST_DAYS,"minimumSites":MIN_SITES,
            "comparison":"calendar+latitude vs calendar+latitude+NDVI+age; fixed ridge penalty 1",
            "fullProductionModelReplay":False}
    if (len(train)<MIN_TRAIN_DAYS or len(test)<MIN_TEST_DAYS or a["sites"]<MIN_SITES or b["sites"]<MIN_SITES
        or {p["date"].year for p in train}!={2024,2025}
        or min(a["daysWithAnyHighColor"],a["daysWithAnyLowColor"],b["daysWithAnyHighColor"],b["daysWithAnyLowColor"])<3):
        return result
    y=np.asarray([p["target"] for p in test])
    scores={}
    for name,sat in (("calendar",False),("satellite",True)):
        pred=ridge(train,test,sat)
        scores[name]={"siteDayMeanAbsoluteError":float(np.mean(abs(y-pred))),
                      "siteDayMeanBrier":float(np.mean(y*(1-pred)**2+(1-y)*pred**2))}
    result.update(status="EXPLORATORY_SCORED",scores=scores)
    return result

def main():
    p=argparse.ArgumentParser();p.add_argument("output",type=Path);a=p.parse_args()
    a.output.mkdir(parents=True,exist_ok=True)
    points,coords,receipts=collect()
    if len(coords)>40: raise ValueError("site count exceeds bounded experiment")
    print(json.dumps({"groundSiteDaysByYear":{str(y):cohort([p for p in points if p["date"].year==y]) for y in (2024,2025,2026)},"queries":receipts}),flush=True)
    token=os.environ.get("EARTHDATA_TOKEN","").strip()
    if not token: raise ValueError("EARTHDATA_TOKEN missing")
    observations=defaultdict(list); transfers=[]; mask_identities={}
    # 24 granules maximum; skip years with no label coverage. Fixed prior
    # non-overlapping composite windows, not selected on satellite outcome.
    with PublicCogSource() as source:
        for year in (2024,2025,2026):
            sites={p["site"] for p in points if p["date"].year==year}
            anchors={s:coords[s] for s in sorted(sites)}
            if not sites: continue
            for doy in (241,257,273,289):
                for hit in discover("VJ113A1",year,doy):
                    row={"year":year,"doy":doy,"tile":hit["tile"],"status":hit["status"]}
                    if hit["status"]=="LISTED":
                        path=a.output/hit["filename"]
                        r=transfer(hit["url"],path,token);row["transfer"]=r
                        if r["status"]=="BYTES_RETRIEVED":
                            try:
                                data=anchor_diagnostics(path,source,anchors=anchors,require_full_window=True)
                                if data["sha256"]!=r["sha256"]:raise ValueError("checksum mismatch")
                                available=datetime.fromisoformat(data["productionTime"]).date()
                                end=date.fromisoformat(data["windowEnd"])
                                if available<end:raise ValueError("invalid production date")
                                n=0
                                for s in data["rows"]:
                                    if "mask" in s:
                                        identity=tuple(s["mask"][k] for k in ("forestFractionSha256","sourceWindowSha256","sourceEtag"))
                                        if s["regionId"] in mask_identities and identity!=mask_identities[s["regionId"]]:raise ValueError("mask changed")
                                        mask_identities[s["regionId"]]=identity
                                    if s.get("forestPixels",0)<20 or s.get("validPixels",0)<20 or s["validPixels"]/s["forestPixels"]<.2:continue
                                    oldest=date.fromisoformat(s["oldestPixelDay"])
                                    observations[s["regionId"]].append({"available":available,"oldest":oldest,"ndvi":s["meanNdvi"]})
                                    n+=1
                                row.update(parsed=True,eligibleLocalSites=n,productionDay=str(available))
                            finally:
                                path.unlink(missing_ok=True)
                    transfers.append(row);print(json.dumps(row,allow_nan=False),flush=True)
    matched,missing=match(points,observations,coords)
    result=evaluate(matched)
    if not transfers or any(not r.get("parsed") for r in transfers):
        result.pop("scores",None)
        result["status"]="INCOMPLETE_SOURCE_COHORT"
    result.update(source="USA-NPN status and intensity, DOI 10.5066/F78S4N1V",acknowledgment=ACK,
                  sourceReceipts=receipts,transferReceipts=transfers,unmatched=missing,
                  retrospectiveProxy=True,actualHistoricalDeliveryVerified=False,
                  groundSiteDaysByYear={str(y):cohort([p for p in points if p["date"].year==y]) for y in (2024,2025,2026)})
    (a.output/"site-local-benchmark.json").write_text(json.dumps(result,indent=2,allow_nan=False))
    print(json.dumps({k:v for k,v in result.items() if k not in ("sourceReceipts","transferReceipts")},allow_nan=False),flush=True)

if __name__=="__main__":main()
