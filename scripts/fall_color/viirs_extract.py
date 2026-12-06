"""Offline diagnostic extraction, never an operational forecast source."""
import argparse
import hashlib
import json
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
             & (q >= 0) & (q < 65535) & ((q & 3) == 0) & (((q >> 6) & 3) != 3)
             & np.isin((q >> 11) & 7, [0, 1]) & ((q & ((1<<8)|(1<<10)|(1<<14)|(1<<15))) == 0))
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


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('granule', type=Path)
    p.add_argument('--manifest', type=Path)
    a = p.parse_args()
    if a.manifest:
        m = json.loads(a.manifest.read_text())
        result = extract(a.granule, Path(m['maskPath']), m['ndviPath'], m['qaPath'],
                         m['rankPath'], m['maskSha256'], m['granuleSha256'])
    else:
        result = inventory(a.granule)
    print(json.dumps(result, allow_nan=False))


if __name__ == '__main__':
    main()
