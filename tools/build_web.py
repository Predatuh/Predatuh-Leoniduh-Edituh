# Predatuh's Leoniduh Edituh - GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
"""LEONIDUH ONLINE (Dec 15): builds the phone website into one folder of static files (GitHub Pages serves it; see
.github/workflows/web.yml).

The website is the app's own page (ui/) with web/ple-web.js in front of it, which answers the page's /api/ calls in the
browser. What the car pages read with no save open (Build mode: the model catalogue, shop and upgrade lists, donors,
the 3D model settings) is taken from the engine itself here: it starts engine/main.py with an empty data folder, asks
it, and writes the answers to ple-web/data/. So the website always has exactly the options of the app it was built
from.

    python tools/build_web.py [--out web_out]
"""
import argparse
import http.cookiejar
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAPS = {                       # file name -> the engine's answer (the same calls the page makes in Build mode)
    'state': '/api/state',
    'settings': '/api/community/settings',
    'garage': '/api/garage?file=__workbench__',
    'models3d': '/api/models3d',
    'donors': '/api/garage/donors',
}


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def snapshots(out):
    port, token = free_port(), secrets.token_hex(24)
    data = tempfile.mkdtemp(prefix='ple-web-data-')
    env = dict(os.environ, SAVEGARAGE_DATA=data, SAVEGARAGE_NO_BROWSER='1', SAVEGARAGE_TOKEN=token, PYTHONIOENCODING='utf-8')
    eng = subprocess.Popen([sys.executable, str(ROOT / 'engine' / 'main.py'), '--port', str(port), '--no-browser'],
                           cwd=str(ROOT), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        jar = http.cookiejar.CookieJar()
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar), urllib.request.ProxyHandler({}))
        base = 'http://127.0.0.1:%d' % port
        for i in range(120):                            # the engine takes a moment to start
            try:
                op.open('%s/?sg_token=%s' % (base, token), timeout=5).read()
                break
            except OSError:
                if eng.poll() is not None:
                    raise SystemExit('the engine stopped:\n' + eng.stdout.read().decode('utf-8', 'replace')[-3000:])
                time.sleep(0.5)
        else:
            raise SystemExit('the engine did not start')
        for name, path in SNAPS.items():
            got = json.loads(op.open(base + path, timeout=120).read().decode('utf-8'))
            if isinstance(got, dict) and got.get('error'):
                raise SystemExit('%s answered %s' % (path, got))
            (out / (name + '.json')).write_text(json.dumps(got, ensure_ascii=False, separators=(',', ':')), 'utf-8')
            print('  %-9s %8d bytes' % (name, (out / (name + '.json')).stat().st_size))
    finally:
        eng.terminate()
        try:
            eng.wait(10)
        except subprocess.TimeoutExpired:
            eng.kill()
        shutil.rmtree(data, ignore_errors=True)


def models(out):
    """Every model's name and stock preset (what mybuilds.from_parts puts in a build made with no save open)."""
    code = r'''
import json, sys
import garage as g, garagestock as gs
out = {}
for mh in g.MODELS:
    st = gs.STOCK.get(mh)
    st = st if isinstance(st, dict) else {}
    out['%08x' % mh] = {'label': g.model_label(mh), 'preset': '%08x' % (st.get('preset') or 0)}
sys.stdout.write(json.dumps(out, separators=(',', ':')))
'''
    env = dict(os.environ, PYTHONPATH=os.pathsep.join(str(ROOT / p) for p in ('engine', 'engine/workers', 'vendor')),
               SAVEGARAGE_DATA=tempfile.mkdtemp(prefix='ple-web-m-'), PYTHONIOENCODING='utf-8')
    got = subprocess.run([sys.executable, '-c', code], cwd=str(ROOT), env=env, capture_output=True, check=True).stdout
    m = json.loads(got)
    (out / 'models.json').write_text(json.dumps(m, separators=(',', ':')), 'utf-8')
    print('  models    %8d models' % len(m))


def index_html(ui_index, version):
    """ui/index.html with the website's script first, the phone layout and the website's title."""
    s = ui_index.read_text('utf-8')
    head = ('  <script src="ple-web/ple-web.js?v=%s"></script>\n' % version)
    s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + head, 1)
    s = s.replace('<title>Predatuh’s Leoniduh Edituh</title>',
                  '<title>Leoniduh Online · Predatuh’s Leoniduh Edituh</title>\n'
                  '  <meta name="description" content="Build GTA VI cars on your phone with Predatuh’s Leoniduh Edituh: the same Mod shop and Tuning, then open the build in the desktop app.">', 1)
    css = '  <link rel="stylesheet" href="ple/mobile.css">\n  <link rel="stylesheet" href="ple-web/ple-web.css?v=%s">\n' % version
    s = s.replace('  <script type="importmap">', css + '  <script type="importmap">', 1)
    s = s.replace('  <script defer src="ple/app.js"></script>', '  <script defer src="ple/app.js?v=%s"></script>\n  <script defer src="ple/mobile.js"></script>' % version, 1)
    if 'ple-web.js' not in s or 'mobile.css' not in s or 'mobile.js' not in s:
        raise SystemExit('ui/index.html changed: tools/build_web.py could not put the website parts in')
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(ROOT / 'web_out'))
    a = ap.parse_args()
    out = Path(a.out)
    if out.exists():
        shutil.rmtree(out)
    version = json.loads((ROOT / 'ple.json').read_text('utf-8'))['version']
    print('Leoniduh Online %s -> %s' % (version, out))
    # the page's files, less what the website never opens: the classic editor and its translations, the teleport
    # map (it needs a save) and the PS5 tutorial's pictures (the tutorial isn't on the website)
    skip = {ROOT / 'ui' / x for x in ('i18n', 'map', 'map3d', 'classic.html', 'i18n.js', 'ple/tutorial')}

    def ignore(folder, names):
        return [n for n in names if Path(folder) / n in skip or n == '__pycache__' or n.endswith('.map')]
    shutil.copytree(ROOT / 'ui', out, ignore=ignore)
    (out / 'ple-web' / 'data').mkdir(parents=True)
    for f in ('ple-web.js', 'ple-web.css'):
        shutil.copy2(ROOT / 'web' / f, out / 'ple-web' / f)
    (out / 'index.html').write_text(index_html(ROOT / 'ui' / 'index.html', version), 'utf-8')
    snapshots(out / 'ple-web' / 'data')
    models(out / 'ple-web' / 'data')
    (out / '.nojekyll').write_text('', 'utf-8')          # GitHub Pages: serve every file as it is
    (out / '404.html').write_text('<!doctype html><meta http-equiv="refresh" content="0; url=./">', 'utf-8')
    print('done')


if __name__ == '__main__':
    main()
