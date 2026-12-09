#!/usr/bin/env python3
"""Offline-only static image cropper. Run explicitly; never in production."""
import argparse
import hashlib
import json
import re
import tempfile
from pathlib import Path, PurePosixPath

from PIL import Image, ImageOps


MAX_OUTPUT_BYTES = 300 * 1024
ALLOWED_ROLES = {"social", "discover", "square"}
OUTPUT_WEB_ROOT = PurePosixPath("/assets/visual-discovery")


def _safe_source_path(public, source_value):
    if not isinstance(source_value, str) or not source_value or "\\" in source_value:
        raise ValueError("Source must be a relative path within public")
    relative = PurePosixPath(source_value)
    if relative.is_absolute() or any(part in ("..", ".") for part in relative.parts):
        raise ValueError("Source path must stay within public")
    source = (public.joinpath(*relative.parts)).resolve()
    if not source.is_relative_to(public) or not source.is_file():
        raise ValueError("Source must be an existing public asset")
    return source


def _safe_output_path(public, spec):
    web_path = spec.get("path")
    if (
        not isinstance(web_path, str)
        or not web_path.startswith("/")
        or web_path.startswith("//")
        or "\\" in web_path
        or "?" in web_path
        or "#" in web_path
    ):
        raise ValueError("Output path must be an absolute first-party web path")
    relative = PurePosixPath(web_path[1:])
    if not relative.parts or any(part in ("..", ".") for part in relative.parts):
        raise ValueError("Output path traversal is not allowed")
    if relative.parts[:2] != OUTPUT_WEB_ROOT.parts[1:]:
        raise ValueError("Output path must be inside /assets/visual-discovery/")
    if relative.suffix.lower() != ".jpg":
        raise ValueError("Output path must use the .jpg extension")

    output_root_path = public / "assets/visual-discovery"
    output_root = output_root_path.resolve()
    destination_path = public.joinpath(*relative.parts)
    destination = destination_path.resolve()
    if output_root != output_root_path or not output_root.is_relative_to(public):
        raise ValueError("Output directory must not resolve through symlinks")
    if destination != destination_path:
        raise ValueError("Output path must not traverse symlinks")
    if destination == output_root or not destination.is_relative_to(output_root):
        raise ValueError("Output path must resolve inside /assets/visual-discovery/")
    return destination


def _positive_pair(value, label):
    if (
        not isinstance(value, list)
        or len(value) != 2
        or any(type(part) is not int or part <= 0 for part in value)
    ):
        raise ValueError(f"{label} must contain two positive integers")
    return value


def render(root, catalog):
    root = Path(root).resolve()
    public = (root / "public").resolve()
    if not public.is_dir():
        raise ValueError("Repository public directory does not exist")

    jobs = []
    seen_destinations = set()
    for item in catalog.get("entries", []):
        if item.get("status") != "approved-source-candidate":
            continue

        slug = item.get("id")
        if not isinstance(slug, str) or not slug or any(
            char not in "abcdefghijklmnopqrstuvwxyz0123456789-" for char in slug
        ):
            raise ValueError("Invalid asset id")
        if not item.get("rights") or not item.get("sourceUrl") or not item.get("alt"):
            raise ValueError("Source, rights and alt are required")

        source = _safe_source_path(public, item.get("source"))
        source_dimensions = _positive_pair(item.get("sourceDimensions"), "sourceDimensions")
        expected_source_hash = item.get("sourceSha256")
        if expected_source_hash:
            actual_source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
            if actual_source_hash != expected_source_hash:
                raise ValueError(f"Source SHA-256 mismatch: {slug}")

        outputs = item.get("outputs")
        if not isinstance(outputs, dict) or not outputs:
            raise ValueError(f"Approved source candidate has no outputs: {slug}")
        for role, spec in outputs.items():
            if role not in ALLOWED_ROLES:
                raise ValueError(f"Invalid output role: {role}")
            if not isinstance(spec, dict):
                raise ValueError(f"Output specification must be an object: {slug}/{role}")
            destination = _safe_output_path(public, spec)
            if destination in seen_destinations:
                raise ValueError(f"Duplicate Visual Discovery output path: {spec['path']}")
            seen_destinations.add(destination)
            jobs.append((slug, role, source, source_dimensions, spec, destination))

    results = []
    for slug, role, source, source_dimensions, spec, destination in jobs:
        width, height = _positive_pair(spec.get("size"), "output size")
        box = spec.get("box")
        if (
            not isinstance(box, list)
            or len(box) != 4
            or any(type(value) is not int for value in box)
        ):
            raise ValueError(f"Crop box must contain four integers: {slug}/{role}")
        left, top, right, bottom = box

        with Image.open(source) as raw:
            image_source = ImageOps.exif_transpose(raw).convert("RGB")
        if list(image_source.size) != source_dimensions:
            raise ValueError(f"Unexpected source dimensions: {slug}")
        if not (0 <= left < right <= image_source.width and 0 <= top < bottom <= image_source.height):
            raise ValueError(f"Crop outside source: {slug}/{role}")
        if (right - left) * height != (bottom - top) * width:
            raise ValueError(f"Crop aspect ratio mismatch: {slug}/{role}")
        if right - left < width or bottom - top < height:
            raise ValueError(f"Crop would require enlargement: {slug}/{role}")

        rendered = image_source.crop((left, top, right, bottom)).resize(
            (width, height), Image.Resampling.LANCZOS
        )
        destination.parent.mkdir(parents=True, exist_ok=True)
        # Create a unique exclusive temporary file on the destination filesystem.
        # Never follow a pre-existing predictable .tmp symlink.
        with tempfile.NamedTemporaryFile(
            dir=destination.parent, prefix=f".{destination.name}.", suffix=".tmp", delete=False
        ) as handle:
            temporary = Path(handle.name)
        try:
            for quality in (88, 82, 76, 70):
                rendered.save(
                    temporary,
                    format="JPEG",
                    quality=quality,
                    optimize=True,
                    progressive=True,
                )
                if temporary.stat().st_size <= MAX_OUTPUT_BYTES:
                    break
            else:
                raise ValueError(f"Image exceeds size budget: {slug}/{role}")

            with Image.open(temporary) as check:
                if check.size != (width, height) or check.format != "JPEG":
                    raise ValueError(f"Invalid rendered image: {slug}/{role}")

            actual_bytes = temporary.stat().st_size
            actual_hash = hashlib.sha256(temporary.read_bytes()).hexdigest()
            expected_bytes = spec.get("bytes")
            expected_hash = spec.get("sha256")
            if expected_bytes is not None and actual_bytes != expected_bytes:
                raise ValueError(
                    f"Manifest byte count mismatch for {slug}/{role}: "
                    f"expected {expected_bytes}, got {actual_bytes}"
                )
            if expected_hash is not None:
                if not isinstance(expected_hash, str) or not re.fullmatch(r"[0-9a-f]{64}", expected_hash):
                    raise ValueError(f"Invalid manifest SHA-256: {slug}/{role}")
                if actual_hash != expected_hash:
                    raise ValueError(f"Manifest SHA-256 mismatch: {slug}/{role}")

            temporary.replace(destination)
        except Exception:
            temporary.unlink(missing_ok=True)
            raise

        result = {
            "id": slug,
            "role": role,
            "path": "/" + destination.relative_to(public).as_posix(),
            "size": [width, height],
            "bytes": actual_bytes,
            "sha256": actual_hash,
        }
        results.append(result)
        print(
            f"{result['path']}: {width}x{height}, {actual_bytes} bytes, "
            f"sha256 {actual_hash}"
        )

    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--catalog", type=Path, default=Path("config/visual-discovery.json"))
    arguments = parser.parse_args()
    catalog_path = arguments.catalog
    if not catalog_path.is_absolute():
        catalog_path = arguments.root / catalog_path
    render(arguments.root, json.loads(catalog_path.read_text(encoding="utf-8")))
