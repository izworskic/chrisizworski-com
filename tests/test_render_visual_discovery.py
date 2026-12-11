"""Regression tests for the offline Visual Discovery image renderer."""
import hashlib
import importlib.util
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
REQUIREMENTS = ROOT / "scripts/visual-discovery/requirements.txt"
RENDERER_PATH = ROOT / "scripts/render-visual-discovery.py"

spec = importlib.util.spec_from_file_location("visual_discovery_renderer", RENDERER_PATH)
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)


def make_fixture(root, output_path="/assets/visual-discovery/custom/share-card.jpg"):
    public = root / "public"
    source = public / "assets/source.png"
    source.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (40, 20), (70, 110, 145)).save(source, format="PNG")
    catalog = {
        "entries": [
            {
                "id": "test-tool",
                "status": "approved-source-candidate",
                "source": "assets/source.png",
                "sourceDimensions": [40, 20],
                "sourceUrl": "https://example.test/source",
                "rights": "Synthetic test fixture",
                "alt": "Synthetic test image",
                "outputs": {
                    "social": {
                        "size": [20, 10],
                        "box": [0, 0, 40, 20],
                        "path": output_path,
                    }
                },
            }
        ]
    }
    return catalog, source


class VisualDiscoveryRendererTests(unittest.TestCase):
    def test_pillow_dependency_is_exactly_pinned(self):
        self.assertEqual(REQUIREMENTS.read_text(encoding="utf-8").strip(), "Pillow==11.3.0")

    def test_renderer_uses_manifest_path_not_generated_slug_name(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            catalog, _ = make_fixture(root, "/assets/visual-discovery/custom/share-card.jpg")
            result = renderer.render(root, catalog)

            expected = root / "public/assets/visual-discovery/custom/share-card.jpg"
            legacy = root / "public/assets/visual-discovery/test-tool-social.jpg"
            self.assertTrue(expected.is_file())
            self.assertFalse(legacy.exists())
            self.assertEqual(result[0]["path"], "/assets/visual-discovery/custom/share-card.jpg")
            self.assertEqual(result[0]["size"], [20, 10])
            with Image.open(expected) as rendered:
                self.assertEqual(rendered.size, (20, 10))
                self.assertEqual(rendered.format, "JPEG")

    def test_rejects_path_traversal_and_paths_outside_visual_discovery(self):
        invalid_paths = [
            "/assets/visual-discovery/../../index.html",
            "/assets/other/share-card.jpg",
            "/assets/visual-discovery/share-card.png",
            "assets/visual-discovery/share-card.jpg",
        ]
        for invalid_path in invalid_paths:
            with self.subTest(path=invalid_path), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                catalog, _ = make_fixture(root, invalid_path)
                with self.assertRaises(ValueError):
                    renderer.render(root, catalog)

    def test_rejects_symlinked_output_directory(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            catalog, _ = make_fixture(root)
            public = root / "public"
            outside = root / "outside"
            outside.mkdir()
            output_root = public / "assets/visual-discovery"
            output_root.symlink_to(outside, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "symlinks"):
                renderer.render(root, catalog)
            self.assertFalse((outside / "custom/share-card.jpg").exists())

    def test_preexisting_temporary_symlink_is_never_followed(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            catalog, _ = make_fixture(root)
            target = root / "protected.txt"
            target.write_bytes(b"protected")
            destination = root / "public/assets/visual-discovery/custom/share-card.jpg"
            destination.parent.mkdir(parents=True)
            trap = destination.with_name(f".{destination.name}.tmp")
            trap.symlink_to(target)
            renderer.render(root, catalog)
            self.assertEqual(target.read_bytes(), b"protected")
            self.assertTrue(trap.is_symlink())
            self.assertTrue(destination.is_file())
            self.assertEqual(set(destination.parent.iterdir()), {destination, trap})

    def test_rejects_duplicate_manifest_destinations_before_writing(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            catalog, _ = make_fixture(root)
            catalog["entries"][0]["outputs"]["discover"] = {
                "size": [20, 10],
                "box": [0, 0, 40, 20],
                "path": catalog["entries"][0]["outputs"]["social"]["path"],
            }
            with self.assertRaisesRegex(ValueError, "Duplicate Visual Discovery output path"):
                renderer.render(root, catalog)
            self.assertFalse((root / "public/assets/visual-discovery/custom/share-card.jpg").exists())

    def test_checked_in_approved_derivatives_reproduce_manifest_hashes(self):
        catalog = json.loads((ROOT / "config/visual-discovery.json").read_text(encoding="utf-8"))
        entries = [item for item in catalog["entries"] if item["status"] == "approved-source-candidate"]
        ids = {entry["id"] for entry in entries}
        self.assertIn("soo-locks", ids)
        self.assertIn("michigan-snow-totals", ids)
        self.assertIn("heirloom-tomatoes-michigan", ids)
        self.assertIn("great-lakes-freighter-tracking", ids)
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            for entry in entries:
                source = ROOT / "public" / entry["source"]
                self.assertTrue(source.is_file(), f"Missing committed source: {entry['id']}")
                destination = root / "public" / entry["source"]
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, destination)
            results = renderer.render(root, catalog)
            expected_count = sum(len(entry["outputs"]) for entry in entries)
            self.assertEqual(len(results), expected_count)
            by_path = {result["path"]: result for result in results}
            self.assertEqual(len(by_path), expected_count)
            for entry in entries:
                for role, output in entry["outputs"].items():
                    with self.subTest(entry=entry["id"], role=role):
                        path = root / "public" / output["path"].lstrip("/")
                        self.assertTrue(path.is_file(), output["path"])
                        data = path.read_bytes()
                        self.assertEqual(len(data), output["bytes"])
                        self.assertEqual(hashlib.sha256(data).hexdigest(), output["sha256"])
                        committed = ROOT / "public" / output["path"].lstrip("/")
                        self.assertEqual(committed.read_bytes(), data)
                        self.assertEqual(by_path[output["path"]]["id"], entry["id"])
                        self.assertEqual(by_path[output["path"]]["role"], role)
                        with Image.open(path) as image:
                            self.assertEqual(image.format, "JPEG")
                            self.assertEqual(list(image.size), output["size"])


if __name__ == "__main__":
    unittest.main()
