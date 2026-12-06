"""Land-cover-only Southeast Lower Michigan sampling experiment.
Uses an exact native sinusoidal grid lattice derived from a verified granule.
No NDVI is read and no outcome-driven selection is permitted.
"""
import argparse
import json
import math
from pathlib import Path
import h5py
import numpy as np
from viirs_forest_mask import PublicCogSource
from viirs_extract import digest
from viirs_sample_design import MIN_FOREST_PER_SITE, MIN_REGION_FOREST, MIN_REGION_SITES

# Research envelope, not an administrative or production region boundary.
BOUNDS=(42.08,-84.32,42.90,-83.24)
GRID_STRIDE=23 # 10.656 km, leaving 2 native pixels between full 21x21 windows

def candidate_windows(x,y,radius):
    south,west,north,east=BOUNDS
    for iy in range(10,len(y)-10,GRID_STRIDE):
        lat=math.degrees(float(y[iy])/radius)
        if not south<=lat<=north: continue
        cos=math.cos(math.radians(lat))
        for ix in range(10,len(x)-10,GRID_STRIDE):
            lon=math.degrees(float(x[ix])/(radius*cos))
            if west<=lon<=east:
                yield ix,iy,lat,lon

def audit(path):
    with h5py.File(path,"r") as f:
        if f.attrs["ShortName"]!=b"VJ113A1" or int(f.attrs["HORIZONTALTILENUMBER"])!=11 or int(f.attrs["VERTICALTILENUMBER"])!=4:
            raise ValueError("expected verified standard h11v04 geometry")
        g=f["HDFEOS/GRIDS/VIIRS_Grid_16Day_VI_500m"]
        x,y=g["XDim"][:],g["YDim"][:]
        radius=float(np.asarray(g["Data Fields/Projection"].attrs["earth_radius"]).item())
        spacing=float(x[1]-x[0])
        if len(x)!=2400 or len(y)!=2400 or abs(radius-6371007.181)>.01 or not np.allclose(np.diff(x),463.3127165,rtol=0,atol=.001) or not np.allclose(np.diff(y),-463.3127165,rtol=0,atol=.001):
            raise ValueError("unqualified science grid")
        windows=list(candidate_windows(x,y,radius))
        if not 1<=len(windows)<=150:
            raise ValueError("candidate count outside bounded experiment")
        rows=[]
        with PublicCogSource() as source:
            for ix,iy,lat,lon in windows:
                forest,receipt=source(x[ix-10:ix+11],y[iy-10:iy+11],spacing)
                n=int((forest>=.8).sum())
                rows.append({"id":f"sel:h11v04:x{ix}:y{iy}","lat":lat,"lon":lon,
                             "forestPixels":n,"eligible":n>=MIN_FOREST_PER_SITE,"mask":receipt})
        eligible=[r for r in rows if r["eligible"]]
        forest_pixels=sum(r["forestPixels"] for r in eligible)
        return {"schema":"sel-land-cover-only-lattice-v1","bounds":BOUNDS,
                "stridePixels":GRID_STRIDE,"granuleSha256":digest(path),
                "candidateSites":len(rows),"eligibleSites":len(eligible),"eligibleForestPixels":forest_pixels,
                "designGate":len(eligible)>=MIN_REGION_SITES and forest_pixels>=MIN_REGION_FOREST,
                "rows":rows,"forecastEligible":False}

def main():
    p=argparse.ArgumentParser();p.add_argument("granule",type=Path);p.add_argument("output",type=Path)
    a=p.parse_args();result=audit(a.granule)
    with a.output.open("x") as f: json.dump(result,f,indent=2,allow_nan=False)
    print(json.dumps({k:v for k,v in result.items() if k!="rows"},allow_nan=False),flush=True)
    if not result["designGate"]: raise SystemExit(2)

if __name__=="__main__":main()
