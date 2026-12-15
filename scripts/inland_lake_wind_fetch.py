"""Research-only direct open-water fetch, not effective fetch, waves or illness risk."""
import json
import math
from pathlib import Path
from shapely.geometry import LineString, Point, shape
from shapely.ops import transform

def projected(geometry):
    p = shape(geometry)
    if p.geom_type != "Polygon" or p.is_empty or not p.is_valid:
        raise ValueError("Unsupported or invalid polygon")
    x0, y0, x1, y1 = p.bounds
    if not (-90.6 <= x0 < x1 <= -82.1 and 41.6 <= y0 < y1 <= 48.4 and x1-x0 <= .9 and y1-y0 <= .9):
        raise ValueError("Outside inland Michigan model envelope")
    lat, lon = (y0+y1)/2, (x0+x1)/2
    k = 111320*math.cos(math.radians(lat))
    def f(x,y,z=None):
        try:
            return ([(v-lon)*k for v in x], [(v-lat)*111320 for v in y])
        except TypeError:
            return ((x-lon)*k,(y-lat)*111320)
    q=transform(f,p)
    if q.area < 10000:
        raise ValueError("Degenerate lake")
    return q

def direct_fetch(polygon, origin, bearing):
    """Meteorological wind-from bearing. Return distance to FIRST land contact.
    Origin must lie on actual shoreline. None means ambiguous/unsupported.
    Exact boundary tangencies are not credited as open water.
    """
    if not math.isfinite(bearing) or not 0 <= bearing <= 360:
        raise ValueError("Invalid wind bearing")
    if polygon.boundary.distance(origin)>1e-5:
        raise ValueError("Origin must lie on shoreline")
    dx,dy=math.sin(math.radians(bearing)), math.cos(math.radians(bearing))
    eps=.05
    probe=Point(origin.x+eps*dx,origin.y+eps*dy)
    if polygon.boundary.distance(probe)<1e-6:
        return None
    if not polygon.contains(probe):
        return 0.0
    x0,y0,x1,y1=polygon.bounds
    limit=math.hypot(x1-x0,y1-y0)+1
    ray=LineString([origin,(origin.x+limit*dx,origin.y+limit*dy)])
    hit=ray.intersection(polygon.boundary)
    def distances(g):
        if g.is_empty: return []
        if g.geom_type=="Point":
            t=(g.x-origin.x)*dx+(g.y-origin.y)*dy
            return [t] if t>eps else []
        if g.geom_type in ("LineString","LinearRing"):
            vals=[(x-origin.x)*dx+(y-origin.y)*dy for x,y in g.coords]
            if min(vals)<=eps<max(vals): return [eps]
            return [v for v in vals if v>eps]
        return [v for part in g.geoms for v in distances(part)]
    candidates=distances(hit)
    if not candidates or min(candidates)<=eps:
        return None
    d=min(candidates)
    # Reject a ray whose first land contact may precede the numerical probe.
    if not polygon.covers(ray.interpolate(min(d*.5,eps))):
        return None
    return d

def sample_lake(geometry, sites=24):
    if not isinstance(sites,int) or not 1<=sites<=48:
        raise ValueError("Bounded sampling required")
    p=projected(geometry)
    perimeter=p.exterior.length
    result=[]
    for i in range(sites):
        pt=p.exterior.interpolate(perimeter*(i+.5)/sites)
        values=[direct_fetch(p,pt,b) for b in range(0,360,45)]
        result.append({"shore_fraction":round((i+.5)/sites,6),"fetch_m":[None if v is None else round(v,1) for v in values]})
    return {"status":"research-candidate","bearings_deg":list(range(0,360,45)),"sites":result,
            "area_m2":round(p.area),"perimeter_m":round(perimeter),"qualified_rays":sum(v is not None for s in result for v in s["fetch_m"]),
            "positive_rays":sum(v is not None and v>0 for s in result for v in s["fetch_m"])}

def main():
    root=Path("build/swimmers-itch-evidence")
    polygons=json.loads((root/"polygons.json").read_text())
    discovery=json.loads((root/"discovery.json").read_text())["discovery"]
    data={k:{"geometry":v["geometry"],"source_id":v["sourceId"],"source_layer":17} for k,v in polygons.items()}
    data.update({k:{"geometry":v["geometry"]["polygon"],"source_id":v["item"]["id"],"source_layer":23} for k,v in discovery.items() if v["ok"]})
    report={"kind":"geometric-direct-fetch-research-only","method":"first shoreline contact, 8 bearings, 24 outer-shore sites, holes included","lakes":{}}
    for name,record in data.items():
        try:
            r=sample_lake(record["geometry"])
        except ValueError as exc:
            r={"status":"unavailable","reason":str(exc)}
        report["lakes"][name]={"source_id":record["source_id"],"source_layer":record["source_layer"],**r}
    (root/"wind-fetch.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps({k:{x:y for x,y in v.items() if x!="sites"} for k,v in report["lakes"].items()},indent=2))
    if not report["lakes"] or any(v["status"]!="research-candidate" or not v["positive_rays"] for v in report["lakes"].values()):
        raise SystemExit(1)

if __name__=="__main__":
    main()
