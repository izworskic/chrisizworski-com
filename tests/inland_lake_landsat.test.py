import unittest
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from inland_lake_landsat import summarize, extract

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
    def test_extract_preserves_geometric_denominator_with_nodata(self):
        import tempfile
        from unittest.mock import patch
        import rasterio
        from rasterio.transform import from_origin
        from rasterio.warp import transform_geom
        from shapely.geometry import box, mapping, shape
        transform=from_origin(600000,5000660,30,30)
        polygon=shape(transform_geom("EPSG:32616","EPSG:4326",
                                     mapping(box(600000,5000000,600660,5000660))))
        raw=np.zeros((22,22),dtype=np.uint16)
        raw[6:9,6:16]=int(round((22+273.15-149)/.00341802))
        arrays=(raw,np.full((22,22),128,dtype=np.uint16),np.full((22,22),100,dtype=np.uint16))
        with tempfile.TemporaryDirectory() as directory:
            assets={}
            for key,array in zip(("lwir11","qa_pixel","qa"),arrays):
                path=Path(directory)/(key+".tif")
                with rasterio.open(path,"w",driver="GTiff",width=22,height=22,
                                   count=1,dtype="uint16",crs="EPSG:32616",
                                   transform=transform,nodata=0) as ds:
                    ds.write(array,1)
                assets[key]={"href":str(path)}
            with patch("inland_lake_landsat.signed_asset",side_effect=lambda asset:asset["href"]):
                result=extract(polygon,{"assets":assets})
        self.assertEqual(result,{"status":"insufficient-clear-water",
                                 "valid_pixels":30,"interior_pixels":100})

    def test_empty_interior(self):
        a=np.zeros((10,10),dtype=np.uint16)
        self.assertEqual(summarize(a,a,a,a.astype(bool))["status"],"insufficient-clear-water")

if __name__=="__main__":
    unittest.main()
