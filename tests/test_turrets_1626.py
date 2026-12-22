"""TURRETS (PLE 1.6.26): every turret the page offers is a real part, and goes on and comes off a '20 Marshall."""
import json
import os
import pathlib
import re
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
sys.path.insert(0, str(ROOT / 'engine'))
import savedit                                              # noqa: E402
import test_vehicle_share as tv                             # noqa: E402
import vehicleshare as vs                                   # noqa: E402

APP = (ROOT / 'ui/ple/app.js').read_text(encoding='utf-8')
WORDS = re.findall(r"\['([0-9a-f]{8})', '([0-9a-f]{8})',", APP.split('const TURRETS = [')[1].split(']];')[0] + ']')
BIG = '7d49571e'


class Turrets(unittest.TestCase):
    def test_the_big_apc_turret_is_offered_first(self):
        self.assertEqual(WORDS[0], (BIG, '2189d250'))
        self.assertEqual(len({w for w, _ in WORDS}), 7)

    def test_each_goes_on_and_off(self):
        for w, _ in WORDS:
            b = tv.car_save()
            on = savedit.apply(b, {'garage': {'parts': [{'key': '00001001', 'add': [w], 'remove': []}], 'experimental': True}})
            on = on[0] if isinstance(on, tuple) else on
            self.assertIn(w, vs.export(on, tv.KEY)['car']['words'])
            off = savedit.apply(on, {'garage': {'parts': [{'key': '00001001', 'add': [], 'remove': [w]}], 'experimental': True}})
            off = off[0] if isinstance(off, tuple) else off
            self.assertEqual(vs.export(off, tv.KEY)['car']['words'], vs.export(b, tv.KEY)['car']['words'])


if __name__ == '__main__':
    unittest.main()
