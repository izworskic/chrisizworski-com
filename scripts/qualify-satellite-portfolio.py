"""Read NASA's actual WMTS capabilities and qualify operational snow/imagery endpoints.
No credentials or runtime dependencies. Do not equate visual imagery with snow measurements.
"""
import datetime as dt
import hashlib
import json
import math
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT="https://gibs.earthdata.nasa.gov/wmts/epsg3857/best"
NS={"wmts":"http://www.opengis.net/wmts/1.0","ows":"http://www.opengis.net/ows/1.1"}
LOCATIONS={"Michigan-UP":(46.5,-87.6),"Michigan-Lower":(44.7,-85.5),"LSPP":(47.5,-84.6),"New-England":(44.47,-72.7),"Pacific-Northwest":(47.8,-123.1),"Blue-Ridge":(36.7,-80.4),"Rockies":(40.35,-105.7)}
def fetch(url,limit):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"chrisizworski.com satellite source continuity audit"}),timeout=20) as response:
        body=response.read(limit+1)
        if len(body)>limit:raise ValueError("response limit")
        return body,response.status,response.headers.get("Content-Type")
def tile(lat,lon,z):
    n=2**z
    return int((lon+180)/360*n),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
def main():
    data,_,_=fetch(ROOT+"/1.0.0/WMTSCapabilities.xml",24*1024*1024)
    root=ET.fromstring(data)
    layers=[]
    for layer in root.findall(".//wmts:Contents/wmts:Layer",NS):
        name=layer.findtext("ows:Identifier",namespaces=NS) or ""
        if not (name.startswith(("VIIRS_NOAA20_","VIIRS_NOAA21_","VIIRS_SNPP_","MODIS_Terra_","MODIS_Aqua_")) and ("TrueColor" in name or "Snow_Cover" in name or "SnowCover" in name or "NDSI" in name)):continue
        dims=[]
        for d in layer.findall("wmts:Dimension",NS):
            if (d.findtext("ows:Identifier",namespaces=NS) or "").lower()=="time":
                dims.append({"default":d.findtext("wmts:Default",namespaces=NS),"values":[v.text for v in d.findall("wmts:Value",NS)]})
        layers.append({"id":name,"title":layer.findtext("ows:Title",namespaces=NS),
                       "time":dims,"formats":[f.text for f in layer.findall("wmts:Format",NS)],
                       "matrix":[m.text for m in layer.findall("wmts:TileMatrixSetLink/wmts:TileMatrixSet",NS)]})
    print(json.dumps({"catalogSha256":hashlib.sha256(data).hexdigest(),"layers":layers}),flush=True)
    date=str(dt.datetime.now(dt.timezone.utc).date()-dt.timedelta(days=2))
    targets=[x for x in layers if x["id"] in ("VIIRS_NOAA20_CorrectedReflectance_TrueColor","VIIRS_NOAA21_CorrectedReflectance_TrueColor","MODIS_Aqua_NDSI_Snow_Cover","MODIS_Terra_NDSI_Snow_Cover") or (x["id"].startswith(("VIIRS_NOAA20_","VIIRS_NOAA21_")) and ("NDSI" in x["id"] or "Snow_Cover" in x["id"] or "SnowCover" in x["id"]))]
    receipts=[]
    for layer in targets[:12]:
        is_rgb="TrueColor" in layer["id"]
        matrix=next((v for v in layer["matrix"] if v and v.startswith("GoogleMapsCompatible_Level")),None)
        ext="jpg" if "image/jpeg" in layer["formats"] else "png" if "image/png" in layer["formats"] else None
        if not matrix or not ext:continue
        z=min(int(matrix.rsplit("Level",1)[1]),8)
        locations=LOCATIONS if is_rgb else {k:LOCATIONS[k] for k in ("Michigan-UP","LSPP")}
        for region,(lat,lon) in locations.items():
            x,y=tile(lat,lon,z)
            dates=[date] if "Terra" not in layer["id"] else ["2025-02-15",date]
            for day in dates:
                url=f"{ROOT}/{layer['id']}/default/{day}/{matrix}/{z}/{y}/{x}.{ext}"
                row={"layer":layer["id"],"date":day,"region":region,"matrix":matrix,"z":z,"url":url}
                try:
                    body,status,ctype=fetch(url,2*1024*1024)
                    good=(body.startswith(bytes.fromhex("ffd8ff")) and body.endswith(bytes.fromhex("ffd9"))) if ext=="jpg" else body.startswith(bytes.fromhex("89504e470d0a1a0a"))
                    row.update(http=status,contentType=ctype,validImage=bool(good),bytes=len(body),sha256=hashlib.sha256(body).hexdigest())
                except Exception as exc:row.update(http=getattr(exc,"code",None),errorType=type(exc).__name__,validImage=False)
                receipts.append(row);print(json.dumps(row),flush=True)
    result={"catalogSha256":hashlib.sha256(data).hexdigest(),"layers":layers,"tiles":receipts,
            "pixelContentVisuallyVerified":False,"scientificEquivalenceVerified":False}
    path=Path(sys.argv[1]);path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(result,indent=2))
    rgb=[r for r in receipts if "NOAA" in r["layer"] and "TrueColor" in r["layer"]]
    if len(rgb)!=14 or not all(r["validImage"] for r in rgb):raise SystemExit(2)
if __name__=="__main__":main()
