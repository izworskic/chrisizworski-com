import tempfile
import unittest
from pathlib import Path
import h5py
import numpy as np
from viirs_extract import digest, extract, inventory, summarize


class DiagnosticTests(unittest.TestCase):
    def test_qa_and_forest(self):
        raw = np.array([[6000, 8000, 9000, 9000, 9000, -15000, 9000, 9000, 9000, 9000]], dtype=np.int16)
        qa = np.array([[2048, 2048, 2048|256, 2048|16384, 4096, 2048, 2048, 2048, 2048|32768, 65535]], dtype=np.uint16)
        rank = np.array([[0,1,0,0,0,0,9,0,0,0]], dtype=np.int8)
        forest = np.ones(raw.shape); forest[0,7] = 0.3
        out = summarize(raw,qa,rank,forest,0.0001)
        self.assertEqual((out['forestPixels'],out['validPixels']), (9,2))
        self.assertAlmostEqual(out['meanNdvi'],0.7)
        self.assertFalse(out['forecastEligible'])
        self.assertAlmostEqual(summarize(raw,qa,rank,forest,10000)['meanNdvi'],0.7)

    def test_failures(self):
        raw = np.array([[6000]],dtype=np.int16)
        qa = np.array([[2048]],dtype=np.uint16)
        rank = np.array([[0]],dtype=np.int8)
        for forest, scale in [(np.ones((2,2)), .0001), (np.array([[np.nan]]), .0001), (np.ones((1,1)), 1)]:
            with self.assertRaises(ValueError): summarize(raw,qa,rank,forest,scale)
        self.assertIsNone(summarize(raw,qa,rank,np.zeros((1,1)),.0001)['meanNdvi'])

    def test_hdf5_roundtrip(self):
        # Synthetic test bytes only; not a NASA granule or scientific evidence.
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)/'synthetic.h5'; m = Path(tmp)/'mask.npy'
            with h5py.File(p,'w') as f:
                d=f.create_dataset('ndvi',data=np.array([[6000,8000]],dtype=np.int16))
                d.attrs['scale_factor']=.0001; d.attrs['add_offset']=0
                f['qa']=np.array([[2048,2048]],dtype=np.uint16); f['rank']=np.array([[0,1]],dtype=np.int8)
            np.save(m,np.ones((1,2)))
            self.assertEqual(len(inventory(p)['layers']),3)
            out=extract(p,m,'ndvi','qa','rank',digest(m),digest(p))
            self.assertAlmostEqual(out['meanNdvi'],.7)
            self.assertEqual(out['geometryStatus'],'UNVERIFIED')
            with self.assertRaises(ValueError): extract(p,m,'ndvi','qa','rank','wrong',digest(p))


if __name__ == '__main__': unittest.main()
