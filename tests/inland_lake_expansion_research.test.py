import datetime as dt
import sys
import unittest
from pathlib import Path
from shapely.geometry import Polygon, MultiPolygon, mapping
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from inland_lake_expansion_research import polygon_parts,component_report,beach_candidates,station_candidates,rtma_url,grid_contract,dnr_candidates,station_url
p=Polygon([(-86.2,44.6),(-86.18,44.6),(-86.18,44.62),(-86.2,44.62)],holes=[[(-86.193,44.607),(-86.187,44.607),(-86.187,44.613),(-86.193,44.613)]])
class Tests(unittest.TestCase):
    def test_multipart_keeps_components_and_holes_separate(self):
        other=Polygon([(-86.16,44.6),(-86.15,44.6),(-86.15,44.61),(-86.16,44.61)])
        report=component_report(mapping(MultiPolygon([p,other])))
        self.assertEqual(len(report),2)
        self.assertEqual(report[0]["islands"],1)
        self.assertEqual(report[1]["islands"],0)
        self.assertTrue(all(r["outer_perimeter_m"]>0 for r in report))
    def test_beach_records_not_access(self):
        def feature(id,x,y):return {"geometry":{"type":"Point","coordinates":[x,y]},"properties":{"OBJECTID":id,"WaterbodyName":"Example","Description":"Beach"}}
        payload={"type":"FeatureCollection","features":[feature(1,-86.2,44.61),feature(2,-86.5,44.61)]}
        records=beach_candidates(payload,p)
        self.assertEqual([r["id"] for r in records],[1])
        self.assertEqual(records[0]["access"],"not verified")
        with self.assertRaises(ValueError):beach_candidates({**payload,"exceededTransferLimit":True},p)
    def test_station_inside_water_not_island_or_stream(self):
        hdr="MonitoringLocationIdentifier,MonitoringLocationName,MonitoringLocationTypeName,LatitudeMeasure,LongitudeMeasure,HorizontalCoordinateReferenceSystemDatumName\n"
        text=hdr+'A,Example,"Lake, Reservoir, Impoundment",44.605,-86.19,WGS84\nB,Island,"Lake, Reservoir, Impoundment",44.61,-86.19,WGS84\nC,Stream,Stream,44.605,-86.19,WGS84\n'
        self.assertEqual([r["id"] for r in station_candidates(text,p)],["A"])
    def test_grid_contract(self):
        cycle=dt.datetime(2026,7,4,12,tzinfo=dt.timezone.utc)
        tags={"GRIB_VALID_TIME":str(int(cycle.timestamp()))+" sec UTC","GRIB_ELEMENT":"WIND","GRIB_SHORT_NAME":"10-HTGL","GRIB_UNIT":"[m/s]"}
        self.assertTrue(grid_contract(tags,cycle))
        self.assertFalse(grid_contract({**tags,"GRIB_SHORT_NAME":"2-HTGL"},cycle))
        self.assertFalse(grid_contract({**tags,"GRIB_UNIT":"[kt]"},cycle))
        self.assertFalse(grid_contract(tags,cycle+dt.timedelta(hours=1)))
        self.assertIn("var_WDIR=on",rtma_url(cycle))
    def test_dnr_swimming_requires_exact_tag_and_official_link(self):
        a={"OBJECTID":1,"Title":"Example Lake State Park","ActivitiesTags":"Hiking, Swimming","LocationTypeTags":"State park","PageURL":"/recsearch/parks/example"}
        def f(a):return {"type":"Feature","properties":a,"geometry":{"type":"Point","coordinates":[-86.2,44.61]}}
        records=dnr_candidates({"type":"FeatureCollection","features":[f(a),f({**a,"ActivitiesTags":"Swimming prohibited"}),f({**a,"PageURL":"https://bad.example/recsearch/parks/example"})]},p,[{"id":3,"waterbody":"EXAMPLE LAKE STATE PARK BEACH"}])
        self.assertEqual(len(records),1)
        self.assertEqual(records[0]["egle_name_candidates"],[3])
        self.assertIn("not verified",records[0]["status"])
    def test_station_inventory_window(self):
        cycle=dt.datetime(2026,7,4,12,tzinfo=dt.timezone.utc)
        self.assertNotEqual(station_url(p,cycle),station_url(p,cycle,1095))
        with self.assertRaises(ValueError):station_url(p,cycle,90000)
if __name__=="__main__":unittest.main()
