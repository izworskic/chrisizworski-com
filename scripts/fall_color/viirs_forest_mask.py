"""Exploratory regional forest fractions from 30 m USGS NLCD, aligned to VIIRS.
The public mirror is a retrospective 2021 land cover snapshot (C1V1, released
after the 2024 season). Not proof of representative regional forest coverage,
and not a prospective 2024 replay input. No runtime or production consumer.
"""
import hashlib
import json
import numpy as np
import rasterio
from rasterio.transform import from_origin, array_bounds
from rasterio.windows import from_bounds, Window
from rasterio.warp import transform_bounds, reproject, Resampling
from rasterio.crs import CRS

SOURCE = ("https://us-west-2.opendata.source.coop/kylebarron/usgs-landcover/"
          "annual-nlcd/c1/v1/cu/mosaic/Annual_NLCD_LndCov_2021_CU_C1V1.tif")
MASK_VERSION = "nlcd-2021-c1v1-anchor-21x21-v1"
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

class ForestSource:
    def __enter__(self):
        self.env = rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",GDAL_HTTP_TIMEOUT="20",
            GDAL_HTTP_MAX_RETRY="0",CPL_VSIL_CURL_USE_HEAD="YES")
        self.env.__enter__()
        try:
            self.src = rasterio.open(SOURCE)
        except Exception:
            self.env.__exit__(None,None,None)
            raise
        return self
    def __exit__(self,*args):
        self.src.close()
        self.env.__exit__(*args)
    def __call__(self,x,y,spacing):
        return fractions(self.src,x,y,spacing)
