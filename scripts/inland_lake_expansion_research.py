"""Bounded source feasibility research. Never a production swim/safety/temperature feed."""
import csv
import datetime as dt
import io
import json
import math
from pathlib import Path
import urllib.parse
import urllib.request
from shapely.geometry import Point, shape
from shapely.ops import transform

ROOT=Path("build/swimmers-itch-evidence")
EGLE="https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/AUID2024OpenData/MapServer/0/query"
WQP="https://waterqualitydata.us/data/Station/search"
RTMA="https://nomads.ncep.noaa.gov/cgi-bin/filter_rtma2p5.pl"
UA="InlandLakeSourceResearch/1.0 (+https://chrisizworski.com/michigan-swimmers-itch/)"
def query(base,params):
    return base+"?"+urllib.parse.urlencode(params)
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
             "islands":len(g.interiors),"water_reference":[g.representative_point().x,g.representative_point().y]}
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

def station_url(p,now):
    return query(WQP,{"bBox":",".join(str(v) for v in p.bounds),"siteType":"Lake, Reservoir, Impoundment",
                      "characteristicName":"Temperature, water","startDateLo":(now-dt.timedelta(days=120)).strftime("%m-%d-%Y"),
                      "mimeType":"csv","zip":"no"})
def station_candidates(text,p):
    reader=csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    required={"MonitoringLocationIdentifier","MonitoringLocationName","MonitoringLocationTypeName","LatitudeMeasure","LongitudeMeasure","HorizontalCoordinateReferenceSystemDatumName"}
    if not required.issubset(reader.fieldnames or []) or len(set(reader.fieldnames))!=len(reader.fieldnames):
        raise ValueError("Unrecognized station schema")
    out=[];seen=set()
    for i,r in enumerate(reader):
        if i>=500: raise ValueError("Station response exceeds research record limit")
        if r["MonitoringLocationTypeName"]!="Lake, Reservoir, Impoundment": continue
        if r["HorizontalCoordinateReferenceSystemDatumName"] not in ("WGS84","WGS 84","NAD83","NAD 83"): continue
        try: x,y=float(r["LongitudeMeasure"]),float(r["LatitudeMeasure"])
        except (TypeError,ValueError): continue
        if not all(map(math.isfinite,(x,y))) or not p.contains(Point(x,y)): continue
        site=r["MonitoringLocationIdentifier"]
        if not site or len(site)>150 or site in seen: continue
        seen.add(site);out.append({"id":site,"name":r["MonitoringLocationName"],"coordinates":[x,y],"temperature_status":"sample not validated"})
    return out

def rtma_url(cycle):
    return query(RTMA,{"file":cycle.strftime("rtma2p5.t%Hz.2dvaranl_ndfd.grb2_wexp"),
                       "dir":cycle.strftime("/rtma2p5.%Y%m%d"),"var_WIND":"on","var_WDIR":"on",
                       "lev_10_m_above_ground":"on","subregion":"","leftlon":-91,"rightlon":-82,"toplat":49,"bottomlat":41})
def grid_contract(tags,cycle):
    try: stamp=int(tags["GRIB_VALID_TIME"].split()[0])
    except (KeyError,ValueError,IndexError): return False
    return stamp==int(cycle.timestamp()) and tags.get("GRIB_ELEMENT") in ("WIND","WDIR") and tags.get("GRIB_SHORT_NAME")=="10-HTGL"
def grid_probe(cycle,points):
    import rasterio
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
            if any(v is __import__("numpy").ma.masked or not math.isfinite(float(v)) for v in raw): continue
            vals={t["GRIB_ELEMENT"]:float(v) for t,v in zip(tags,raw)}
            # Record native values and units for review; do not normalize without verifying metadata.
            values.append({"lake":name,"grid_index":[row,col],"native":vals})
        return {"status":"one-cycle-analysis-candidate","valid_at":cycle.isoformat(),"bytes":len(b),"shape":[ds.height,ds.width],
                "variables":[{k:t.get(k) for k in ["GRIB_ELEMENT","GRIB_UNIT","GRIB_SHORT_NAME","GRIB_VALID_TIME","GRIB_REF_TIME"]} for t in tags],"samples":values}

def attempt(fn):
    try: return {"ok":True,"result":fn()}
    except Exception as exc: return {"ok":False,"reason":str(exc)[:300]}

def main():
    now=dt.datetime.now(dt.timezone.utc);cycle=(now-dt.timedelta(hours=3)).replace(minute=0,second=0,microsecond=0)
    curated=json.loads((ROOT/"polygons.json").read_text())
    found=json.loads((ROOT/"discovery.json").read_text())["discovery"]
    geoms={k:v["geometry"] for k,v in curated.items()}
    geoms.update({k:v["geometry"]["polygon"] for k,v in found.items() if v["ok"]})
    report={"kind":"research-only","checked_at":now.isoformat(),"lakes":{}}
    points={}
    # Five acquired lakes, one regional weather request, no retries or per-visitor reads.
    for name,g in list(geoms.items())[:5]:
        p,_=polygon_parts(g);pt=p.representative_point();points[name]=(pt.x,pt.y)
        report["lakes"][name]={"geometry":component_report(g),
            "beaches":attempt(lambda:beach_candidates(json.loads(download(beach_url(p))),p)),
            "wqp_stations":attempt(lambda:station_candidates(download(station_url(p,now)).decode("utf-8-sig"),p))}
    report["rtma"]=attempt(lambda:grid_probe(cycle,points))
    (ROOT/"expansion-research.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))

if __name__=="__main__":
    main()
