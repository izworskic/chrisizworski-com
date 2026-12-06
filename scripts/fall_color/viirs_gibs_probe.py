"""Verify operational NASA GIBS true-color imagery over Michigan.

No credentials, raw downloads persisted, or runtime changes. JPEG bytes and
tile coverage are source reachability evidence, not observed leaf color.
"""
import datetime
import hashlib
import json
import math
import urllib.request
import urllib.error
from pathlib import Path
import sys

LAYERS=("VIIRS_NOAA21_CorrectedReflectance_TrueColor","VIIRS_NOAA20_CorrectedReflectance_TrueColor")
ANCHORS={"western-up":(46.8,-89.73),"eastern-up":(46.58,-85.22),"central":(43.62,-84.1),"southeast":(42.28,-83.74)}
def tile(lat,lon,z):
    n=2**z
    return int((lon+180)/360*n),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
def probe(layer,day,region,lat,lon,z):
    x,y=tile(lat,lon,z)
    url=f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{layer}/default/{day}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg"
    receipt={"layer":layer,"date":day,"region":region,"z":z,"x":x,"y":y,"url":url}
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"chrisizworski.com source qualification"}),timeout=20) as response:
            body=response.read(2*1024*1024+1)
            receipt.update(http=response.status,contentType=response.headers.get("Content-Type"),bytes=len(body),sha256=hashlib.sha256(body).hexdigest())
            receipt["validJpeg"]=response.status==200 and body[:3]==bytes.fromhex("ffd8ff") and body[-2:]==bytes.fromhex("ffd9") and len(body)<=2*1024*1024
    except Exception as e:
        receipt.update(validJpeg=False,errorType=type(e).__name__,http=getattr(e,"code",None))
    return receipt
def main():
    day=str(datetime.datetime.now(datetime.timezone.utc).date()-datetime.timedelta(days=2))
    receipts=[probe(layer,day,region,*coords,z) for layer in LAYERS for region,coords in ANCHORS.items() for z in (6,9)]
    result={"requestedDate":day,"checks":receipts,"passed":sum(r["validJpeg"] for r in receipts),"expected":len(receipts),"imageContentVisuallyVerified":False}
    print(json.dumps(result,allow_nan=False),flush=True)
    path=Path(sys.argv[1]);path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(result,indent=2,allow_nan=False))
    if result["passed"]!=result["expected"]:raise SystemExit(2)
if __name__=="__main__":main()
