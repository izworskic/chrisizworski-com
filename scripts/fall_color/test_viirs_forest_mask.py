import unittest
import numpy as np
from rasterio.io import MemoryFile
from rasterio.transform import from_origin
from viirs_forest_mask import fractions, SINUSOIDAL, is_tiff

class ForestFractionTests(unittest.TestCase):
    def test_classic_and_big_tiff_headers(self):
        for sig in ("49492a00","4d4d002a","49492b00","4d4d002b"):
            self.assertTrue(is_tiff(bytes.fromhex(sig)))
        for sig in (b"",b"II*"+bytes([92])+b"x00",b"<html>"):
            self.assertFalse(is_tiff(sig))

    def test_native_alignment_and_unknown(self):
        # Four 480m destination cells; 16x16 source cells per footprint.
        a=np.full((64,64),41,dtype=np.uint8)
        a[16:32,32:48]=43
        a[32:48,16:32]=82
        a[32:48,32:48]=0
        with MemoryFile() as mem:
            with mem.open(driver="GTiff",width=64,height=64,count=1,dtype="uint8",
                          crs=SINUSOIDAL,transform=from_origin(0,1920,30,30)) as dst:
                dst.write(a,1)
            with mem.open() as src:
                mask,receipt=fractions(src,np.array([720.,1200.]),np.array([1200.,720.]),480.)
                np.testing.assert_allclose(mask,[[1,1],[0,0]],atol=1e-5)
                self.assertEqual(receipt["incompleteCoveragePixels"],1)
                self.assertEqual(receipt["thresholdCounts"]["0.8"],2)
                self.assertEqual(receipt["destinationShape"],[2,2])
    def test_reject_large_window(self):
        with MemoryFile() as mem:
            with mem.open(driver="GTiff",width=64,height=64,count=1,dtype="uint8",
                          crs=SINUSOIDAL,transform=from_origin(0,1920,30,30)) as dst:
                dst.write(np.full((64,64),41,dtype=np.uint8),1)
            with mem.open() as src:
                with self.assertRaises(ValueError):
                    fractions(src,np.arange(22)*480.,np.array([720.]),480.)

if __name__=="__main__":
    unittest.main()
