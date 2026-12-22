"""GRADIENTS (PLE 1.6.21): a fade is one livery word; put on a car it takes the car's old livery off, and only that."""
import json
import os
import re
import sys
import unittest

ROOT = os.path.join(os.path.dirname(__file__), '..')
sys.path.insert(0, os.path.join(ROOT, 'engine'))
import garagemods as gm                                    # noqa: E402

FADES = re.findall(r"\{w: '([0-9a-f]{8})', name: '([^']+)'",
                   open(os.path.join(ROOT, 'ui/ple/app.js'), encoding='utf-8').read().split('const GRADS = [')[1].split('];')[0])


class Gradients(unittest.TestCase):
    def test_every_fade_is_a_livery_word_the_page_knows(self):
        j = json.load(open(os.path.join(ROOT, 'ui/ple/liveries.json'), encoding='utf-8'))
        known = {i[0] for i in j['items'] if i[2] == 'l'} | set(j['more'])
        loose = {w if isinstance(w, str) else '%08x' % w for w in gm.words(gm.LOOSE['livery'])}
        own = {w if isinstance(w, str) else '%08x' % w for w in gm.words(gm.MODS[0x0d4e5f4d]['livery'][0])}
        self.assertEqual(len(FADES), 4)
        for w, name in FADES:
            self.assertIn(w, known, name)
            self.assertIn(w, loose | own, name)


if __name__ == '__main__':
    unittest.main()
