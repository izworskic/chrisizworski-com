import unittest
from datetime import date
from viirs_local_benchmark import labels, match, evaluate

class LocalBenchmarkTests(unittest.TestCase):
    def test_observed_intensity_not_ambiguous_presence(self):
        base={"phenophase_id":498,"state":"MI","genus":"Acer","observation_date":"2025-10-10","phenophase_status":1,"site_id":1,"individual_id":2,"latitude":44.0,"longitude":-85.0}
        rows=[{**base,"intensity_value":"50-74%"},{**base,"individual_id":3,"intensity_value":"5-24%"},
              {**base,"individual_id":4,"intensity_value":""},{**base,"individual_id":5,"phenophase_status":0}]
        obs,_=labels(rows,date(2025,10,1),date(2025,10,31))
        self.assertEqual(len(obs),3)
        self.assertEqual(obs[("1",date(2025,10,10),"2")],{1})
        self.assertEqual(obs[("1",date(2025,10,10),"3")],{0})
    def test_no_future_same_day_or_stale_satellite(self):
        p={"site":"1","date":date(2026,10,20),"target":.5,"individuals":2}
        coords={"1":(44.,-85.)}
        bad=[{"available":date(2026,10,20),"oldest":date(2026,10,10),"ndvi":.5},
             {"available":date(2026,10,1),"oldest":date(2026,9,1),"ndvi":.9}]
        self.assertEqual(match([p],{"1":bad},coords)[0],[])
        good={"available":date(2026,10,17),"oldest":date(2026,10,1),"ndvi":.7}
        result,_=match([p],{"1":bad+[good]},coords)
        self.assertEqual(result[0]["ndvi"],.7)
        self.assertEqual(result[0]["age"],19)
    def test_insufficient_sample_never_scored(self):
        result=evaluate([])
        self.assertEqual(result["status"],"INSUFFICIENT_EVIDENCE")
        self.assertNotIn("scores",result)
        self.assertFalse(result["forecastEligible"])
    def test_fixed_temporal_holdout_scored_when_supported(self):
        rows=[]
        for year in (2024,2025,2026):
            for day in range(1,19):
                rows.append({"site":str(day%3),"date":date(year,10,day),"target":float(day%2),
                             "individuals":2,"latitude":44.+(day%3)/5,"ndvi":.8 if day%2==0 else .6,"age":15})
        result=evaluate(rows)
        self.assertEqual(result["status"],"EXPLORATORY_SCORED")
        self.assertEqual(result["holdout"]["siteDays"],18)
        self.assertFalse(result["forecastEligible"])

if __name__=="__main__":unittest.main()
