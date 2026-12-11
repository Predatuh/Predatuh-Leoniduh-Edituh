"""PS5 parts from a decrypted folder (Predatuh): a save decrypted on GarlicSaves' website and opened here as the bare
SARC file has no PS5 download on this computer. The player gives the .zip GarlicSaves' decrypt made; its sce_sys,
chives.dat and chives.json are kept for that slot, and the Decrypted PS5 folder export works from them, with the edited
save in. Encrypting here still needs a PS5 download, and says so."""
import pathlib
import sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import io
import unittest
import zipfile
from tempfile import TemporaryDirectory

import test_encrypted_saves as T
from test_encrypted_saves import Backend, image, KEYSTONE, ZERO
from test_platforms import money_jsav
import app


def garlic_zip(top_name='sdimg_SAVEDATASARC0003', jsav=None, wrap=True):
    """The .zip of a decrypted folder, as GarlicSaves' decrypt gives it."""
    with TemporaryDirectory() as src, TemporaryDirectory() as d:
        (pathlib.Path(src) / top_name).write_bytes(image())
        top = pathlib.Path(Backend(jsav or money_jsav()).decrypt(str(pathlib.Path(src) / top_name), d))
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as z:
            for f in sorted(top.rglob('*')):
                if f.is_file():
                    rel = f.relative_to(top.parent if wrap else top).as_posix()
                    z.writestr(rel, f.read_bytes())
        return buf.getvalue()


class PartsImport(unittest.TestCase):
    setUp, call = T.Api.setUp, T.Api.call

    def open_bare(self, name='SARC0003', jsav=None):
        code, st = self.call('POST', '/api/local-open?name=' + name, jsav or money_jsav())
        self.assertEqual(code, 200, st)
        return st['selectionId']

    def test_no_parts_says_how(self):
        self.open_bare()
        code, out = self.call('GET', '/api/local-export/ps5-folder')
        self.assertEqual(code, 409, out)
        self.assertIn('decrypted .zip', out['detail'])

    def test_garlic_zip_makes_the_folder_export_work(self):
        for wrap in (True, False):
            with self.subTest(wrap=wrap):
                sel = self.open_bare()
                code, out = self.call('POST', '/api/local-enc/parts?selectionId=' + sel, garlic_zip(wrap=wrap))
                self.assertEqual(code, 200, out)
                self.assertEqual(out['parts']['account'], ZERO)
                kept = app.imported_parts('SARC0003')
                self.assertEqual(sorted(p.name for p in kept.iterdir()), ['chives.dat', 'chives.json', 'sce_sys'])
                code, data = self.call('GET', '/api/local-export/ps5-folder')
                self.assertEqual(code, 200, data)
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    names = set(z.namelist())
                    self.assertIn('sdimg_SAVEDATASARC0003/SARC0003', names)
                    self.assertEqual(z.read('sdimg_SAVEDATASARC0003/sce_sys/keystone'), KEYSTONE)
                    self.assertIn('sdimg_SAVEDATASARC0003/chives.dat', names)
                # encrypting here needs an encrypted copy, which a decrypted zip doesn't have: said plainly
                code, out = self.call('POST', '/api/local-enc/attach-ps5', {'selectionId': sel})
                self.assertEqual(code, 409, out)
                self.assertIn('GarlicSaves', out['detail'])
                self.call('POST', '/api/local-close', {'selectionId': sel})

    def test_another_slots_zip_is_refused(self):
        sel = self.open_bare()
        code, out = self.call('POST', '/api/local-enc/parts?selectionId=' + sel, garlic_zip('sdimg_SAVEDATASARC0005'))
        self.assertEqual(code, 409, out)
        self.assertIn('another save', out['detail'])
        self.assertIsNone(app.imported_parts('SARC0003'))

    def test_not_a_zip(self):
        sel = self.open_bare()
        code, out = self.call('POST', '/api/local-enc/parts?selectionId=' + sel, image())
        self.assertEqual(code, 409, out)
        code, out = self.call('POST', '/api/local-enc/parts?selectionId=wrong', garlic_zip())
        self.assertNotEqual(code, 200)
