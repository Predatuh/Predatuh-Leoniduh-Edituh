"""DRIVE SWITCH (PLE 1.6.29): Tuning's Drive row sends what the engine's drive sets take, and its refusals have words."""
import os
import sys
import unittest

ROOT = os.path.join(os.path.dirname(__file__), '..')
sys.path.insert(0, os.path.join(ROOT, 'engine'))
import garagedrive as gdr                                  # noqa: E402


def page(f):
    return open(os.path.join(ROOT, 'ui/ple', f), encoding='utf-8').read()


class DriveSwitch(unittest.TestCase):
    def test_the_page_sends_drives(self):
        s = page('app.js')
        self.assertIn('garage.drives = drv; garage.experimental = true;', s)
        self.assertIn("case 'tn-drive': case 'tn-drive-undo':", s)
        for part in ("'cond', 'drives'].flatMap", "'trunks', 'drives'].reduce"):      # counted as edits
            self.assertIn(part, s)

    def test_the_refusals_have_words(self):
        s = page('errors.js')
        for c in ('no_drive_sets', 'bad_drive_set', 'drive_police_spec'):
            self.assertIn('"save_%s":' % c, s)

    def test_the_yosemite_and_the_elegy_can_go_rear_wheel_drive(self):
        for m in ('yosemite1500', 'elegy'):
            self.assertIn(0, [gdr.SETS[w][2] for w in gdr.choices(gdr.joaat(m))], m)


if __name__ == '__main__':
    unittest.main()
