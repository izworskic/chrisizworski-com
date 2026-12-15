import sys
import unittest
from pathlib import Path
from shapely.geometry import Polygon, Point, box
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from inland_lake_wind_fetch import direct_fetch, sample_lake

class FetchTests(unittest.TestCase):
    def test_rectangle_direction_and_tangency(self):
        p=box(0,0,1000,500)
        self.assertAlmostEqual(direct_fetch(p,Point(0,250),90),1000)
        self.assertEqual(direct_fetch(p,Point(0,250),270),0)
        self.assertAlmostEqual(direct_fetch(p,Point(500,0),0),500)
        self.assertIsNone(direct_fetch(p,Point(0,250),0))

    def test_island_stops_ray(self):
        p=Polygon([(0,0),(1000,0),(1000,500),(0,500)],holes=[[(300,200),(400,200),(400,300),(300,300)]])
        self.assertAlmostEqual(direct_fetch(p,Point(0,250),90),300)
        self.assertAlmostEqual(direct_fetch(p,Point(0,100),90),1000)

    def test_peninsula_first_contact_not_far_shore(self):
        p=Polygon([(0,0),(1000,0),(1000,500),(600,500),(600,200),(400,200),(400,500),(0,500)])
        self.assertAlmostEqual(direct_fetch(p,Point(0,300),90),400)
        self.assertAlmostEqual(direct_fetch(p,Point(0,100),90),1000)

    def test_invalid_input_and_bounded_sampling(self):
        with self.assertRaises(ValueError): direct_fetch(box(0,0,10,10),Point(5,5),90)
        with self.assertRaises(ValueError): direct_fetch(box(0,0,10,10),Point(0,5),-1)
        geom={"type":"Polygon","coordinates":[[[-86.2,44.6],[-86.18,44.6],[-86.18,44.62],[-86.2,44.62],[-86.2,44.6]]]}
        report=sample_lake(geom,sites=12)
        self.assertEqual(len(report["sites"]),12)
        self.assertGreater(report["positive_rays"],0)
        with self.assertRaises(ValueError): sample_lake(geom,sites=49)
if __name__=="__main__":
    unittest.main()
