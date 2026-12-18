"""Predatuh's Leoniduh Edituh, 1.4.21: makes the Character swap card pictures (ui/art/people/<who>/<look>.webp, 320x180,
like Save Garage's car pictures) from each look's own 3D model, with render.html in the app's own viewer.

    python tools/people_pics/render.py [--only jason:cal,lucia:mandy] [--limit N] [--out ui/art/people]

Needs Playwright's Chromium (or Chrome) with WebGL. Skips pictures that are already made; writes index.json (who -> ids
with a picture) at the end."""
import argparse, base64, io, json, os, sys, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
W, H = 320, 180


def backdrop(w, h):
    """the car pictures' backdrop: radial-gradient(75% 75% at 50% 40%, #f3f4f7, #d9dce3)"""
    im = Image.new('RGB', (w, h))
    px = im.load()
    a, b = (0xf3, 0xf4, 0xf7), (0xd9, 0xdc, 0xe3)
    for y in range(h):
        for x in range(w):
            d = min(1.0, (((x - w * .5) / (w * .75)) ** 2 + ((y - h * .4) / (h * .75)) ** 2) ** .5)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * d) for i in range(3))
    return im


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--out', default=str(ROOT / 'ui/art/people'))
    ap.add_argument('--port', type=int, default=8765)
    ap.add_argument('--part', default='', help='k/n: only every n-th look, starting at k (to run several at once)')
    ap.add_argument('--no-index', action='store_true')
    a = ap.parse_args()
    out = Path(a.out)
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), partial(type('Q', (SimpleHTTPRequestHandler,), {'log_message': lambda *x: None}), directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    bd = backdrop(W * 2, H * 2)
    made = skipped = none = 0
    with sync_playwright() as p:
        proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
        br = p.chromium.launch(executable_path=os.environ.get('CHROME') or None,
                               args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
                               proxy={'server': proxy, 'bypass': '127.0.0.1,localhost'} if proxy else None)
        pg = br.new_page(viewport={'width': 640, 'height': 360})
        pg.on('pageerror', lambda e: print('page error:', e, file=sys.stderr))
        pg.goto(f'http://127.0.0.1:{a.port}/tools/people_pics/render.html')
        pg.wait_for_function('window.ready === true', timeout=120000)
        looks = pg.evaluate('window.list()')
        jobs = [(w, i) for w in ('jason', 'lucia') for i in looks.get(w, [])]
        if a.only:
            want = {tuple(x.split(':', 1)) for x in a.only.split(',')}
            jobs = [j for j in jobs if j in want] + [j for j in want if j not in jobs]
        if a.part:
            k, n = map(int, a.part.split('/'))
            jobs = jobs[k::n]
        if a.limit:
            jobs = jobs[:a.limit]
        t0 = time.time()
        for n, (who, lid) in enumerate(jobs, 1):
            f = out / who / f'{lid}.webp'
            if f.exists():
                skipped += 1
                continue
            url = pg.evaluate('([w, l]) => window.shot(w, l)', [who, lid])
            if not url:
                none += 1
                continue
            shot = Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1]))).convert('RGBA')
            im = bd.copy()
            im.paste(shot.resize(im.size, Image.LANCZOS), (0, 0), shot.resize(im.size, Image.LANCZOS))
            f.parent.mkdir(parents=True, exist_ok=True)
            im.resize((W, H), Image.LANCZOS).save(f, 'WEBP', quality=78, method=6)
            made += 1
            if n % 25 == 0:
                print(f'{n}/{len(jobs)} {time.time() - t0:.0f}s', flush=True)
        br.close()
    if a.no_index:
        print(f'made {made}, already there {skipped}, no model {none}')
        return
    idx = {w: sorted(x.stem for x in (out / w).glob('*.webp')) for w in ('jason', 'lucia') if (out / w).exists()}
    (out / 'index.json').write_text(json.dumps({'format': 'ple-people-pics/1', 'size': [W, H], 'looks': idx}, separators=(',', ':')))
    print(f'made {made}, already there {skipped}, no model {none}')


if __name__ == '__main__':
    main()
