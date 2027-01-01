# Pred's Mod Garage - GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
"""1.6.35: the four quick ones from Save Garage 1.70.0: crash warnings (#903), Moses' Sultan (#883), the drive sets' tire
grip, and a changed drive kept in My Builds and share codes (upstream tests test_sharedrive_170 / test_moses_sultan_170)."""
import pathlib
import struct
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth  # noqa: F401 (puts engine/ on the path)
import featurelib as fl
import garage as g
import garagedrive as gdr
import mybuilds
import standout
import standoutdata
import vehicleshare as vs
from money import joaat as J
from test_sharelivery_158 import M32, one_car_save, police_bison, words_of

VAMOS, KEY = 0xfd128dfd, '00001001'
SULTAN = (0x39da2754, 0x701f3482)


def set_of(b, key):
    recs = fl.payload(fl.Save(b).text(g.SEC_VEH), g.SEC_VEH)[g.K_RECORDS]
    rec = next(r for r in recs if r[g.K_REC_ID] & M32 == int(key, 16))
    return struct.unpack_from('<I', g._record_raw(rec), 20)[0]


class Drive(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plain = one_car_save(g.MODELS[VAMOS]['name'], vs.bases(VAMOS)[0][2])
        cls.awd = next(w for w in gdr.choices(VAMOS) if 0 < gdr.info(w)['share'] < 1000)
        cls.b, _ = g.apply(cls.plain, {'drives': [{'key': KEY, 'set': '%08x' % cls.awd}], 'experimental': True})

    def test_code_and_file_keep_the_drive(self):
        x = vs.export(self.b, KEY)
        self.assertEqual(vs.decode(x['code'])['drive'], '%08x' % self.awd)
        for entry in ({'code': x['code']}, {'car': vs.parse_file(vs.build_file([x['car']]))[0]}):
            out, log = g.apply(self.plain, {'shared': [dict(entry, replace=KEY)], 'experimental': True})
            key = next(e for e in log if e.get('step') == 'shared')['key']
            self.assertEqual(set_of(out, key), self.awd)
            self.assertEqual(words_of(out, key), x['car']['words'])

    def test_my_builds_keep_it_through_an_edit_and_a_code(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as d2:
            b = mybuilds.save_from(d, self.b, KEY)['builds'][0]
            self.assertEqual(b['car']['drive'], '%08x' % self.awd)
            b = mybuilds.update(d, b['id'], words=b['car']['words'][:-1])['builds'][0]
            self.assertEqual(b['car']['drive'], '%08x' % self.awd)
            self.assertEqual(mybuilds.import_code(d2, b['code'])['builds'][0]['car'], b['car'])
            out, log = g.apply(self.plain, {'shared': [{'car': b['car'], 'replace': KEY}], 'experimental': True})
            self.assertEqual(set_of(out, next(e for e in log if e.get('step') == 'shared')['key']), self.awd)

    def test_other_codes_are_as_before(self):
        self.assertNotIn('drive', vs.export(self.plain, KEY)['car'])
        x = vs.export(police_bison()[0], KEY)
        self.assertEqual(vs.decode(x['code'])['spec'], 'police')
        self.assertNotIn('drive', x['car'])

    def test_a_set_for_another_body_is_refused(self):
        car = vs.export(self.plain, KEY)['car']
        tall = next(w for w, x in gdr.SETS.items() if gdr.BODY.get(gdr.CLASS.get(x[0])) == 'tall')
        with self.assertRaises(fl.FeatureError):
            vs.check_car(dict(car, drive='%08x' % tall))
        with self.assertRaises(fl.FeatureError) as e:
            g.apply(self.plain, {'drives': [{'key': KEY, 'set': '%08x' % tall}], 'experimental': True})
        self.assertEqual(e.exception.args[0], 'bad_drive_set')

    def test_an_earlier_offer_still_saves(self):
        """A pick made in 1.6.34, whose donor the grip check no longer offers, isn't refused."""
        old = next(w for w in gdr.SETS if gdr.fits(VAMOS, w) and w not in gdr.choices(VAMOS))
        out, _ = g.apply(self.plain, {'drives': [{'key': KEY, 'set': '%08x' % old}], 'experimental': True})
        self.assertEqual(set_of(out, KEY), old)

    def test_the_rwd_yosemite(self):
        w = gdr.choices(J('yosemite1500') & M32)[0]
        self.assertEqual((gdr.info(w)['share'], g.model_label(J(gdr.info(w)['base']) & M32)), (0, 'Shifter'))


class Warnings(unittest.TestCase):
    def test_lists(self):
        self.assertIn(J('yougaxl'), g.CRASH_WARN_MODELS)
        self.assertIn(J('aleutian'), g.CRASH_WARN_POLICE_SPEC)
        self.assertIn(SULTAN, g.CRASH_WARN_CALL_STANDOUT)

    def test_sultan(self):
        r = standout.recipe(*SULTAN)
        b = g._standout_build(*SULTAN, r)
        self.assertEqual((b['preset'], b['upgrades'], len(r['parts']), len(r['children'])), (0x701f3482, [], 158, 32))
        self.assertEqual(len(standoutdata.RECIPES[SULTAN]['parts']), 168)
        self.assertEqual(list(standout.RECIPES), list(standoutdata.RECIPES))


if __name__ == '__main__':
    unittest.main()
