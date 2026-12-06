"""Offline diagnostic extraction, never an operational forecast source."""
import argparse
import hashlib
import json
from datetime import date, timedelta
import math
from pathlib import Path
import h5py
import numpy as np


def digest(path):
    with open(path, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def inventory(path):
    layers = []
    with h5py.File(path, 'r') as f:
        def visit(name, obj):
            if isinstance(obj, h5py.Dataset):
                layers.append({'path': name, 'shape': list(obj.shape), 'dtype': str(obj.dtype),
                               'attributes': {k: str(v)[:1000] for k, v in obj.attrs.items()}})
        f.visititems(visit)
    return {'sha256': digest(path), 'layers': layers, 'forecastEligible': False}


def summarize(raw, quality, rank, forest, scale):
    if raw.ndim != 2 or any(a.shape != raw.shape for a in (quality, rank, forest)):
        raise ValueError('grid shape mismatch')
    if any(a.dtype.kind not in 'iu' for a in (raw, quality, rank)):
        raise ValueError('expected integer science/QA layers')
    if not np.isfinite(forest).all() or (forest < 0).any() or (forest > 1).any():
        raise ValueError('invalid forest fractions')
    if scale not in (0.0001, 10000):
        raise ValueError('unexpected NDVI scale convention')
    ndvi = raw.astype(float) * (scale if scale < 1 else 1 / scale)
    # Conservative candidate policy, derived from documented VIIRS VI bit fields.
    # Confirm exact NRT file metadata before operational use.
    q = quality.astype(np.int64)
    mask = forest >= 0.8
    valid = (mask & (raw >= -10000) & (raw <= 10000) & (rank >= 0) & (rank <= 1)
             & (q >= 0) & (q < 65535) & ((q & 3) == 0) & (((q >> 2) & 15) <= 10) & (((q >> 6) & 3) != 3)
             & (((q >> 11) & 7) == 1) & ((q & ((1<<8)|(1<<10)|(1<<14)|(1<<15))) == 0))
    total, count = int(mask.sum()), int(valid.sum())
    return {'forestPixels': total, 'validPixels': count,
            'validFraction': count / total if total else None,
            'meanNdvi': float(ndvi[valid].mean()) if count else None,
            'medianNdvi': float(np.median(ndvi[valid])) if count else None,
            'status': 'DIAGNOSTIC_ONLY' if count else 'UNAVAILABLE', 'forecastEligible': False}


def extract(path, mask_path, ndvi_path, qa_path, rank_path, mask_sha, granule_sha):
    # A mask is supplied in the native science-grid order by the caller.
    # Shape/checksum alone do not certify spatial alignment or representativeness.
    if digest(path) != granule_sha or digest(mask_path) != mask_sha:
        raise ValueError('source checksum mismatch')
    with h5py.File(path, 'r') as f:
        d, q, r = (f[p] for p in (ndvi_path, qa_path, rank_path))
        scale = float(np.asarray(d.attrs['scale_factor']).item())
        offset = float(np.asarray(d.attrs['add_offset']).item())
        if offset != 0 or len({ndvi_path, qa_path, rank_path}) != 3:
            raise ValueError('unqualified scale/offset or layer selection')
        forest = np.load(mask_path, allow_pickle=False)
        result = summarize(d[:], q[:], r[:], forest, scale)
    return {**result, 'granuleSha256': granule_sha, 'maskSha256': mask_sha,
            'geometryStatus': 'UNVERIFIED', 'pixelDateStatus': 'UNVERIFIED',
            'qaPolicy': 'candidate-strict-v1'}



# Source-native diagnostic, verified against the owner-provided NOAA-21 granule.
# No forest mask or predictive model: these are small mixed-land anchor samples.
ANCHORS = {"wup": (46.8,-89.73), "eup": (46.58,-85.22), "tip": (45.5,-84.99),
           "nwl": (44.84,-86.02), "nel": (44.66,-84.71), "cen": (43.62,-84.1),
           "swl": (43,-86.1), "sel": (42.28,-83.74)}

def anchor_diagnostics(path, forest_source=None, anchors=None, require_full_window=False):
    with h5py.File(path, 'r') as f:
        def attr(key):
            return f.attrs[key].decode()
        product, platform = attr('ShortName'), attr('PlatformShortName')
        if (product, platform) not in {('VJ213A4N','JPSS-2'), ('VJ113A4N','JPSS-1'), ('VJ113A1','JPSS-1'), ('VJ213A1','JPSS-2')} or attr('VersionID') != '002':
            raise ValueError('unexpected product or platform')
        start, end = map(date.fromisoformat, (attr('RangeBeginningDate'), attr('RangeEndingDate')))
        window_days = 8 if product.endswith('A4N') else 16
        if (end-start).days != window_days-1:
            raise ValueError('unexpected observation window')
        days = { (start+timedelta(days=i)).timetuple().tm_yday: (start+timedelta(days=i)).isoformat() for i in range(window_days)}
        g = f[f'HDFEOS/GRIDS/VIIRS_Grid_{window_days}Day_VI_500m']; d = g['Data Fields']
        pre = f'500 m {window_days} days '
        x,y = g['XDim'][:],g['YDim'][:]
        projection = d['Projection'].attrs
        radius = float(np.asarray(projection['earth_radius']).item())
        if (projection['grid_mapping_name'] != b'sinusoidal' or abs(radius-6371007.181)>0.01
            or any(float(np.asarray(projection[k]).item()) != 0 for k in ('false_easting','false_northing','longitude_of_central_meridian'))
            or x.shape!=(2400,) or y.shape!=(2400,) or not np.isfinite(x).all() or not np.isfinite(y).all()
            or not np.allclose(np.diff(x),463.3127165,rtol=0,atol=.001)
            or not np.allclose(np.diff(y),-463.3127165,rtol=0,atol=.001)):
            raise ValueError('unqualified grid')
        a=d[pre+'NDVI']; q=d[pre+'VI Quality']; r=d[pre+'pixel reliability']; day=d[pre+'composite day of the year']
        if any(k.shape!=(2400,2400) for k in (a,q,r,day)) or any(k.dtype.kind not in 'iu' for k in (a,q,r,day)):
            raise ValueError('invalid science layers')
        if not math.isclose(float(np.asarray(a.attrs['scale_factor']).item()),.0001,rel_tol=1e-6) or float(np.asarray(a.attrs['add_offset']).item())!=0:
            raise ValueError('unexpected scale')
        rows=[]
        for region,(lat,lon) in (ANCHORS if anchors is None else anchors).items():
            xx=radius*math.radians(lon)*math.cos(math.radians(lat)); yy=radius*math.radians(lat)
            ix=int(np.argmin(abs(x-xx))); iy=int(np.argmin(abs(y-yy)))
            if abs(x[ix]-xx)>abs(x[1]-x[0])/2 or abs(y[iy]-yy)>abs(y[1]-y[0])/2:
                rows.append({'regionId':region,'status':'OUTSIDE_TILE'}); continue
            if require_full_window and (iy<10 or ix<10 or iy+10>=len(y) or ix+10>=len(x)):
                rows.append({'regionId':region,'status':'CLIPPED_TILE_EDGE'}); continue
            s=(slice(max(0,iy-10),min(len(y),iy+11)),slice(max(0,ix-10),min(len(x),ix+11)))
            raw=a[s]; qa=q[s]; rank=r[s]; doy=day[s]
            valid=((raw>=-10000)&(raw<=10000)&(rank>=0)&(rank<=1)&(qa!=65535)
                   &((qa&3)==0)&(((qa>>2)&15)<=10)&(((qa>>6)&3)!=3)&(((qa>>11)&7)==1)
                   &((qa&((1<<8)|(1<<10)|(1<<14)|(1<<15)))==0)&np.isin(doy,list(days)))
            mask_info = {}
            if forest_source is not None:
                forest, receipt = forest_source(x[s[1]],y[s[0]],abs(float(x[1]-x[0])))
                if forest.shape!=raw.shape:
                    raise ValueError('forest mask alignment failed')
                mask_info = {'mask':receipt,'forestPixels':int((forest>=.8).sum()),'thresholdSensitivity':{}}
                for threshold in (.6,.8,.9):
                    accepted = valid & (forest>=threshold)
                    mask_info['thresholdSensitivity'][str(threshold)] = {'validPixels':int(accepted.sum()),'meanNdvi':float(raw[accepted].mean()*.0001) if accepted.any() else None}
                valid &= forest>=.8
            values=raw[valid]; dates=sorted({days[int(v)] for v in doy[valid]})
            rows.append({'regionId':region,'status':'DIAGNOSTIC_ONLY' if values.size else 'UNAVAILABLE',
                         'validPixels':int(values.size),'samplePixels':int(raw.size),
                         'meanNdvi':float(values.mean()*.0001) if values.size else None,
                         'oldestPixelDay':dates[0] if dates else None,'newestPixelDay':dates[-1] if dates else None,**mask_info})
        return {'product':product,'platform':platform,'windowStart':start.isoformat(),'windowEnd':end.isoformat(),
                'tile':'h'+attr('HORIZONTALTILENUMBER')+'v'+attr('VERTICALTILENUMBER'),
                'productionTime':attr('ProductionTime'),'sha256':digest(path),'pixelSpacingM':abs(float(x[1]-x[0])),
                'forestMaskStatus':'EXPLORATORY_ALIGNED' if forest_source is not None else 'UNVERIFIED','forecastEligible':False,'rows':rows}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('granule', type=Path)
    p.add_argument('--manifest', type=Path)
    p.add_argument('--anchors', action='store_true')
    p.add_argument('--forest', action='store_true', help='Exploratory aligned NLCD mask')
    a = p.parse_args()
    if sum(bool(v) for v in (a.anchors,a.forest,a.manifest))>1:
        p.error('choose one diagnostic mode')
    if a.forest:
        from viirs_forest_mask import ForestSource
        with ForestSource() as source:
            result = anchor_diagnostics(a.granule, source)
    elif a.anchors:
        result = anchor_diagnostics(a.granule)
    elif a.manifest:
        m = json.loads(a.manifest.read_text())
        result = extract(a.granule, Path(m['maskPath']), m['ndviPath'], m['qaPath'],
                         m['rankPath'], m['maskSha256'], m['granuleSha256'])
    else:
        result = inventory(a.granule)
    print(json.dumps(result, allow_nan=False))


if __name__ == '__main__':
    main()
