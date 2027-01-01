"""LIVERIES FROM SPECIAL CARS (PLE 1.6.38 five of them, 1.6.39 all): each named under its car, by the standout car's name."""
import json
import os
import sys
import unittest

ROOT = os.path.join(os.path.dirname(__file__), '..')
sys.path.insert(0, os.path.join(ROOT, 'engine'))
sys.path.insert(0, os.path.dirname(__file__))
import garagemods as gm                                    # noqa: E402
import garagevariants as gv                                # noqa: E402
import standoutdata as sd                                  # noqa: E402

WANT = {'87caec37': ('3944d5a0', 'Dragon Gate Furia'), '7ac84eb7': ('4ee74355', 'Royal Ruby Emerus'),
        'c3ee11fc': ('59e0fbf3', "Trippin' Picador"), '2fbc736c': ('1779bdf3', 'Circles of Hell Youga (Death Metal)'),
        'a43a1d69': ('f3a5f200', 'Offroad Skin')}




class SpecialLiveries(unittest.TestCase):
    def setUp(self):
        self.j = json.load(open(os.path.join(ROOT, 'ui/ple/liveries.json'), encoding='utf-8'))

    def test_listed_once_by_name_under_its_car(self):
        for w, (model, name) in WANT.items():
            self.assertIn([w, model, 'l', name], self.j['items'])
            self.assertNotIn(w, self.j['more'])

    def test_the_standout_cars_wear_them(self):
        known = {i[0] for i in self.j['items'] if i[2] == 'l'} | set(self.j['more'])
        recipes = {(m, r['name']): r for t in (sd.RECIPES, gv.STANDOUTS) for (m, _p), r in t.items()}
        for w, (model, name) in WANT.items():
            if w == 'a43a1d69':
                continue
            r = recipes[(int(model, 16), name.split(' (')[0])]
            self.assertEqual([p for p in ('%08x' % x for x in r['parts']) if p in known], [w], name)

    def test_every_standout_livery_is_listed_by_its_cars_name(self):
        liv = {i[0] for i in self.j['items'] if i[2] == 'l'} | set(self.j['more'])
        rows = {(i[0], i[1]): i[3] for i in self.j['items'] if i[2] == 'l'}
        grads = {'7516ec78', '296e90ba', '3d9f4119', 'efdf259a'}          # in the Gradients tab
        n = 0
        for t in (sd.RECIPES, gv.STANDOUTS):
            for (m, _p), r in t.items():
                ws = [w for w in ('%08x' % p for p in r['parts']) if w in liv and w not in grads]
                self.assertLessEqual(len(ws), 1, r['name'])
                if ws:
                    self.assertIn(r['name'], rows.get((ws[0], '%08x' % m), ''), r['name'])
                    n += 1
        self.assertEqual(n, 115)
        keys = [tuple(i[:3]) for i in self.j['items']]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertNotIn('4488c076', {i[0] for i in self.j['items']})      # the stock word is no livery

    def test_shop_livery_words(self):
        loose = {x if isinstance(x, str) else '%08x' % x for x in gm.words(gm.LOOSE['livery'])}
        own = {x if isinstance(x, str) else '%08x' % x for x in gm.words(gm.MODS[0x1779bdf3]['livery'][0])}
        self.assertLessEqual(set(WANT), loose | own)


if __name__ == '__main__':
    unittest.main()
