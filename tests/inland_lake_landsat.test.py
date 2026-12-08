import unittest
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from inland_lake_landsat import summarize

class LandsatQualityTests(unittest.TestCase):
    def test_clear_water_temperature(self):
        raw=np.full((10,10),int(round((22+273.15-149)/.00341802)),dtype=np.uint16)
        qa=np.full((10,10),128,dtype=np.uint16)
        stqa=np.full((10,10),100,dtype=np.int16)
        mask=np.ones((10,10),dtype=bool)
        result=summarize(raw,qa,stqa,mask)
        self.assertEqual(result["status"],"candidate")
        self.assertAlmostEqual(result["median_f"],71.6,places=1)
        self.assertEqual(result["valid_pixels"],100)
    def test_cloud_land_ice_uncertainty_and_fill_are_excluded(self):
        raw=np.full((10,10),int(round((22+273.15-149)/.00341802)),dtype=np.uint16)
        qa=np.full((10,10),128,dtype=np.uint16)
        stqa=np.full((10,10),100,dtype=np.int16)
        mask=np.ones((10,10),dtype=bool)
        qa[:2,:]=0
        qa[2:4,:]=128+8
        qa[4:6,:]=128+32
        stqa[6:8,:]=300
        raw[8,:]=0
        self.assertEqual(summarize(raw,qa,stqa,mask)["status"],"insufficient-clear-water")
    def test_empty_interior(self):
        a=np.zeros((10,10),dtype=np.uint16)
        self.assertEqual(summarize(a,a,a,a.astype(bool))["status"],"insufficient-clear-water")

if __name__=="__main__":
    unittest.main()
