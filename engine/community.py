# Predatuh's Leoniduh Edituh - GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
"""COMMUNITY BUILDS: the app's side of the community server (community/worker.js, a Cloudflare Worker).

The page never talks to the server itself: it asks the engine (/api/community/...), and the engine adds this PC's
install id (a random id made on first use, kept in <DATA>/community.json) and, on the owner's PC, the admin key (on a
mod's PC, the mod key the owner gave them).

USAGE NUMBERS (Dec 12, version 3 of the server): once a day the engine says hello (only the install id) and it counts a build made in My Builds (only the car's model), for the owner's Admin page: daily and new
users, builds made and posted. Off when the player turns "Count this PC in the app's usage numbers" off in Settings.
Builds travel as Save Garage vehicle share codes (SGV1-...): a build from the server is decoded and checked here
(vehicleshare.read, check_car, catalogue_check) before the page can put it in a save, the same checks an imported code
gets. Nothing here writes a save.

Also here: BUILD PICTURES (a player's own screenshot for a build, <DATA>/build-art/, or ones shipped in ui/art/builds/)
and FAVORITES (garage cars and builds the player starred, <DATA>/favorites.json).
"""
import base64
import json
import os
import re
import secrets
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote, unquote, urlencode

import featurelib as fl
import vehicleshare

UA = 'PredatuhLeoniduhEdituh-community'
_LOCK = threading.Lock()
_PHOTOS = {}            # id -> (bytes, type, time): a small cache of community pictures
_COMPAT = {}            # 'v' -> (answer, time)
HEX8 = re.compile(r'^[0-9a-f]{8}$')
BID = re.compile(r'^[0-9a-f]{10}$')
KIT = re.compile(r'^[a-z0-9_-]{1,24}$')


class Refused(Exception):
    def __init__(self, code, detail=None):
        super().__init__(code)
        self.code, self.detail = code, detail


# ------------------------------------------------------------------ settings
def _file(data_dir):
    return Path(data_dir) / 'community.json'


def _read(data_dir):
    try:
        d = json.loads(_file(data_dir).read_text('utf-8'))
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _write(data_dir, d):
    f = _file(data_dir)
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix('.tmp')
    tmp.write_text(json.dumps(d, indent=1), 'utf-8')
    os.replace(tmp, f)


def _conf(data_dir):
    with _LOCK:
        d = _read(data_dir)
        if not re.fullmatch(r'[0-9a-f]{32}', str(d.get('install') or '')):
            d['install'] = secrets.token_hex(16)
            _write(data_dir, d)
        return d


def server_url(data_dir, ple):
    u = str(_read(data_dir).get('url') or (ple or {}).get('community') or '').strip().rstrip('/')
    return u if re.fullmatch(r'https://[A-Za-z0-9.-]+(:\d+)?(/[A-Za-z0-9._~/-]*)?|http://127\.0\.0\.1:\d+', u) else ''


def public_settings(data_dir, ple):
    d = _conf(data_dir)
    return {'url': server_url(data_dir, ple), 'maker': d.get('maker') or '', 'admin': bool(d.get('adminKey')),
            'customUrl': bool(d.get('url')), 'mod': bool(d.get('modKey')), 'modName': d.get('modName') or '',
            'count': d.get('count') is not False,
            # the Tutorial pop-up when the app opens (Dec 14), until the player ticks "Don't show the tutorial again"; kept in
            # this PC's data folder, as the window's own storage doesn't last from one start to the next
            'tutorialPopup': d.get('tutorialPopup') is not False,
            # the version whose What's new the page showed last (Dec 14): it shows a version's changes once, after an update
            'seenVersion': d.get('seenVersion') if re.fullmatch(r'\d{1,4}\.\d{1,4}\.\d{1,4}', str(d.get('seenVersion') or '')) else None,
            # Settings → Look (1.1.7): kept here, as the window's own storage doesn't last from one start to the next
            'theme': theme(data_dir),
            # Home's platform choice (1.2.0 PS5 / Xbox; 1.3.9 the PC launchers too) and the Xbox flow's one-time
            # "experimental" tick
            'platform': d.get('platform') if d.get('platform') in PLATFORMS else 'ps5', 'xboxAck': d.get('xboxAck') is True}


# Home's choices (1.3.9, Dec 16): the consoles, then the PC launchers the engine reads (Save Garage's platforms.py, vodka.py)
PLATFORMS = ('ps5', 'xbox', 'vodka', 'victory', 'whiplash', 'pcport')


THEME = re.compile(r'(?:|gator|sunset|lights|flat-(?:dark|light|amoled|slate|graphite|midnight|forest|crimson|sand|contrast))')


def theme(data_dir):
    """The look picked in Settings ('' = Neon Vice), or '' for anything not a known theme."""
    t = str(_conf(data_dir).get('theme') or '')
    return t if THEME.fullmatch(t) else ''


MODKEY = re.compile(r'^mod-[A-Za-z0-9]{32}$')


def set_settings(data_dir, ple, body):
    with _LOCK:
        d = _read(data_dir)
        if 'maker' in body:
            d['maker'] = ' '.join(str(body.get('maker') or '').split())[:24]
        if 'adminKey' in body:
            k = str(body.get('adminKey') or '').strip()
            if k and not re.fullmatch(r'[A-Za-z0-9_-]{16,128}', k):
                raise Refused('bad_admin_key')
            d['adminKey'] = k
        if 'url' in body:
            d['url'] = str(body.get('url') or '').strip()[:200]
        if 'count' in body:
            d['count'] = body.get('count') is not False
        if 'tutorialPopup' in body:
            d['tutorialPopup'] = body.get('tutorialPopup') is not False
        if 'platform' in body and body.get('platform') in PLATFORMS:
            d['platform'] = body.get('platform')
        if 'xboxAck' in body:
            d['xboxAck'] = body.get('xboxAck') is True
        if 'theme' in body and THEME.fullmatch(str(body.get('theme') or '')):
            d['theme'] = str(body.get('theme') or '')
        if 'seenVersion' in body and re.fullmatch(r'\d{1,4}\.\d{1,4}\.\d{1,4}', str(body.get('seenVersion') or '')):
            d['seenVersion'] = str(body['seenVersion'])
        _write(data_dir, d)
    if 'modKey' in body:                         # a mod key the owner gave this player: checked with the server first
        k = str(body.get('modKey') or '').strip()
        name = ''
        if k:
            if not MODKEY.fullmatch(k):
                raise Refused('bad_mod_key')
            try:
                name = str(_call(data_dir, ple, 'GET', '/mod/me', headers={'X-PLE-Mod': k}).get('name') or '')[:32]
            except Refused as e:
                raise Refused('bad_mod_key' if e.code in ('not_mod', 'not_admin') else e.code, e.detail)
        with _LOCK:
            d = _read(data_dir)
            d['modKey'], d['modName'] = k, name
            _write(data_dir, d)
    return public_settings(data_dir, ple)


# ------------------------------------------------------------------ talking to the server
def _call(data_dir, ple, method, path, body=None, raw=False, timeout=20, headers=None):
    base = server_url(data_dir, ple)
    if not base:
        raise Refused('community_off')
    d = _conf(data_dir)
    h = {'User-Agent': UA, 'X-PLE-Install': d['install'], 'Accept': 'application/json'}
    if d.get('adminKey'):
        h['X-PLE-Admin'] = d['adminKey']
    elif d.get('modKey'):
        h['X-PLE-Mod'] = d['modKey']
    h.update(headers or {})
    data = None
    if body is not None:
        data = json.dumps(body).encode('utf-8')
        h['Content-Type'] = 'application/json'
    req = urllib.request.Request(base + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            got = r.read(4 * 1024 * 1024)
            return (got, r.headers.get('Content-Type') or '') if raw else json.loads(got.decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            j = json.loads(e.read(65536).decode('utf-8'))
        except (OSError, ValueError):
            j = {}
        raise Refused(j.get('error') or 'community_http_%d' % e.code, j.get('detail'))
    except (OSError, ValueError) as e:
        raise Refused('community_offline', type(e).__name__)


def _with_car(b):
    """A server build with its car decoded and checked; None when its code isn't a car this app can put in a save."""
    try:
        cars = vehicleshare.read({'code': b.get('code') or ''})
        car = {k: cars[0][k] for k in ('model', 'preset', 'name', 'plate', 'words', 'rows') if k in cars[0]}
        car = vehicleshare.check_car(car)
        vehicleshare.catalogue_check(car)
    except (fl.FeatureError, IndexError, KeyError, TypeError, ValueError):
        return None
    out = {k: b.get(k) for k in ('id', 'name', 'maker', 'model', 'modelLabel', 'tags', 'descr', 'created', 'adds', 'n', 'avg',
                                 'photo', 'mine', 'myScore', 'hidden', 'reports', 'code')}
    out['photos'] = int(b.get('photos') if isinstance(b.get('photos'), int) else (1 if b.get('photo') else 0))   # server version 2
    import mybuilds
    out['bg'] = mybuilds.background(b.get('bg'))           # server version 5: the builder's 3D view background
    out['car'] = car
    return out


def listing(data_dir, ple, sort='top', model='', q='', offset=0):
    qs = {'sort': sort if sort in ('top', 'new', 'week', 'adds') else 'top', 'offset': max(0, int(offset or 0)), 'limit': 24}
    if HEX8.fullmatch(model or ''):
        qs['model'] = model
    if q:
        qs['q'] = str(q)[:40]
    r = _call(data_dir, ple, 'GET', '/builds?' + urlencode(qs))
    builds = [x for x in (_with_car(b) for b in r.get('builds') or []) if x]
    return {'builds': builds, 'total': r.get('total', len(builds)), 'offset': r.get('offset', 0), 'skipped': len(r.get('builds') or []) - len(builds)}


def botw(data_dir, ple):
    r = _call(data_dir, ple, 'GET', '/botw')
    b = r.get('build')
    return {'week': r.get('week'), 'how': r.get('how'), 'build': _with_car(b) if b else None}


def photo(data_dir, ple, bid, n=0):
    """Picture n of a build (0 = the first; a version 1 server has only the first)."""
    if not BID.fullmatch(bid or '') or n not in (0, 1, 2, 3):
        raise Refused('not_found')
    key = (bid, n)
    hit = _PHOTOS.get(key)
    if hit and time.time() - hit[2] < 3600:
        return hit[0], hit[1]
    data, ctype = _call(data_dir, ple, 'GET', '/builds/%s/photo' % bid + ('/%d' % n if n else ''), raw=True)
    ctype = 'image/webp' if 'webp' in ctype else 'image/jpeg'
    if len(_PHOTOS) > 200:
        _PHOTOS.clear()
    _PHOTOS[key] = (data, ctype, time.time())
    return data, ctype


def compat(data_dir, ple, fresh=False):
    hit = _COMPAT.get('v')
    if hit and not fresh and time.time() - hit[1] < 300:
        return hit[0]
    r = _call(data_dir, ple, 'GET', '/compat')
    _COMPAT['v'] = (r, time.time())
    return r


def vote(data_dir, ple, body):
    model, kit, works = str(body.get('model') or ''), str(body.get('kit') or ''), body.get('works')
    if not HEX8.fullmatch(model) or not KIT.fullmatch(kit) or works not in (True, False, None):
        raise Refused('bad_request')
    r = _call(data_dir, ple, 'POST', '/compat', {'model': model, 'kit': kit, 'works': works})
    _COMPAT.pop('v', None)
    return r


def act(data_dir, ple, body):
    bid, what = str(body.get('id') or ''), body.get('act')
    if not BID.fullmatch(bid) or what not in ('rate', 'report', 'added', 'delete'):
        raise Refused('bad_request')
    payload = {}
    if what == 'rate':
        payload['score'] = body.get('score')
    if what == 'report':
        payload['reason'] = str(body.get('reason') or '')[:200]
    if what == 'delete':
        _PHOTOS.pop(bid, None)
    return _call(data_dir, ple, 'POST', '/builds/%s/%s' % (bid, what), payload)


LOG_KINDS = ('new_user', 'build_created', 'upload', 'delete', 'report', 'auto_hidden', 'take_down', 'bring_back', 'botw',
             'mod_added', 'mod_removed')


def admin(data_dir, ple, body):
    """The owner's Admin page (admin key) and a mod's Mod tools (mod key: reported builds, take down, bring back). The
    server checks the key on every call."""
    what, bid = body.get('act'), str(body.get('id') or '')
    if what == 'reported':
        return _call(data_dir, ple, 'GET', '/admin/reported')
    if what == 'stats':
        days = body.get('days') if isinstance(body.get('days'), int) and 1 <= body.get('days') <= 365 else 30
        return _call(data_dir, ple, 'GET', '/admin/stats?days=%d' % days)
    if what == 'log':
        q = {'limit': 100}
        if isinstance(body.get('before'), int) and body['before'] > 0:
            q['before'] = body['before']
        kinds = [k for k in (body.get('kinds') or []) if k in LOG_KINDS] if isinstance(body.get('kinds'), list) else []
        if kinds:
            q['kind'] = ','.join(kinds)
        return _call(data_dir, ple, 'GET', '/admin/log?' + urlencode(q))
    if what == 'mods':
        return _call(data_dir, ple, 'GET', '/admin/mods')
    if what == 'mod_add':
        name = ' '.join(str(body.get('name') or '').split())[:32]
        if not name:
            raise Refused('missing')
        return _call(data_dir, ple, 'POST', '/admin/mods', {'name': name})
    if what == 'mod_remove':
        mid = str(body.get('id') or '')
        if not re.fullmatch(r'[0-9a-f]{8}', mid):
            raise Refused('bad_request')
        return _call(data_dir, ple, 'POST', '/admin/mods/remove', {'id': mid})
    if not BID.fullmatch(bid):
        raise Refused('bad_request')
    if what == 'hide':
        return _call(data_dir, ple, 'POST', '/admin/hide', {'id': bid, 'hidden': 2 if body.get('hidden') else 0,
                                                           'reason': str(body.get('reason') or '')[:120]})
    if what == 'botw':
        return _call(data_dir, ple, 'POST', '/admin/botw', {'id': bid})
    raise Refused('bad_request')


def log_csv(data_dir, ple, kinds=()):
    """The activity log (newest first, up to 5,000 rows) as a CSV file for the Admin page's Download, in this PC's time."""
    import csv
    import io
    kinds = [k for k in kinds if k in LOG_KINDS]
    out, before = io.StringIO(), None
    w = csv.writer(out)
    w.writerow(['When', 'Day (server)', 'What', 'Who', 'Details'])
    for _ in range(50):
        got = admin(data_dir, ple, {'act': 'log', 'kinds': kinds, **({'before': before} if before else {})})
        rows = got.get('rows') or []
        for r in rows:
            at = int(r.get('at') or 0)
            w.writerow([time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(at / 1000)), r.get('day', ''), r.get('kind', ''),
                        r.get('by', ''), r.get('detail', '')])
        if not got.get('more') or not rows:
            break
        before = int(rows[-1].get('at') or 0)
    return out.getvalue().encode('utf-8-sig')


# ------------------------------------------------------------------ usage numbers (server version 3)
def counting(data_dir, ple):
    return bool(server_url(data_dir, ple)) and _read(data_dir).get('count') is not False


def hello(data_dir, ple, version):
    """Once a day (this PC's day): the app was opened. Only the install id."""
    if not counting(data_dir, ple):
        return False
    today = time.strftime('%Y-%m-%d')
    if _read(data_dir).get('helloDay') == today:
        return False
    try:
        _call(data_dir, ple, 'POST', '/hello', {}, timeout=15)   # nothing but the install id (in _call's header)
    except Refused:
        return False                            # offline, or an older server without /hello: try again in an hour
    with _LOCK:
        d = _read(data_dir)
        d['helloDay'] = today
        _write(data_dir, d)
    return True


def hello_loop(data_dir, ple, version):
    """In the background for as long as the engine runs: hello on start, then every hour (a new day counts again)."""
    time.sleep(20)
    while True:
        try:
            hello(data_dir, ple, version)
        except Exception:
            pass
        time.sleep(3600)


def count_build(data_dir, ple, model_label):
    """A build was made: a car edited in the editor (its first edit in this run of the app, 1.2.1), or a car saved or
    imported into My Builds. Counted with only the car's model, in the background."""
    if not counting(data_dir, ple):
        return

    def go():
        try:
            _call(data_dir, ple, 'POST', '/event', {'kind': 'build_created', 'model': str(model_label or '')[:40]}, timeout=15)
        except Exception:
            pass
    threading.Thread(target=go, daemon=True).start()


def get_build(data_dir, ple, bid):
    if not BID.fullmatch(bid or ''):
        raise Refused('not_found')
    b = _with_car(_call(data_dir, ple, 'GET', '/builds/%s' % bid).get('build') or {})
    if not b:
        raise Refused('bad_code')
    return b


MAX_PHOTOS = 4


def share(data_dir, ple, car, model_label, body, maker=None):
    """Upload one build: its car (a share-code car dict), the player's name for it, tags, a description and up to
    MAX_PHOTOS in-game pictures (base64 JPEG or WebP the page made; none is fine). The maker is the player's
    GarlicSaves username (the engine passes it; the page can't choose it)."""
    maker = ' '.join(str(maker or '').split())[:32]
    if not maker:
        raise Refused('need_garlic')
    car = vehicleshare.check_car({k: car[k] for k in ('model', 'preset', 'name', 'plate', 'words', 'rows') if k in car})
    vehicleshare.catalogue_check(car)
    sent = body.get('photos') if isinstance(body.get('photos'), list) else ([body.get('photo')] if body.get('photo') else [])
    sent = [str(p) for p in sent if p]
    if len(sent) > MAX_PHOTOS:
        raise Refused('too_many_photos')
    for pic in sent:
        try:
            raw = base64.b64decode(pic.split(',', 1)[-1], validate=True)
        except ValueError:
            raise Refused('bad_photo')
        if _image_ext(raw) not in ('.jpg', '.webp') or len(raw) > 900 * 1024:
            raise Refused('bad_photo')
    descr = ' '.join(str(body.get('descr') or '').split())[:600]
    if len(descr) < 10:
        raise Refused('need_descr')
    tags = body.get('tags') if isinstance(body.get('tags'), list) else []
    import mybuilds
    extra = {'bg': body['bg']} if mybuilds.background(body.get('bg')) else {}   # 1.4.0: a server before version 5 ignores it
    return _call(data_dir, ple, 'POST', '/builds', {**extra,
        'name': ' '.join(str(body.get('name') or '').split())[:40], 'maker': maker, 'model': car['model'],
        'modelLabel': model_label, 'tags': [' '.join(str(t).split())[:20] for t in tags[:6]],
        'descr': descr, 'code': vehicleshare.encode(car), 'photos': [p.split(',', 1)[-1] for p in sent]}, timeout=90)


# ------------------------------------------------------------------ PHONE (Dec 15): Leoniduh Online, the phone website
# Tanner: "people that want to create cars when they're not home": the website (web/ in the repo) builds cars with the
# same Tuning and Mod shop as this app and keeps them under build codes (PLE-XXXX-XXXX) on the community server. This
# PC can be linked to a phone once (a 6-letter code the phone types); then every build the phone saves waits in this
# PC's inbox on the server, and the page pulls it into My Builds (mybuilds.from_web). A build code works without a link.
PLE_CODE = re.compile(r'^\s*(?:PLE[-\s]*)?([A-HJ-NP-Z2-9]{4})[-\s]*([A-HJ-NP-Z2-9]{4})\s*$', re.I)


def ple_code(text):
    """'PLE-7K3X-9QF2' for anything that reads as a website build code, else None."""
    m = PLE_CODE.match(str(text or ''))
    return 'PLE-%s-%s' % (m.group(1).upper(), m.group(2).upper()) if m else None


def phone_status(data_dir, ple):
    try:
        r = _call(data_dir, ple, 'GET', '/link/status')
    except Refused as e:                       # a server from before version 4 has no /link/ (community/SETUP.md: update it)
        raise Refused('server_old' if e.code == 'not_found' else e.code, e.detail)
    return {'side': 'pc', 'phones': [p for p in (r.get('phones') or []) if isinstance(p, dict)][:10]}


def phone_new(data_dir, ple):
    """A 6-letter code for the phone to type (10 minutes)."""
    r = _call(data_dir, ple, 'POST', '/link/new', {})
    return {'code': str(r.get('code') or ''), 'expires': int(r.get('expires') or 0)}


def phone_unlink(data_dir, ple, pid):
    if not re.fullmatch(r'[0-9a-f]{12}', str(pid or '')):
        raise Refused('bad_request')
    _call(data_dir, ple, 'POST', '/link/unlink', {'id': pid})
    return phone_status(data_dir, ple)


def phone_pull(data_dir, ple):
    """The builds the linked phones sent, into My Builds; each one is taken off the inbox (one that fails the checks
    too, so it doesn't come back every time: it's counted in skipped)."""
    import mybuilds
    r = _call(data_dir, ple, 'GET', '/inbox')
    added, updated, skipped, ids, out = [], [], 0, [], None
    for it in (r.get('items') or [])[:20]:
        if not isinstance(it, dict) or not isinstance(it.get('id'), int):
            continue
        ids.append(it['id'])
        try:
            out, new = mybuilds.from_web(data_dir, it.get('build'))
            (added if new else updated).append(str((it.get('build') or {}).get('label') or 'A build')[:60])
        except fl.FeatureError:
            skipped += 1
    if ids:
        _call(data_dir, ple, 'POST', '/inbox/ack', {'ids': ids})
    return {'added': added, 'updated': updated, 'skipped': skipped, 'builds': (out or mybuilds.listing(data_dir))['builds']}


def open_code(data_dir, ple, text):
    """A website build code (PLE-XXXX-XXXX) into My Builds (Import a build code)."""
    import mybuilds
    code = ple_code(text)
    if not code:
        raise Refused('bad_code')
    try:
        b = _call(data_dir, ple, 'GET', '/web/builds/' + quote(code)).get('build')
    except Refused as e:
        raise Refused('ple_code_unknown' if e.code == 'not_found' else e.code, e.detail)
    return mybuilds.from_web(data_dir, b)[0]


# ------------------------------------------------------------------ build pictures (this PC)
ART_EXTS = {'.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg'}
ART_MAX = 12 * 1024 * 1024
_ART_KEY = re.compile(r'^[a-z0-9][a-z0-9-]{0,63}$')
_ART_NAME = re.compile(r'^[a-z0-9][a-z0-9-]{0,63}\.(?:webp|png|jpe?g)$')


def _image_ext(data):
    if not data or len(data) < 12:
        return None
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return '.png'
    if data.startswith(b'\xff\xd8\xff'):
        return '.jpg'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return '.webp'
    return None


def art_manifest(data_dir, ui_dir):
    """Build pictures: key -> URL. The player's own (<DATA>/build-art/) win over the ones shipped with the app."""
    items = {}
    for folder, prefix in ((Path(ui_dir) / 'art' / 'builds', 'art/builds/'), (Path(data_dir) / 'build-art', '/api/build-art/')):
        if not folder.is_dir():
            continue
        try:
            files = sorted(folder.iterdir(), key=lambda p: p.name)
        except OSError:
            continue
        for f in files:
            if f.is_file() and _ART_NAME.fullmatch(f.name.lower()):
                try:
                    st = f.stat()
                except OSError:
                    continue
                if 0 < st.st_size <= ART_MAX:
                    items[f.stem.lower()] = '%s%s?m=%d' % (prefix, quote(f.name), int(st.st_mtime))
    return {'items': items}


def art_save(data_dir, ui_dir, key, data):
    key = (key or '').strip().lower()
    if not _ART_KEY.fullmatch(key) or not data or len(data) > ART_MAX:
        raise Refused('bad_request')
    ext = _image_ext(data)
    if not ext:
        raise Refused('bad_image')
    folder = Path(data_dir) / 'build-art'
    folder.mkdir(parents=True, exist_ok=True)
    for old in ART_EXTS:
        (folder / (key + old)).unlink(missing_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.tmp-art-', dir=str(folder))
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(data)
        os.replace(tmp, folder / (key + ext))
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise
    return art_manifest(data_dir, ui_dir)


def art_remove(data_dir, ui_dir, key):
    key = (key or '').strip().lower()
    if not _ART_KEY.fullmatch(key):
        raise Refused('bad_request')
    for ext in ART_EXTS:
        (Path(data_dir) / 'build-art' / (key + ext)).unlink(missing_ok=True)
    return art_manifest(data_dir, ui_dir)


def art_file(data_dir, name):
    name = unquote(name or '').lower()
    if not _ART_NAME.fullmatch(name):
        return None
    folder = (Path(data_dir) / 'build-art').resolve()
    f = (folder / name).resolve()
    if folder not in f.parents or not f.is_file():
        return None
    try:
        data = f.read_bytes()
    except OSError:
        return None
    ext = _image_ext(data)
    if not ext or ART_EXTS[ext] != ART_EXTS.get(f.suffix.lower()):
        return None
    return data, ART_EXTS[ext]


def art_bytes(data_dir, ui_dir, key):
    """The picture bytes for a build key (for sharing it), the player's own first."""
    key = (key or '').strip().lower()
    if not _ART_KEY.fullmatch(key):
        return None
    for folder in (Path(data_dir) / 'build-art', Path(ui_dir) / 'art' / 'builds'):
        for ext in ART_EXTS:
            f = folder / (key + ext)
            if f.is_file():
                try:
                    return f.read_bytes()
                except OSError:
                    pass
    return None


# ------------------------------------------------------------------ favorites (this PC)
def favs(data_dir):
    try:
        d = json.loads((Path(data_dir) / 'favorites.json').read_text('utf-8'))
    except (OSError, ValueError):
        d = {}
    return {'cars': [str(x) for x in d.get('cars', []) if isinstance(x, str)][:500],
            'builds': [str(x) for x in d.get('builds', []) if isinstance(x, str)][:500]}


def fav_set(data_dir, kind, key, on):
    if kind not in ('cars', 'builds') or not re.fullmatch(r'[A-Za-z0-9:_ .-]{1,64}', str(key or '')):
        raise Refused('bad_request')
    with _LOCK:
        d = favs(data_dir)
        lst = [x for x in d[kind] if x != key]
        if on:
            lst.insert(0, key)
        d[kind] = lst[:500]
        _write_any(Path(data_dir) / 'favorites.json', d)
    return d


# ------------------------------------------------------------------ kept looks (this PC, 1.4.2)
# CHARACTER SWAP (ui/ple/more4.js): before the first look from another character is staged, the character's own look
# (charlooks.read's 'own': its look records, size, worn record, barber row) is kept here, so "Put <name>'s own look
# back" writes it back kit for kit (/api/charlooks/check first). The classic page keeps it in browser storage; the
# desktop window's storage is new on each start (a new port), so the neon page keeps it in the data folder.
# Key: "<download or file id>|<save file>|<lucia|jason>".
KEPT_LOOKS = 'ple-kept-looks.json'


def kept_looks(data_dir):
    try:
        d = json.loads((Path(data_dir) / KEPT_LOOKS).read_text('utf-8'))
    except (OSError, ValueError):
        d = {}
    return d if isinstance(d, dict) else {}


def kept_look_set(data_dir, key, value):
    if not isinstance(key, str) or not re.fullmatch(r'[A-Za-z0-9_.:|/ -]{3,160}', key):
        raise Refused('bad_request')
    if value is not None and (not isinstance(value, dict) or not isinstance(value.get('records'), dict)
                              or len(json.dumps(value)) > 400_000):
        raise Refused('bad_request')
    with _LOCK:
        d = kept_looks(data_dir)
        if value is None:
            d.pop(key, None)
        else:
            d[key] = value
        while len(d) > 200:                         # the oldest copies go first
            d.pop(next(iter(d)))
        _write_any(Path(data_dir) / KEPT_LOOKS, d)
    return {'ok': True}


def _write_any(f, d):
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix('.tmp')
    tmp.write_text(json.dumps(d, indent=1), 'utf-8')
    os.replace(tmp, f)
