"""Research-only Landsat basin skin-temperature extraction; never a beach reading.
Run against source-verified polygons. No production service, credentials or paid AWS path.
"""
import argparse
import datetime as dt
import json
import math
import os
from pathlib import Path
import urllib.parse
import urllib.request

STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
SIGN = "https://planetarycomputer.microsoft.com/api/sas/v1/sign"
UA = "InlandLakeTemperatureResearch/1.0 (+https://chrisizworski.com/michigan-swimmers-itch/)"

def read_json(url, data=None):
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data else None,
                                 headers={"User-Agent": UA, "Content-Type": "application/json", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as response:
        body = response.read(5_000_001)
    if len(body) > 5_000_000:
        raise ValueError("oversize metadata response")
    return json.loads(body)

def signed_asset(asset):
    href = asset.get("href", "")
    u = urllib.parse.urlparse(href)
    if u.scheme != "https" or not (u.hostname or "").endswith(".blob.core.windows.net") or u.username or u.password:
        raise ValueError("unexpected asset host")
    result = read_json(SIGN + "?" + urllib.parse.urlencode({"href": href}))["href"]
    v = urllib.parse.urlparse(result)
    if (v.scheme, v.netloc, v.path) != (u.scheme, u.netloc, u.path):
        raise ValueError("unexpected signed asset")
    return result

def scene_candidates(geometry, end):
    from shapely.geometry import shape
    polygon = shape(geometry)
    if polygon.geom_type != "Polygon" or not polygon.is_valid or polygon.is_empty:
        raise ValueError("invalid lake polygon")
    if not (-180 <= polygon.bounds[0] < polygon.bounds[2] <= 180 and -90 <= polygon.bounds[1] < polygon.bounds[3] <= 90):
        raise ValueError("invalid coordinates")
    if polygon.bounds[2]-polygon.bounds[0] > 2 or polygon.bounds[3]-polygon.bounds[1] > 2:
        raise ValueError("excessive lake extent")
    start = end - dt.timedelta(days=45)
    body = {"collections": ["landsat-c2-l2"], "bbox": list(polygon.bounds),
            "datetime": start.isoformat()+"/"+end.isoformat(), "limit": 30,
            "sortby": [{"field":"properties.datetime","direction":"desc"}]}
    result = read_json(STAC, body)
    if result.get("type") != "FeatureCollection" or not isinstance(result.get("features"), list):
        raise ValueError("unknown STAC contract")
    scenes = []
    for item in result["features"]:
        p = item.get("properties", {})
        if p.get("platform") not in ("landsat-8","landsat-9"):
            continue
        assets = item.get("assets", {})
        if not all(k in assets for k in ("lwir11","qa_pixel","qa")):
            continue
        try:
            stamp = dt.datetime.fromisoformat(p["datetime"].replace("Z","+00:00"))
            footprint = shape(item["geometry"])
            if start <= stamp <= end and footprint.covers(polygon):
                scenes.append((stamp,item))
        except (KeyError, TypeError, ValueError):
            continue
    return polygon, sorted(scenes,key=lambda x:x[0],reverse=True)

def summarize(raw, pixel_qa, temp_qa, interior):
    import numpy as np
    # Landsat 8/9 QA_PIXEL bits 0-5: fill, dilated cloud, cirrus, cloud,
    # cloud shadow, snow. Bit 7: water. ST_QA units 0.01 K.
    # Keep geometric coverage independent of nodata in any aligned raster.
    arrays = (raw, pixel_qa, temp_qa)
    available = np.logical_and.reduce([~np.ma.getmaskarray(a) for a in arrays])
    raw, pixel_qa, temp_qa = (np.ma.getdata(a) for a in arrays)
    celsius = raw.astype("float64")*0.00341802+149.0-273.15
    valid = (interior & available & (raw > 0) & ((pixel_qa & 63) == 0)
             & ((pixel_qa & 128) != 0) & (temp_qa >= 0) & (temp_qa <= 250)
             & (celsius >= 0) & (celsius <= 40))
    count, total = int(valid.sum()), int(interior.sum())
    if total == 0 or count < 30 or count/total < .35:
        return {"status":"insufficient-clear-water", "valid_pixels":count,"interior_pixels":total}
    values = celsius[valid]
    return {"status":"candidate", "median_f":round(float(np.median(values))*1.8+32,1),
            "p10_f":round(float(np.percentile(values,10))*1.8+32,1),
            "p90_f":round(float(np.percentile(values,90))*1.8+32,1),
            "valid_pixels":count,"interior_pixels":total,"clear_fraction":round(count/total,3)}

def extract(polygon, item):
    import rasterio
    from rasterio.features import geometry_mask
    from rasterio.windows import from_bounds, Window
    from rasterio.warp import transform_geom
    from shapely.geometry import mapping, shape
    from contextlib import ExitStack
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                      GDAL_HTTP_TIMEOUT="15", GDAL_HTTP_MAX_RETRY="0"), ExitStack() as stack:
        ds = [stack.enter_context(rasterio.open(signed_asset(item["assets"][k]))) for k in ("lwir11","qa_pixel","qa")]
        ref = ds[0]
        if not ref.crs or not ref.crs.is_projected or ref.crs.linear_units.lower() not in ("metre","meter","m"):
            raise ValueError("unexpected projection")
        if any(d.crs!=ref.crs or d.transform!=ref.transform or d.shape!=ref.shape for d in ds[1:]):
            raise ValueError("misaligned quality grids")
        if any(abs(v-30)>1 for v in ref.res):
            raise ValueError("unexpected pixel spacing")
        interior = shape(transform_geom("EPSG:4326",ref.crs,mapping(polygon))).buffer(-180)
        if interior.is_empty:
            return {"status":"no-interior-after-shore-buffer"}
        win = from_bounds(*interior.bounds, transform=ref.transform)
        x,y = math.floor(win.col_off),math.floor(win.row_off)
        w,h = math.ceil(win.col_off+win.width)-x,math.ceil(win.row_off+win.height)-y
        if min(x,y)<0 or w*h>1_500_000 or x+w>ref.width or y+h>ref.height:
            return {"status":"scene-window-outside-budget"}
        win=Window(x,y,w,h)
        mask=geometry_mask([mapping(interior)],out_shape=(h,w),transform=ref.window_transform(win),invert=True)
        arrays=[d.read(1,window=win,masked=True) for d in ds]
        return summarize(*arrays,mask)

def run(polygons, end):
    output={}
    for key, record in polygons.items():
        try:
            polygon, scenes=scene_candidates(record["geometry"],end)
            attempts=[]
            for stamp,item in scenes[:2]:
                try:
                    result=extract(polygon,item)
                except Exception as exc:
                    # Some GDAL exceptions contain signed URLs. Never write them to logs.
                    result={"status":"asset-read-failed","error_type":type(exc).__name__}
                attempts.append({"scene":item.get("id"),"observed_at":stamp.isoformat(),**result})
                if result["status"]=="candidate":
                    break
            output[key]={"source_id":record["sourceId"],"status":"candidate-only" if any(a["status"]=="candidate" for a in attempts) else "no-qualified-scene","attempts":attempts,"metadata_candidates":len(scenes)}
        except Exception as exc:
            output[key]={"status":"unavailable","error_type":type(exc).__name__}
    return {"version":1,"source":"USGS Landsat 8/9 Collection 2 L2 surface temperature via public Planetary Computer","kind":"satellite-skin-temperature-research-only","window_end":end.isoformat(),"lakes":output}

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--polygons",default="build/swimmers-itch-evidence/polygons.json")
    parser.add_argument("--output",default="build/swimmers-itch-evidence/satellite.json")
    parser.add_argument("--end",default=None)
    args=parser.parse_args()
    end=dt.datetime.fromisoformat(args.end.replace("Z","+00:00")) if args.end else dt.datetime.now(dt.timezone.utc)
    if end.tzinfo is None or end>dt.datetime.now(dt.timezone.utc):
        raise ValueError("invalid observation window")
    polygons=json.loads(Path(args.polygons).read_text())
    result=run(polygons,end)
    Path(args.output).write_text(json.dumps(result,indent=2)+"\n")
    print(json.dumps(result,indent=2))
