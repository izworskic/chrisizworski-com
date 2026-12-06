"""Exploratory regional forest fractions from 30 m USGS NLCD, aligned to VIIRS.
The official MRLC coverage service serves its current collection; the fixed
2021 land-cover year is retrospective, not an immutable pre-2024 release. Not proof of representative regional forest coverage,
and not a prospective 2024 replay input. No runtime or production consumer.
"""
import hashlib
import json
import math
import urllib.parse
import urllib.request
import urllib.error
from rasterio.io import MemoryFile
import numpy as np
import rasterio
from rasterio.transform import from_origin, array_bounds
from rasterio.windows import from_bounds, Window
from rasterio.warp import transform_bounds, reproject, Resampling
from rasterio.crs import CRS

SOURCE = "https://www.mrlc.gov/geoserver/mrlc_Land-Cover-Native_conus_year_data/wcs"
MASK_VERSION = "nlcd-2021-mrlc-current-anchor-21x21-v2"
SINUSOIDAL = CRS.from_string("+proj=sinu +R=6371007.181 +lon_0=0 +x_0=0 +y_0=0 +units=m +no_defs")
CLASSES = {11,12,21,22,23,24,31,41,42,43,52,71,81,82,90,95}

def fractions(src, x, y, spacing):
    if src.count != 1 or src.crs is None or not src.crs.is_projected:
        raise ValueError("unqualified NLCD raster")
    if not all(29.9 <= abs(v) <= 30.1 for v in src.res):
        raise ValueError("unexpected NLCD resolution")
    shape = (len(y), len(x))
    if not 1 <= shape[0] <= 21 or not 1 <= shape[1] <= 21:
        raise ValueError("sample exceeds bounded anchor footprint")
    transform = from_origin(float(x[0])-spacing/2,float(y[0])+spacing/2,spacing,spacing)
    bounds = transform_bounds(SINUSOIDAL,src.crs,*array_bounds(*shape,transform),densify_pts=21)
    win = from_bounds(*bounds,transform=src.transform)
    # Read native resolution with padding, never overviews or full CONUS.
    left, top = int(np.floor(win.col_off))-4,int(np.floor(win.row_off))-4
    right, bottom = int(np.ceil(win.col_off+win.width))+4,int(np.ceil(win.row_off+win.height))+4
    window = Window(left,top,right-left,bottom-top)
    if window.width*window.height > 4000000:
        raise ValueError("land cover read too large")
    if left<0 or top<0 or right>src.width or bottom>src.height:
        raise ValueError("land cover source bounds incomplete")
    a = src.read(1,window=window)
    source_transform = src.window_transform(window)
    valid = np.isin(a,list(CLASSES)).astype("float32")
    def project(values):
        out = np.zeros(shape,dtype="float32")
        reproject(values,out,src_transform=source_transform,src_crs=src.crs,
                  dst_transform=transform,dst_crs=SINUSOIDAL,
                  resampling=Resampling.average,num_threads=1)
        return out
    coverage = project(valid)
    deciduous = project((a==41).astype("float32"))
    mixed = project((a==43).astype("float32"))
    forest = np.clip(deciduous+mixed,0,1)
    if not np.isfinite(coverage).all() or not np.isfinite(forest).all():
        raise ValueError("invalid fraction")
    # Unknown subpixel area is not treated as valid forest.
    forest[coverage<.99] = 0
    receipt = {"maskVersion":MASK_VERSION,"source":SOURCE,"sourceCrs":str(src.crs),
               "sourceWindow":[left,top,right-left,bottom-top],
               "sourceWindowSha256":hashlib.sha256(a.tobytes()).hexdigest(),
               "sourceTransform":list(source_transform)[:6],
               "destinationTransform":list(transform)[:6],"destinationShape":list(shape),
               "forestFractionSha256":hashlib.sha256(forest.tobytes()).hexdigest(),
               "incompleteCoveragePixels":int((coverage<.99).sum()),
               "thresholdCounts":{str(t):int((forest>=t).sum()) for t in (.6,.8,.9)},
               "meanDeciduousFraction":float(deciduous.mean()),"meanMixedFraction":float(mixed.mean())}
    return forest,receipt

def is_tiff(blob):
    # Classic TIFF 42 and BigTIFF 43, either byte order.
    return blob[:4] in tuple(bytes.fromhex(h) for h in ("49492a00","4d4d002a","49492b00","4d4d002b"))

class ForestSource:
    def __enter__(self):
        self.cache={}
        return self
    def __exit__(self,*args):
        self.cache.clear()
    def __call__(self,x,y,spacing):
        key=(float(x[0]),float(y[0]),len(x),len(y),spacing)
        if key in self.cache:
            return self.cache[key]
        # USGS native CONUS Albers, 30m. Pad the request to cover the actual
        # sinusoidal footprints and the additional native-cell crop padding.
        shape=(len(y),len(x))
        if not all(1<=n<=21 for n in shape):
            raise ValueError("sample exceeds bounded footprint")
        transform=from_origin(float(x[0])-spacing/2,float(y[0])+spacing/2,spacing,spacing)
        crs=CRS.from_epsg(5070)
        bounds=transform_bounds(SINUSOIDAL,crs,*array_bounds(*shape,transform),densify_pts=21)
        loX,loY,hiX,hiY=bounds
        bbox=(math.floor((loX-300)/30)*30,math.floor((loY-300)/30)*30,
              math.ceil((hiX+300)/30)*30,math.ceil((hiY+300)/30)*30)
        if (bbox[2]-bbox[0])*(bbox[3]-bbox[1])/(30*30)>4000000:
            raise ValueError("coverage exceeds request budget")
        params={"service":"WCS","version":"1.0.0","request":"GetCoverage",
                "coverage":"mrlc_Land-Cover-Native_conus_year_data:Land-Cover-Native_conus_year_data",
                "CRS":"EPSG:5070","BBOX":",".join(map(str,bbox)),
                "time":"2021-01-01T00:00:00.000Z","format":"image/geotiff","resx":30,"resy":30}
        url=SOURCE+"?"+urllib.parse.urlencode(params)
        req=urllib.request.Request(url,headers={"User-Agent":"chrisizworski.com scientific source qualification"})
        # No bearer or credentials are supplied to USGS.
        with urllib.request.urlopen(req,timeout=45) as response:
            if urllib.parse.urlsplit(response.geturl()).hostname not in {"www.mrlc.gov","dmsdata.cr.usgs.gov"}:
                raise ValueError("unexpected MRLC response host")
            blob=response.read(8*1024*1024+1)
        if len(blob)>8*1024*1024 or not is_tiff(blob):
            raise ValueError("invalid or oversized MRLC GeoTIFF")
        with MemoryFile(blob) as mem:
            with mem.open() as src:
                result,receipt=fractions(src,x,y,spacing)
        receipt.update({"sourceRequest":url,"sourceBytes":len(blob),
                        "sourceTiffSha256":hashlib.sha256(blob).hexdigest(),
                        "landCoverYear":2021,"collectionStatus":"CURRENT_SERVICE_NOT_IMMUTABLE"})
        self.cache[key]=(result,receipt)
        return result,receipt

# Public Source Cooperative data proxy (the underlying S3 bucket name is not
# an HTTPS endpoint). Explicitly select this fixed C1V1 copy for this run.
COG_SOURCE="https://data.source.coop/kylebarron/usgs-landcover/annual-nlcd/c1/v1/cu/mosaic/Annual_NLCD_LndCov_2021_CU_C1V1.tif"
class PublicCogSource:
    def __enter__(self):
        request=urllib.request.Request(COG_SOURCE,headers={"Range":"bytes=0-15","Accept-Encoding":"identity"})
        with urllib.request.urlopen(request,timeout=20) as response:
            if response.status!=206 or not response.headers.get("Content-Range","").startswith("bytes 0-15/"):
                raise ValueError("public COG range access not established")
            header=response.read(16)
            if not is_tiff(header):
                raise ValueError("public COG not a GeoTIFF; signature="+header[:4].hex())
            self.etag=response.headers.get("ETag")
        self.env=rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",GDAL_HTTP_TIMEOUT="20",GDAL_HTTP_MAX_RETRY="0",
            CPL_VSIL_CURL_USE_HEAD="YES")
        self.env.__enter__()
        try:
            self.src=rasterio.open(COG_SOURCE)
        except Exception:
            self.env.__exit__(None,None,None)
            raise
        self.cache={}
        return self
    def __exit__(self,*args):
        self.src.close()
        self.env.__exit__(*args)
    def __call__(self,x,y,spacing):
        key=(float(x[0]),float(y[0]),len(x),len(y),spacing)
        if key not in self.cache:
            result,receipt=fractions(self.src,x,y,spacing)
            receipt.update({"source":COG_SOURCE,"maskVersion":"nlcd-2021-c1v1-anchor-21x21-v1",
                            "sourceEtag":self.etag,"landCoverYear":2021,
                            "collectionStatus":"PUBLIC_MIRROR_C1V1_RETROSPECTIVE"})
            self.cache[key]=(result,receipt)
        return self.cache[key]
