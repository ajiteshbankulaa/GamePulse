import unittest
from analysis import backtest, trends, evidence


def series():
    return [dict(day=i, observed=60, n=100, measured=100, earned=12000, spent=5000,
                 buyers=20, path="repeat", build="v18", d1=d1, d7=d7, seconds=20000)
            for i in range(40) for d1,d7 in [(20,10),(80,70)]]


class Tests(unittest.TestCase):
    def test_walk_forward(self):
        rows = series()
        result = backtest(rows)
        self.assertEqual(result["players"], 5600)
        self.assertAlmostEqual(result["scores"][0], .24)
        self.assertLess(result["scores"][2], result["scores"][1])
        self.assertEqual(sum(x["n"] for x in result["calibration"]), result["players"])
        self.assertEqual(backtest(rows+[dict(rows[-1],day=54,d7=99)]), result)
        self.assertIsNone(backtest(rows[:8]))

    def test_economy(self):
        rows = series()
        self.assertFalse(any(t["flagged"] for t in trends(rows)))
        rows[-1]["spent"] = 45000
        latest = next(t for t in trends(rows) if t["metric"]=="spent")
        self.assertTrue(latest["flagged"])
        self.assertEqual(latest["baseline"],50)
        self.assertEqual(latest["ewma"],110)

    def test_maturity(self):
        rows = [dict(series()[0], observed=7)]
        docs = dict(evidence(rows, [], None, []))
        self.assertNotIn("v18 D7 retention",docs)
        self.assertIn("20 of 100",docs["v18 D1 retention"])


