import json
import math
import unittest
from pathlib import Path
import importlib.util

spec = importlib.util.spec_from_file_location("runner", Path(__file__).with_name("rhmath-external-runner.py"))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
EXAMPLES = json.loads("[{\"title\":\"稀疏 Poisson 求解\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"scipy\",\"operation\":\"scipy_poisson\",\"parameters\":{\"size\":3,\"source\":1}}},{\"title\":\"非线性衰减拟合\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"scipy\",\"operation\":\"scipy_decay_fit\",\"parameters\":{\"times\":[0,1,2,3],\"values\":[2,1,0.5,0.25]}}},{\"title\":\"严格凸二次约束优化\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"scipy\",\"operation\":\"scipy_box_quadratic\",\"parameters\":{\"matrix\":[[2,0],[0,4]],\"linear\":[-4,4],\"lower\":[0,-0.5],\"upper\":[1,1]}}},{\"title\":\"随机森林二分类\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"scikit-learn\",\"operation\":\"sklearn_random_forest\",\"parameters\":{\"features\":[[0],[1],[2],[3],[4],[5],[6],[7],[8],[9],[10],[11],[12],[13],[14],[15],[16],[17],[18],[19]],\"labels\":[0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1],\"trees\":20,\"seed\":7}}},{\"title\":\"Cox 比例风险回归\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"statsmodels\",\"operation\":\"statsmodels_cox\",\"parameters\":{\"times\":[9,5,11,3,12,2,8,7,4,10,6,1],\"events\":[1,1,0,1,1,0,1,0,1,1,1,1],\"features\":[[0],[1],[1],[0],[0],[1],[1],[0],[1],[0],[0],[1]]}}},{\"title\":\"SMILES 分子描述符\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"rdkit\",\"operation\":\"rdkit_descriptors\",\"parameters\":{\"smiles\":\"CCO\"}}},{\"title\":\"仿射缺口全局序列比对\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"biopython\",\"operation\":\"biopython_alignment\",\"parameters\":{\"sequenceA\":\"ACGT\",\"sequenceB\":\"ACGT\"}}},{\"title\":\"滑窗结构相似性\",\"job\":{\"schema\":\"rhmath-external-job/1\",\"engine\":\"scikit-image\",\"operation\":\"skimage_ssim\",\"parameters\":{\"reference\":[[0,1,2,3,4,5,6],[1,2,3,4,5,6,7],[2,3,4,5,6,7,8],[3,4,5,6,7,8,9],[4,5,6,7,8,9,10],[5,6,7,8,9,10,11],[6,7,8,9,10,11,12]],\"candidate\":[[0,1,2,3,4,5,6],[1,2,3,4,5,6,7],[2,3,4,5,6,7,8],[3,4,5,6,7,8,9],[4,5,6,7,8,9,10],[5,6,7,8,9,10,11],[6,7,8,9,10,11,12]],\"peak\":255}}}]")

class ExternalEngineTests(unittest.TestCase):
    def test_examples(self):
        results = {}
        for example in EXAMPLES:
            job = example["job"]
            with self.subTest(operation=job["operation"]):
                r = runner.run(job)
                self.assertEqual(r["status"], "completed")
                self.assertEqual(len(r["canonicalJobSha256"]), 64)
                json.dumps(r, allow_nan=False)
                results[job["operation"]] = r["result"]
        self.assertAlmostEqual(results["scipy_poisson"]["grid"][1][1], .0625)
        self.assertAlmostEqual(results["scipy_decay_fit"]["rate"], math.log(2))
        self.assertEqual(results["scipy_box_quadratic"]["solution"], [1., -.5])
        self.assertGreaterEqual(results["sklearn_random_forest"]["accuracy"], .6)
        self.assertGreater(results["statsmodels_cox"]["hazardRatios"][0], 0)
        self.assertEqual(results["rdkit_descriptors"]["formula"], "C2H6O")
        self.assertEqual(results["biopython_alignment"]["score"], 8)
        self.assertAlmostEqual(results["skimage_ssim"]["ssim"], 1)

    def test_reject_invalid(self):
        job = EXAMPLES[0]["job"]
        for bad in [dict(job, operation="exec"), dict(job, engine="other"), dict(job, parameters={"size": 10000, "source": 1}), dict(job, parameters={"size": 3, "source": 1, "code": "print(1)"})]:
            with self.assertRaises(ValueError):
                runner.run(bad)

    def test_research_record(self):
        job = EXAMPLES[0]["job"]
        record = {"schema": "rhmath-research-record/1", "input": {"op": "external_engine_job", "job": job}, "result": {"manifest": job}}
        self.assertEqual(runner.run(record)["operation"], "scipy_poisson")
        record["input"]["job"] = dict(job, operation="exec")
        with self.assertRaises(ValueError):
            runner.run(record)

if __name__ == "__main__":
    unittest.main()
