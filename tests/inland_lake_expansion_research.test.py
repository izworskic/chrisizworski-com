import datetime as dt
import sys
import unittest
from urllib.parse import urlparse, parse_qs
from pathlib import Path
from shapely.geometry import Polygon, MultiPolygon, mapping
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from inland_lake_expansion_research import polygon_parts,component_report,beach_candidates,station_candidates,rtma_url,grid_contract,dnr_candidates,station_url,coverage_for_lake,dnr_inventory,station_inventory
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
    def test_full_day_coverage_and_freshness(self):
        latest=dt.datetime(2026,7,4,12,tzinfo=dt.timezone.utc)
        def cycles(missing=()):
            result=[]
            for i in range(24):
                t=(latest-dt.timedelta(hours=i)).isoformat()
                result.append({"requested_at":t,"ok":i not in missing,"result":{"valid_at":t,"samples":[{"lake":"Example"}]}})
            return result
        checked=latest+dt.timedelta(hours=1,minutes=30)
        self.assertTrue(coverage_for_lake(cycles(),"Example",checked)["coverage_only_qualified"])
        self.assertFalse(coverage_for_lake(cycles(range(5,9)),"Example",checked)["coverage_only_qualified"])
        self.assertFalse(coverage_for_lake(cycles([0]),"Example",checked)["coverage_only_qualified"])
        self.assertFalse(coverage_for_lake(cycles(),"Example",latest+dt.timedelta(hours=3))["coverage_only_qualified"])
        self.assertEqual(coverage_for_lake(cycles([4,8]),"Example",checked)["valid_hours"],22)
        with self.assertRaises(ValueError):coverage_for_lake(cycles()[:4],"Example",checked)
    def test_unfiltered_station_inventory_is_not_temperature(self):
        hdr="MonitoringLocationIdentifier,MonitoringLocationName,MonitoringLocationTypeName,LatitudeMeasure,LongitudeMeasure,HorizontalCoordinateReferenceSystemDatumName\n"
        rows=hdr+'A,Example,"Lake, Reservoir, Impoundment",44.605,-86.19,NAD83\nB,Other,Stream,44.61,-86.19,WGS84\n'
        result=station_inventory(rows,p)
        self.assertEqual(result["returned"],2)
        self.assertEqual(result["coordinate_inside_count"],1)
        self.assertIn("not temperature",result["status"])
    def test_dnr_inventory_reports_filtered_records(self):
        feature={"type":"Feature","properties":{"OBJECTID":9,"Title":"Example Lake State Park","ActivitiesTags":"Hiking;Swimming","LocationTypeTags":"State park","PageURL":"/recsearch/parks/example"},"geometry":{"type":"Point","coordinates":[-86.2,44.61]}}
        result=dnr_inventory({"type":"FeatureCollection","features":[feature]},p,[])
        self.assertEqual(result["returned"],1)
        self.assertEqual(len(result["qualifying"]),0)
        self.assertEqual(result["source_tag_examples"][0]["OBJECTID"],9)
    def test_current_dnr_path_and_lake_corroboration(self):
        a={"OBJECTID":3645,"Title":"South Higgins Lake State Park","ActivitiesTags":"Swimming, Hiking","LocationTypeTags":"State park","PageURL":"/recsearch/data/locations/parks/south-higgins-lake-state-park"}
        def f(a):return {"type":"Feature","properties":a,"geometry":{"type":"Point","coordinates":[-86.2,44.61]}}
        beaches=[{"id":216,"waterbody":"HIGGINS LAKE SOUTH HIGGINS STATE PARK BEACH"}]
        self.assertEqual(len(dnr_candidates({"type":"FeatureCollection","features":[f(a)]},p,beaches)),1)
        self.assertEqual(dnr_candidates({"type":"FeatureCollection","features":[f(a)]},p,[]),[])
        self.assertEqual(dnr_candidates({"type":"FeatureCollection","features":[f({**a,"PageURL":"/recsearch/data/locations/parks/../other"})]},p,beaches),[])
    def test_alternate_lake_type_and_wqx3_contract(self):
        stamp=dt.datetime(2026,7,4,12,tzinfo=dt.timezone.utc)
        u=urlparse(station_url(p,stamp,1095,"wqx3"))
        self.assertEqual(u.path,"/wqx3/Station/search")
        self.assertEqual(set(parse_qs(u.query)["siteType"]),{"Lake","Lake, Reservoir, Impoundment"})
        hdr="MonitoringLocationIdentifier,MonitoringLocationName,MonitoringLocationTypeName,LatitudeMeasure,LongitudeMeasure,HorizontalCoordinateReferenceSystemDatumName\n"
        rows=hdr+"A,Example,Lake,44.605,-86.19,NAD83\nB,Stream,Stream,44.605,-86.19,NAD83\n"
        self.assertEqual([r["id"] for r in station_candidates(rows,p)],["A"])
if __name__=="__main__":unittest.main()
