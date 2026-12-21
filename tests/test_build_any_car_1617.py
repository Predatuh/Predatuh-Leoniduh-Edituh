"""BUILD FROM ANY CAR (PLE 1.6.17): every car the parts editor can't change in the save still reports the parts its own
record holds (buildWords, no tracker or marker word) and whether a build of it can be kept in My Builds (buildWhy)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'engine'))
sys.path.insert(0, os.path.dirname(__file__))

import garage                                              # noqa: E402
from test_garage_remove import _make_phone_save, H         # noqa: E402


class BuildFromAnyCar(unittest.TestCase):
    def read(self):
        b = _make_phone_save([
            {'model': 'tulip', 'storage': 'pool', 'key': 0x2001, 'serial': 0x990001, 'plate': b'MOD  001'},
            {'model': 'comet7', 'storage': 'pool', 'key': 0, 'serial': 0x990002},
            {'model': 'ganado', 'storage': 'personal', 'key': 0x2003, 'serial': 0x990003, 'plate': b'J26 4B7 ',
             'street': True},
        ], tracked_serials=(0x990003,))
        return {v['model']: v for v in garage.read(b)['vehicles']}

    def test_stored_car_reports_its_parts(self):
        cars = self.read()
        pool = cars['%08x' % H['tulip']]
        self.assertFalse(pool['partsEdit'])
        self.assertIsNone(pool['buildWhy'])
        self.assertTrue(pool['buildWords'])
        bad = {'%08x' % w for w in garage.OMITTED_PARTS}
        for v in cars.values():
            self.assertFalse(set(v['buildWords'] or ()) & bad)

    def test_car_with_no_record_starts_stock(self):
        cars = self.read()
        norec = cars['%08x' % H['comet7']]
        self.assertIsNone(norec['buildWords'])
        self.assertIsNone(norec['buildWhy'])

    def test_parked_car_reports_too(self):
        parked = self.read()['%08x' % H['chavosxs']]
        self.assertTrue(parked['partsEdit'])
        self.assertIsNone(parked['buildWhy'])

    def test_edition_only_models_are_refused(self):
        for name in ('stanier55', 'dominatorbuggy'):
            self.assertTrue(garage.edition_copy(garage.J(name)))


if __name__ == '__main__':
    unittest.main()
