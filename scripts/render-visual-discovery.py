#!/usr/bin/env python3
"""Offline-only static image cropper. Run explicitly; never in production."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageOps


def render(root, catalog):
    root = root.resolve()
    public = (root / 'public').resolve()
    out = (public / 'assets/visual-discovery').resolve()
    if not out.is_relative_to(public):
        raise ValueError('Output must stay within public')
    for item in catalog['entries']:
        if item['status'] != 'approved-source-candidate':
            continue
        slug = item['id']
        if not slug or any(c not in 'abcdefghijklmnopqrstuvwxyz0123456789-' for c in slug):
            raise ValueError('Invalid asset id')
        source = (public / item['source']).resolve()
        if not source.is_relative_to(public) or not source.is_file():
            raise ValueError('Source must be an existing public asset')
        if not item['rights'] or not item['sourceUrl'] or not item['alt']:
            raise ValueError('Source, rights and alt are required')
        with Image.open(source) as raw:
            im = ImageOps.exif_transpose(raw).convert('RGB')
            if list(im.size) != item['sourceDimensions']:
                raise ValueError('Unexpected source dimensions')
            for role, spec in item['outputs'].items():
                if role not in ('social', 'discover', 'square'):
                    raise ValueError('Invalid output role')
                w, h = spec['size']
                x, y, r, b = spec['box']
                if not (0 <= x < r <= im.width and 0 <= y < b <= im.height):
                    raise ValueError('Crop outside source')
                if (r-x)*h != (b-y)*w or r-x < w or b-y < h:
                    raise ValueError('Aspect mismatch or enlargement')
                image = im.crop((x,y,r,b)).resize((w,h), Image.Resampling.LANCZOS)
                out.mkdir(parents=True, exist_ok=True)
                path = out / f'{slug}-{role}.jpg'
                for quality in (88, 82, 76, 70):
                    image.save(path, 'JPEG', quality=quality, optimize=True, progressive=True)
                    if path.stat().st_size <= 300*1024:
                        break
                else:
                    path.unlink()
                    raise ValueError(f'Image exceeds size budget: {slug}/{role}')
                with Image.open(path) as check:
                    assert check.size == (w,h) and check.format == 'JPEG'
                print(f'{path.relative_to(root)}: {w}x{h}, {path.stat().st_size} bytes')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--root', type=Path, default=Path.cwd())
    ap.add_argument('--catalog', type=Path, default=Path('config/visual-discovery.json'))
    args = ap.parse_args()
    render(args.root, json.loads((args.root / args.catalog).read_text()))
