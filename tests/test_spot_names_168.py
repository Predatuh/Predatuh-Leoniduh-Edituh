# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""PLE 1.6.8 (Tanner, Dec 19 2026): a tester's save failed with "That spot isn't one a car can go in. Reload the page and
try again." and nothing said which car or garage. A spot refusal of an add now carries e.spot (its add number, the car,
the garage, the spot and why) and a detail "<car> → <garage>, spot <n>: <why>"; app.py passes e.spot to the page as
error.spot. A car the page placed itself (spotAuto) goes to another free spot when the one shown can't take it.
"""
import unittest

import synth  # noqa: F401  (adds engine/ to sys.path)
import featurelib as fl
import garage as g
import test_garage_standout as ts


class SpotNames(unittest.TestCase):
    setUp = ts.Standout.setUp
    pick = ts.Standout.pick

    def refused(self, save, choice, code='bad_spot'):
        with self.assertRaisesRegex(fl.FeatureError, '^%s$' % code) as cm:
            g.apply(save, choice)
        return cm.exception

    def plain(self):
        # an ordinary car the game parks in garages itself, with its own record
        return next('%08x' % h for h, m in g.MODELS.items() if m['tag'] == 'garage_seen' and g._donor(h, False) is not None
                    and h not in g.HELD_BACK and not m.get('edition'))

    def test_standout_in_edition_garage_names_car_and_garage(self):
        opts = {'experimental': True}
        owned, _ = g.apply(self.base, dict(opts, properties={'give': ['6b73f22b']}))
        e = self.refused(owned, dict(opts, add=[{'model': self.plain()}, dict(self.pick(*ts.GOLD), spot='6b73f22b:0')]))
        s = e.spot
        self.assertEqual(s['add'], 1)                                   # the second add of the request
        self.assertEqual(s['kind'], 'standout')
        self.assertEqual(s['car'], 'Tempesta')
        self.assertEqual(s['garage'], 'Port Gellhorn Station Garage')
        self.assertEqual(s['garageKind'], 'edition')
        self.assertEqual(s['spot'], 1)
        self.assertIn("it's an edition garage", s['why'])
        self.assertTrue(e.detail.startswith('Standout Tempesta → Port Gellhorn Station Garage, spot 1: '), e.detail)

    def test_plain_car_in_a_garage_the_save_lacks(self):
        e = self.refused(self.base, {'add': [{'model': self.plain(), 'spot': 'deadbeef:0'}]})
        self.assertEqual(e.spot['add'], 0)
        self.assertEqual(e.spot['kind'], 'car')
        self.assertEqual(e.spot['why'], 'the save has no such garage')
        self.assertIn('→ ', e.detail)

    def test_page_placed_spot_falls_back(self):
        # a spot picked by hand in a garage the save lacks is refused (above); the same spot placed by the page itself only
        # says where it showed the car, so another free indoor spot is used
        out, log = g.apply(self.base, {'add': [{'model': self.plain(), 'spot': 'deadbeef:0', 'spotAuto': True}]})
        after = g.read(out)
        self.assertEqual(len(after['vehicles']), len(self.garage['vehicles']) + 1)

    def test_other_refusals_untouched(self):
        e = self.refused(self.base, {'add': [{'model': 'zz'}]}, 'bad_request')
        self.assertIsNone(getattr(e, 'spot', None))


if __name__ == '__main__':
    unittest.main()
