import unittest
from viirs_sample_design import candidates, aggregate

def fixture():
    rows=[]
    for site in candidates():
        rows.append({"regionId":site,"status":"OUTSIDE_TILE"})
    first=[dict(r) for r in rows]
    selected=[r for r in first if r["regionId"].startswith("cen:")][:3]
    for r in selected:
        r.update(status="DIAGNOSTIC_ONLY",forestPixels=50,validPixels=30,samplePixels=441,meanNdvi=.6,
                 mask={"destinationShape":[21,21],"forestFractionSha256":"a"*64})
    meta={"product":"VJ113A1","platform":"JPSS-1","windowStart":"2025-09-30","windowEnd":"2025-10-15",
          "productionTime":"2025-10-17 15:51:17.000","forestMaskStatus":"EXPLORATORY_ALIGNED"}
    return [{**meta,"tile":"h11v04","sha256":"1"*64,"rows":first},
            {**meta,"tile":"h12v04","sha256":"2"*64,"rows":rows}]

class GridTests(unittest.TestCase):
    def test_fixed_geometry(self):
        self.assertEqual(len(candidates()),136)
        self.assertEqual(len(set(candidates().values())),136)
        self.assertEqual(candidates()["cen:n+0:e+0"],(43.80,-84.65))
        self.assertEqual(candidates()["wup:n+0:e+0"],(46.8,-89.73))
        for region in ("cen","nwl","swl","sel"):
            self.assertEqual(sum(k.startswith(region+":") for k in candidates()),25)
    def test_gate_and_missing_not_zero(self):
        result=aggregate(fixture())
        cen=next(r for r in result["regions"] if r["regionId"]=="cen")
        self.assertEqual(cen["status"],"DIAGNOSTIC_ONLY")
        self.assertAlmostEqual(cen["siteMeanNdvi"],.6)
        self.assertFalse(result["forecastEligible"])
        for r in result["regions"]:
            if r["regionId"]!="cen": self.assertIsNone(r["siteMeanNdvi"])
    def test_coverage_fails_closed(self):
        g=fixture()
        next(r for r in g[0]["rows"] if r.get("validPixels")==30)["validPixels"]=2
        cen=next(r for r in aggregate(g)["regions"] if r["regionId"]=="cen")
        self.assertIsNone(cen["siteMeanNdvi"])
    def test_duplicate_and_mixed_cohort_rejected(self):
        g=fixture()
        g[0]["rows"].append(g[0]["rows"][0])
        with self.assertRaises(ValueError): aggregate(g)
        g=fixture();g[1]["windowEnd"]="2026-10-15"
        with self.assertRaises(ValueError): aggregate(g)

if __name__=="__main__": unittest.main()
