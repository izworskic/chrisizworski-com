"""Nine non-overlapping standard VIIRS autumn cohorts, forest-masked.
Retrospective characterization only, not a calibrated peak-date backtest.
"""
import argparse
import json
import os
from pathlib import Path
from viirs_transfer import transfer
from viirs_historical_probe import discover
from viirs_extract import anchor_diagnostics
from viirs_forest_mask import PublicCogSource
from viirs_sample_design import candidates, aggregate, GRID_VERSION

def write_json(path,value):
    with path.open("x") as f: json.dump(value,f,indent=2,allow_nan=False)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    token=os.environ.get("EARTHDATA_TOKEN","").strip()
    if not token: raise SystemExit("EARTHDATA_TOKEN unavailable")
    grid=candidates()
    write_json(args.output/"sampling-design.json",{"gridVersion":GRID_VERSION,"sites":grid,"purpose":"exploratory regional forest sampling; not region polygons"})
    results=[]; masks={}
    with PublicCogSource() as source:
        for year in (2024,2025,2026):
            for doy in (257,273,289):
                diagnostics=[]; receipts=[]
                for hit in discover("VJ113A1",year,doy):
                    row={"year":year,"doy":doy,**hit}
                    if hit["status"]=="LISTED":
                        path=args.output/hit["filename"]
                        row["transfer"]=transfer(hit["url"],path,token)
                        if row["transfer"]["status"]=="BYTES_RETRIEVED":
                            try:
                                data=anchor_diagnostics(path,source,anchors=grid,require_full_window=True)
                                if data["sha256"]!=row["transfer"]["sha256"]: raise ValueError("checksum mismatch")
                                for site in data["rows"]:
                                    if "mask" not in site: continue
                                    key=site["regionId"]
                                    identity=(site["mask"]["forestFractionSha256"],site["mask"]["sourceWindowSha256"],site["mask"]["sourceEtag"])
                                    if key in masks and masks[key]!=identity:
                                        raise ValueError("mask changed between cohorts")
                                    masks[key]=identity
                                write_json(args.output/(path.name+".forest-grid.json"),data)
                                diagnostics.append(data)
                                row["diagnosticStatus"]="PARSED"
                            except Exception as exc:
                                row["diagnosticStatus"]="SCHEMA_OR_MASK_UNQUALIFIED"
                                row["errorType"]=type(exc).__name__
                            finally:
                                path.unlink(missing_ok=True)
                    receipts.append(row)
                    print(json.dumps(row,allow_nan=False),flush=True)
                result={"year":year,"doy":doy,"receipts":receipts,"status":"INCOMPLETE"}
                if len(diagnostics)==2:
                    result.update({"status":"DIAGNOSTIC_ONLY","cohort":aggregate(diagnostics)})
                results.append(result)
                write_json(args.output/f"cohort-{year}-{doy}.json",result)
                print(json.dumps({"year":year,"doy":doy,"status":result["status"],"regions":result.get("cohort",{}).get("regions",[])},allow_nan=False),flush=True)
    summary={"schema":"viirs-standard-autumn-pilot-v1","cohorts":results,
             "qualifiedCohorts":sum(r["status"]=="DIAGNOSTIC_ONLY" for r in results),
             "backtestComplete":False,"forecastEligible":False}
    write_json(args.output/"historical-grid-summary.json",summary)
    print(json.dumps({"qualifiedCohorts":summary["qualifiedCohorts"],"expectedCohorts":9,"backtestComplete":False}),flush=True)
    if summary["qualifiedCohorts"]!=9: raise SystemExit(2)

if __name__=="__main__": main()
