"""Bounded source feasibility research. Never a production swim/safety/temperature feed."""
import csv
import argparse
import datetime as dt
import io
import json
import math
import time
import re
from pathlib import Path
from collections import Counter
import urllib.parse
import urllib.request
from shapely.geometry import Point, shape
from shapely.ops import transform

ROOT=Path("build/swimmers-itch-evidence")
EGLE="https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/AUID2024OpenData/MapServer/0/query"
WQP="https://waterqualitydata.us/data/Station/search"
WQX3="https://waterqualitydata.us/wqx3/Station/search"
LAKE_SITE_TYPES=("Lake, Reservoir, Impoundment","Lake")
DNR="https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/DNRRecreationSearchPointsOPENDATA/FeatureServer/0/query"
GIS="https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/23/query"
RTMA="https://nomads.ncep.noaa.gov/cgi-bin/filter_rtma2p5.pl"
UA="InlandLakeSourceResearch/1.0 (+https://chrisizworski.com/michigan-swimmers-itch/)"
def query(base,params):
    return base+"?"+urllib.parse.urlencode(params,doseq=True)
def download(url,limit=2_000_000):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":UA}),timeout=20) as r:
        b=r.read(limit+1)
    if len(b)>limit: raise ValueError("Response exceeds research byte limit")
    return b

def polygon_parts(geometry):
    p=shape(geometry)
    if p.geom_type not in ("Polygon","MultiPolygon") or p.is_empty or not p.is_valid:
        raise ValueError("Invalid lake geometry")
    x0,y0,x1,y1=p.bounds
    if not (-90.6<=x0<x1<=-82.1 and 41.6<=y0<y1<=48.4 and x1-x0<=.9 and y1-y0<=.9):
        raise ValueError("Outside bounded inland Michigan model")
    parts=[p] if p.geom_type=="Polygon" else list(p.geoms)
    if len(parts)>40 or sum(len(r.coords) for g in parts for r in [g.exterior,*g.interiors])>50000:
        raise ValueError("Geometry budget exceeded")
    return p,parts

def meters(p):
    x0,y0,x1,y1=p.bounds
    lat=(y0+y1)/2;lon=(x0+x1)/2;k=111320*math.cos(math.radians(lat))
    def proj(x,y,z=None):
        try: return ([(v-lon)*k for v in x],[(v-lat)*111320 for v in y])
        except TypeError: return ((x-lon)*k,(y-lat)*111320)
    return lambda g:transform(proj,g)

def component_report(geometry):
    p,parts=polygon_parts(geometry);project=meters(p)
    return [{"component":i+1,"area_m2":round(project(g).area),"outer_perimeter_m":round(project(g.exterior).length),
             "islands":len(g.interiors),"water_reference":[g.representative_point().x,g.representative_point().y],
             "comparison_area_eligible":project(g).area>=10000}
            for i,g in enumerate(parts)]

def beach_url(p):
    x0,y0,x1,y1=p.bounds
    return query(EGLE,{"where":"1=1","geometry":f"{x0-.02},{y0-.02},{x1+.02},{y1+.02}","geometryType":"esriGeometryEnvelope",
                       "inSR":"4326","outSR":"4326","spatialRel":"esriSpatialRelIntersects","resultRecordCount":100,
                       "outFields":"OBJECTID,AUID,WaterbodyName,Description,BeachGuardLink","returnGeometry":"true","f":"geojson"})
def beach_candidates(payload,p):
    if payload.get("type")!="FeatureCollection" or payload.get("exceededTransferLimit") or not isinstance(payload.get("features"),list) or len(payload["features"])>=100:
        raise ValueError("Incomplete or invalid beach response")
    project=meters(p); shore=project(p.boundary); out=[]
    for f in payload["features"]:
        a=f.get("properties",{});g=f.get("geometry") or {}
        if g.get("type")!="Point" or not isinstance(g.get("coordinates"),list) or len(g["coordinates"])!=2: continue
        x,y=g["coordinates"]
        if not all(isinstance(v,(int,float)) and math.isfinite(v) for v in (x,y)): continue
        distance=shore.distance(project(Point(x,y)))
        if distance>1000: continue
        if not isinstance(a.get("OBJECTID"),int) or not str(a.get("WaterbodyName") or "").strip(): continue
        out.append({"id":a["OBJECTID"],"waterbody":a["WaterbodyName"],"description":a.get("Description"),
                    "shore_distance_m":round(distance),"coordinates":[x,y],"access":"not verified",
                    "official_directory":"https://mienviro.michigan.gov/nsite/beach/map/results"})
    return out

def station_url(p,now,days=120,version="legacy"):
    if version not in ("legacy","wqx3"):raise ValueError("Unsupported station API version")
    if days not in (120,1095): raise ValueError("Unsupported discovery window")
    return query(WQP if version=="legacy" else WQX3,{"bBox":",".join(str(v) for v in p.bounds),"siteType":LAKE_SITE_TYPES,
                      "characteristicName":"Temperature, water","startDateLo":(now-dt.timedelta(days=days)).strftime("%m-%d-%Y"),
                      "mimeType":"csv","zip":"no"})
def station_candidates(text,p):
    reader=csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    required={"MonitoringLocationIdentifier","MonitoringLocationName","MonitoringLocationTypeName","LatitudeMeasure","LongitudeMeasure","HorizontalCoordinateReferenceSystemDatumName"}
    if not required.issubset(reader.fieldnames or []) or len(set(reader.fieldnames))!=len(reader.fieldnames):
        raise ValueError("Unrecognized station schema")
    out=[];seen=set()
    for i,r in enumerate(reader):
        if i>=500: raise ValueError("Station response exceeds research record limit")
        if r["MonitoringLocationTypeName"] not in LAKE_SITE_TYPES: continue
        if r["HorizontalCoordinateReferenceSystemDatumName"] not in ("WGS84","WGS 84","NAD83","NAD 83"): continue
        try: x,y=float(r["LongitudeMeasure"]),float(r["LatitudeMeasure"])
        except (TypeError,ValueError): continue
        if not all(map(math.isfinite,(x,y))) or not p.contains(Point(x,y)): continue
        site=r["MonitoringLocationIdentifier"]
        if not site or len(site)>150 or site in seen: continue
        seen.add(site);out.append({"id":site,"name":r["MonitoringLocationName"],"coordinates":[x,y],"temperature_status":"sample not validated"})
    return out

def dnr_url(p):
    x0,y0,x1,y1=p.bounds
    # Inventory the bounded area before filtering; source tag conventions may differ.
    return query(DNR,{"where":"1=1","geometry":f"{x0-.03},{y0-.03},{x1+.03},{y1+.03}",
                      "geometryType":"esriGeometryEnvelope","inSR":"4326","outSR":"4326",
                      "spatialRel":"esriSpatialRelIntersects","resultRecordCount":100,
                      "outFields":"OBJECTID,ID,Title,ActivitiesTags,LocationTypeTags,PageURL","returnGeometry":"true","f":"geojson"})

def dnr_candidates(payload,p,beaches):
    if payload.get("type")!="FeatureCollection" or payload.get("exceededTransferLimit") or not isinstance(payload.get("features"),list) or len(payload["features"])>=100:
        raise ValueError("Incomplete recreation search response")
    project=meters(p);shore=project(p.boundary);out=[]
    def tokens(v):return set(re.findall(r"[a-z0-9]+",str(v).lower()))
    for f in payload["features"]:
        a=f.get("properties",{});g=f.get("geometry") or {}
        if g.get("type")!="Point" or not isinstance(g.get("coordinates"),list) or len(g["coordinates"])!=2:continue
        x,y=g["coordinates"]
        if not all(isinstance(v,(int,float)) and math.isfinite(v) for v in (x,y)):continue
        tags={t.strip().lower() for t in re.split(r"[,;|]",str(a.get("ActivitiesTags") or ""))}
        types={t.strip().lower() for t in re.split(r"[,;|]",str(a.get("LocationTypeTags") or ""))}
        if "swimming" not in tags or "state park" not in types:continue
        title=a.get("Title")
        if not isinstance(title,str) or not title.strip() or not isinstance(a.get("OBJECTID"),int):continue
        url=urllib.parse.urljoin("https://www.michigan.gov",str(a.get("PageURL") or ""))
        u=urllib.parse.urlparse(url)
        if u.scheme!="https" or u.netloc not in ("www.michigan.gov","michigan.gov") or not re.fullmatch(r"/recsearch/(?:parks|data/locations/parks)/[a-z0-9-]+/?",u.path.lower()) or u.query or u.fragment:continue
        distance=shore.distance(project(Point(x,y)))
        if distance>2000:continue
        # Park pin is NOT a beach point. Require name corroboration from EGLE, not just proximity.
        name=tokens(title)-{"lake","state","park","beach","recreation","area"}
        matches=[b["id"] for b in beaches if name and name.issubset(tokens(b["waterbody"]+" "+str(b.get("description") or "")))]
        if not matches:continue
        out.append({"id":a["OBJECTID"],"title":title,"park_url":url,"swimming_tag":True,
                    "park_point_distance_m":round(distance),"egle_name_candidates":matches,
                    "status":"park-level swimming listing; beach location and current access not verified"})
    return out

def dnr_inventory(payload,p,beaches):
    accepted=dnr_candidates(payload,p,beaches)
    records=payload["features"]
    return {"returned":len(records),"qualifying":accepted,
            "source_tag_examples":[{k:f.get("properties",{}).get(k) for k in ("OBJECTID","Title","ActivitiesTags","LocationTypeTags","PageURL")} for f in records[:12]]}

def station_inventory_url(p):
    return query(WQP,{"bBox":",".join(str(v) for v in p.bounds),"mimeType":"csv","zip":"no"})

def station_inventory(text,p):
    # Broad metadata inventory, not a claim that these sites measured temperature.
    rows=csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    fields={"MonitoringLocationIdentifier","MonitoringLocationName","MonitoringLocationTypeName","LatitudeMeasure","LongitudeMeasure","HorizontalCoordinateReferenceSystemDatumName"}
    if not fields.issubset(rows.fieldnames or []) or len(set(rows.fieldnames))!=len(rows.fieldnames):
        raise ValueError("Unrecognized station inventory schema")
    types=Counter();datums=Counter();n=0;inside=0
    for row in rows:
        n+=1
        if n>500:raise ValueError("Station inventory exceeds record limit")
        types[str(row.get("MonitoringLocationTypeName"))]+=1
        datums[str(row.get("HorizontalCoordinateReferenceSystemDatumName"))]+=1
        try:x,y=float(row["LongitudeMeasure"]),float(row["LatitudeMeasure"])
        except (TypeError,ValueError):continue
        if all(map(math.isfinite,(x,y))) and p.contains(Point(x,y)):inside+=1
    return {"returned":n,"coordinate_inside_count":inside,"reported_types":dict(types),"reported_datums":dict(datums),
            "status":"metadata inventory only; not temperature evidence"}

def coverage_for_lake(cycles,name,checked_at):
    if len(cycles)!=24:raise ValueError("Expected 24 consecutive requested hours")
    times=[dt.datetime.fromisoformat(c["requested_at"]) for c in cycles]
    if any(t.tzinfo is None for t in times) or any(a-b!=dt.timedelta(hours=1) for a,b in zip(times,times[1:])):
        raise ValueError("Nonconsecutive requested hours")
    present=[]
    for c,t in zip(cycles,times):
        result=c.get("result",{})
        matches=[v for v in result.get("samples",[]) if v.get("lake")==name]
        present.append(bool(c.get("ok") and result.get("valid_at")==t.isoformat() and len(matches)==1))
    valid=sum(present);gap=0;longest=0
    for flag in present:
        gap=0 if flag else gap+1
        longest=max(longest,gap)
    latest=next((t for t,flag in zip(times,present) if flag),None)
    age=(checked_at-latest).total_seconds()/3600 if latest else None
    return {"valid_hours":valid,"max_missing_run":longest,"latest_valid_at":latest.isoformat() if latest else None,
            "latest_age_hours":round(age,3) if age is not None else None,
            "coverage_only_qualified":valid>=18 and longest<=3 and age is not None and 0<=age<=2,
            "status":"coverage research only; not validated as local wind"}

def catalog_geometry_probe():
    u=query(GIS,{"where":"ACRES_GIS >= 10 AND ACRES_GIS <= 100","outFields":"OBJECTID,NAME,LAKE_NAME,COUNTY,ACRES_GIS",
                 "orderByFields":"OBJECTID ASC","returnGeometry":"true","outSR":"4326","resultRecordCount":15,"f":"geojson"})
    data=json.loads(download(u,4_000_000))
    if data.get("type")!="FeatureCollection" or not isinstance(data.get("features"),list) or len(data["features"])>15:
        raise ValueError("Unexpected catalog sample")
    results=[]
    for f in data["features"]:
        a=f.get("properties",{});g=f.get("geometry") or {}
        result=attempt(lambda:component_report(g))
        results.append({"id":a.get("OBJECTID"),"name":a.get("LAKE_NAME") or a.get("NAME"),"acres":a.get("ACRES_GIS"),
                        "geometry_type":g.get("type"),"components":result})
    return {"sample_kind":"first 15 eligible records by ID; nonrepresentative","records":results,
            "multipart_count":sum(r["geometry_type"]=="MultiPolygon" for r in results)}

def rtma_url(cycle):
    return query(RTMA,{"file":cycle.strftime("rtma2p5.t%Hz.2dvaranl_ndfd.grb2_wexp"),
                       "dir":cycle.strftime("/rtma2p5.%Y%m%d"),"var_WIND":"on","var_WDIR":"on",
                       "lev_10_m_above_ground":"on","subregion":"","leftlon":-91,"rightlon":-82,"toplat":49,"bottomlat":41})
def grid_contract(tags,cycle):
    try: stamp=int(tags["GRIB_VALID_TIME"].split()[0])
    except (KeyError,ValueError,IndexError): return False
    return stamp==int(cycle.timestamp()) and tags.get("GRIB_SHORT_NAME")=="10-HTGL" and {"WIND":"[m/s]","WDIR":"[deg true]"}.get(tags.get("GRIB_ELEMENT"))==tags.get("GRIB_UNIT") and tags.get("GRIB_ELEMENT") in ("WIND","WDIR")
def grid_probe(cycle,points):
    import rasterio
    import numpy as np
    from rasterio.io import MemoryFile
    from rasterio.warp import transform as reproject
    b=download(rtma_url(cycle),8_000_000)
    if not b.startswith(b"GRIB"): raise ValueError("Not a GRIB file")
    with MemoryFile(b) as mem,mem.open() as ds:
        if ds.driver!="GRIB" or ds.count!=2 or ds.crs is None or ds.width*ds.height>1_000_000: raise ValueError("Unexpected regional GRIB contract")
        tags=[ds.tags(i) for i in range(1,3)]
        if not all(grid_contract(t,cycle) for t in tags) or {t["GRIB_ELEMENT"] for t in tags}!={"WIND","WDIR"}:
            raise ValueError("Wind variable, level or valid time mismatch")
        values=[]
        for name,(lon,lat) in points.items():
            xs,ys=reproject("EPSG:4326",ds.crs,[lon],[lat])
            row,col=ds.index(xs[0],ys[0])
            if not (0<=row<ds.height and 0<=col<ds.width): continue
            raw=next(ds.sample([(xs[0],ys[0])],masked=True))
            if np.ma.getmaskarray(raw).any() or not np.isfinite(raw).all(): continue
            vals={t["GRIB_ELEMENT"]:float(v) for t,v in zip(tags,raw)}
            if not (0<=vals["WIND"]<=50 and 0<=vals["WDIR"]<=360):continue
            values.append({"lake":name,"grid_index":[row,col],"native":vals,"mph":round(vals["WIND"]*2.236936,2),"from_deg":vals["WDIR"]%360 if vals["WIND"]>.22352 else None})
        return {"status":"one-cycle-analysis-candidate","valid_at":cycle.isoformat(),"bytes":len(b),"shape":[ds.height,ds.width],
                "variables":[{k:t.get(k) for k in ["GRIB_ELEMENT","GRIB_UNIT","GRIB_SHORT_NAME","GRIB_VALID_TIME","GRIB_REF_TIME"]} for t in tags],"samples":values}

def attempt(fn):
    try: return {"ok":True,"result":fn()}
    except Exception as exc: return {"ok":False,"reason":str(exc)[:300]}

def main():
    parser=argparse.ArgumentParser(description="Bounded research-only source probes")
    parser.add_argument("--hours",type=int,choices=(4,24),default=4)
    args=parser.parse_args()
    now=dt.datetime.now(dt.timezone.utc);cycle=(now-dt.timedelta(hours=1)).replace(minute=0,second=0,microsecond=0)
    curated=json.loads((ROOT/"polygons.json").read_text())
    found=json.loads((ROOT/"discovery.json").read_text())["discovery"]
    geoms={k:v["geometry"] for k,v in curated.items()}
    geoms.update({k:v["geometry"]["polygon"] for k,v in found.items() if v["ok"]})
    report={"kind":"research-only","checked_at":now.isoformat(),"lakes":{}}
    points={}
    # Five acquired lakes; four-hour PR smoke or explicit 24-hour research, never per-visitor reads.
    for name,g in list(geoms.items())[:5]:
        p,_=polygon_parts(g);pt=p.representative_point();points[name]=(pt.x,pt.y)
        beaches=attempt(lambda:beach_candidates(json.loads(download(beach_url(p))),p))
        report["lakes"][name]={"geometry":component_report(g),"beaches":beaches,
            "dnr_swimming":attempt(lambda:dnr_inventory(json.loads(download(dnr_url(p))),p,beaches.get("result",[]))),
            "wqp_metadata_inventory":attempt(lambda:station_inventory(download(station_inventory_url(p)).decode("utf-8-sig"),p)),
            "wqp_stations":attempt(lambda:station_candidates(download(station_url(p,now)).decode("utf-8-sig"),p)),
            "wqp_historical_stations":attempt(lambda:station_candidates(download(station_url(p,now,1095)).decode("utf-8-sig"),p)),
            "wqx3_historical_stations":attempt(lambda:station_candidates(download(station_url(p,now,1095,"wqx3")).decode("utf-8-sig"),p))}
    report["catalog_geometry_sample"]=attempt(catalog_geometry_probe)
    cycles=[]
    for i in range(args.hours):
        if i:time.sleep(10)
        stamp=cycle-dt.timedelta(hours=i)
        cycles.append({"requested_at":stamp.isoformat(),**attempt(lambda:grid_probe(stamp,points))})
    report["rtma"]=cycles[0]
    checked=dt.datetime.now(dt.timezone.utc)
    report["rtma_window"]={"status":f"research-only {args.hours} consecutive requested cycles","cycles":cycles,
                            "successful_cycles":sum(c["ok"] for c in cycles),
                            "downloaded_bytes":sum(c.get("result",{}).get("bytes",0) for c in cycles),
                            "checked_at":checked.isoformat(),
                            "coverage_by_lake":{k:coverage_for_lake(cycles,k,checked) if args.hours==24 else {"valid_hours":sum(any(v.get("lake")==k for v in c.get("result",{}).get("samples",[])) for c in cycles),"coverage_only_qualified":False,"status":"four-hour smoke; full-day coverage not evaluated"} for k in points}}
    (ROOT/"expansion-research.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))

if __name__=="__main__":
    main()
