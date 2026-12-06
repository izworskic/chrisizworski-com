"""Predeclared multi-site pilot for regional VIIRS forest sampling.

Not authoritative geographic region polygons. Candidate sites are fixed
before inspecting autumn NDVI. Neither the thresholds nor the diagnostic
regional estimates are production-qualified.
"""
import math
from viirs_extract import ANCHORS

GRID_VERSION="regional-forest-belt-grid-20km-v2"
# Deliberately chosen geographic research centers, not park coordinates.
# Wider search footprints target Manistee, Gladwin/Clare, Allegan/Barry,
# and Waterloo/Irish Hills/Oakland forest landscapes. No NDVI-based site selection.
FOREST_BELT_CENTERS={"nwl":(44.25,-85.95),"cen":(43.80,-84.65),
                     "swl":(42.65,-85.75),"sel":(42.50,-83.95)}
FOREST_THRESHOLD=.8
MIN_FOREST_PER_SITE=20
MIN_VALID_PER_SITE=20
MIN_SITE_VALID_FRACTION=.2
MIN_REGION_SITES=3
MIN_REGION_FOREST=100

def candidates():
    result={}
    for region,(lat,lon) in ANCHORS.items():
        if region in FOREST_BELT_CENTERS:
            lat,lon=FOREST_BELT_CENTERS[region]
            offsets=range(-2,3)
        else:
            offsets=range(-1,2)
        for north in offsets:
            for east in offsets:
                # Approximate 20 km offsets in geographic coordinates. Each
                # sample is a complete 21x21 native pixel footprint (~9.73 km).
                # These are exploratory sites, not claimed visitor locations.
                sample=f"{region}:n{north:+d}:e{east:+d}"
                result[sample]=(lat+north*20/111.195,lon+east*20/(111.195*math.cos(math.radians(lat))))
    return result

def aggregate(granules):
    """Require both tiles and stable geometry; summarize each site once."""
    if len(granules)!=2 or {g["tile"] for g in granules}!={"h11v04","h12v04"}:
        raise ValueError("two exact Michigan tiles required")
    for key in ("product","platform","windowStart","windowEnd"):
        if len({g[key] for g in granules})!=1: raise ValueError("mixed granule cohort")
    if any(g.get("forestMaskStatus")!="EXPLORATORY_ALIGNED" for g in granules):
        raise ValueError("forest mask absent")
    expected=candidates()
    by_site={s:[] for s in expected}
    for g in granules:
        row_ids=[r["regionId"] for r in g["rows"]]
        if len(row_ids)!=len(expected) or set(row_ids)!=set(expected):
            raise ValueError("incomplete or duplicate candidate ledger")
        for row in g["rows"]:
            site=row["regionId"]
            if site not in by_site: raise ValueError("unexpected site")
            if row["status"] not in {"OUTSIDE_TILE","CLIPPED_TILE_EDGE"}:
                by_site[site].append(row)
    regions=[]
    for region in ANCHORS:
        ids=[s for s in expected if s.startswith(region+":")]
        eligible=[]; usable=[]; missing=[]
        for s in ids:
            rows=by_site[s]
            if len(rows)>1: raise ValueError("duplicate site in tile cohort")
            if not rows: missing.append(s); continue
            row=rows[0]
            mask=row.get("mask",{})
            if mask.get("destinationShape")!=[21,21] or len(mask.get("forestFractionSha256",""))!=64:
                raise ValueError("unqualified site mask receipt")
            n=row["forestPixels"]; valid=row["validPixels"]
            if not 0<=valid<=n<=441 or row["samplePixels"]!=441:
                raise ValueError("invalid site counts")
            if n<MIN_FOREST_PER_SITE: continue
            eligible.append(row)
            if valid>=MIN_VALID_PER_SITE and valid/n>=MIN_SITE_VALID_FRACTION:
                if row["meanNdvi"] is None or not -1<=row["meanNdvi"]<=1:
                    raise ValueError("invalid NDVI")
                usable.append(row)
        forest=sum(s["forestPixels"] for s in eligible)
        design_ok=len(eligible)>=MIN_REGION_SITES and forest>=MIN_REGION_FOREST
        evidence_ok=design_ok and len(usable)>=MIN_REGION_SITES
        regions.append({"regionId":region,"candidateSites":len(ids),"maskedSites":len(ids)-len(missing),
                        "eligibleForestSites":len(eligible),"forestPixels":forest,
                        "usableSites":len(usable),"validPixels":sum(s["validPixels"] for s in usable),
                        "status":"DIAGNOSTIC_ONLY" if evidence_ok else "INSUFFICIENT_COVERAGE",
                        "siteMeanNdvi":sum(s["meanNdvi"] for s in usable)/len(usable) if evidence_ok else None,
                        "missingSites":missing,
                        "eligibleSiteIds":[s["regionId"] for s in eligible],
                        "usableSiteIds":[s["regionId"] for s in usable]})
    return {"schema":"viirs-regional-forest-grid-diagnostic-v1","gridVersion":GRID_VERSION,
            "product":granules[0]["product"],"platform":granules[0]["platform"],
            "windowStart":granules[0]["windowStart"],"windowEnd":granules[0]["windowEnd"],
            "latestProductionTime":max(g["productionTime"] for g in granules),
            "granuleSha256":[g["sha256"] for g in granules],
            "forestThreshold":FOREST_THRESHOLD,"forecastEligible":False,"regions":regions}
