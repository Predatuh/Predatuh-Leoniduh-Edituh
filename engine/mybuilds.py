# Pred's Mod Garage - GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
"""MY BUILDS: cars the player saved from a save as their own ready-made builds (Add a car → Builds → My Builds), kept on
this PC in builds.json in the app's data folder, to put into any other save or in place of one of its cars.

A build is a vehicle share car (vehicleshare.py's car dict: model, preset, name, plate, words, rows), exported from the
save the way Save Garage's Share a car exports it, plus the player's own name for it and tags. It goes into a save
through the Garage's "shared" edit, with every check an imported share code gets. Nothing here writes a save.
"""
import json
import os
import secrets
import threading
import time
from pathlib import Path

import featurelib as fl
import vehicleshare
import garage as g

MAX_BUILDS = 300
_LOCK = threading.Lock()
# GARAGE THEMES (1.4.0, Predatuh): the 3D view background a build was saved with (ui/garagethemes.js GARAGE_THEMES), shown
# behind it in the Showroom's 3D preview and sent along when it is shared; nothing to do with the save
BACKGROUNDS = ('room', 'shop', 'chop', 'neon', 'studio', 'parking', 'sunset', 'hall', 'plain')


def background(x):
    """A background key, or None for anything else."""
    return x if isinstance(x, str) and x in BACKGROUNDS else None


def _file(data_dir):
    return Path(data_dir) / 'builds.json'


def _read(data_dir):
    try:
        d = json.loads(_file(data_dir).read_text('utf-8'))
        return [b for b in d.get('builds', []) if isinstance(b, dict) and isinstance(b.get('car'), dict)]
    except (OSError, ValueError, AttributeError):
        return []


def _write(data_dir, builds):
    f = _file(data_dir)
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix('.tmp')
    tmp.write_text(json.dumps({'format': 'ple-builds', 'version': 1, 'builds': builds}, indent=1), 'utf-8')
    os.replace(tmp, f)


def _label(text, fallback):
    t = ' '.join(str(text or '').split())[:60]
    return t or fallback


def _tags(x):
    return [' '.join(str(t).split())[:24] for t in (x or [])[:8] if str(t).strip()] if isinstance(x, list) else []


def listing(data_dir):
    """Every build, newest first, each with its share code (SGV1-…) for passing it to a friend."""
    out = []
    for b in _read(data_dir):
        try:
            code = vehicleshare.encode(vehicleshare.check_car(b['car']))
        except fl.FeatureError:
            code = None
        mh = int(b['car']['model'], 16)
        out.append(dict(b, model=b['car']['model'], modelLabel=g.model_label(mh), code=code))
    return {'builds': out}


def save_from(data_dir, save_bytes, key, label=None, tags=None, bg=None):
    """The parked car with record id `key` of the save as a new build (vehicleshare.export, a car in a safehouse's
    parking too)."""
    e = vehicleshare.export(save_bytes, key, parking=True)
    return _add(data_dir, e['car'], label or ('%s (%s)' % (e['label'], e['plate'].strip())), tags, source='save', bg=bg)


def import_code(data_dir, text, label=None, tags=None, bg=None):
    """A share code (SGV1-…) or a .sgvehicle.json file's text as new builds (bg: a community build's background)."""
    cars = vehicleshare.read({'code': text} if str(text).strip().startswith('SGV') else {'file': text})
    out = None
    for c in cars:
        out = _add(data_dir, c, label or c.get('label'), tags, source='code', bg=bg)
    return out


def from_parts(data_dir, model, words, label=None, tags=None, plate=None, bg=None):
    """BUILD MODE (Predatuh): a car built with no save open (the model's stock build with the player's changes) as a new
    build: the model, its stock preset and the part words; no rows (engine and upgrades go on once it's in a save)."""
    import garagestock as gs
    try:
        mh = int(str(model), 16)
    except ValueError:
        raise fl.FeatureError('share_bad_code', 'model')
    if mh not in g.MODELS:
        raise fl.FeatureError('share_unknown_model')
    st = gs.STOCK.get(mh)                                # a model with no stock build on file: preset 0 (as many stock builds have)
    st = st if isinstance(st, dict) else {}
    if not isinstance(words, list) or not words:
        raise fl.FeatureError('build_no_parts')
    pl = ' '.join(str(plate or '').upper().split())[:8] or 'PLE BLD'
    car = {'model': '%08x' % mh, 'preset': '%08x' % (st.get('preset') or 0), 'name': ['00000000', '00000000'],
           'plate': pl.ljust(8)[:8], 'words': [str(w).lower() for w in words], 'rows': []}
    return _add(data_dir, car, label, tags, source='build', bg=bg)


def from_web(data_dir, b):
    """PHONE (Predatuh, Dec 15): a build made on Mod Garage Online, the phone website (community/worker.js keeps it under
    its build code PLE-XXXX-XXXX), as a build here: the same car shape from_parts makes, with every check a new build
    gets. The same code again (the player updated it on the phone) replaces that build instead of adding another."""
    if not isinstance(b, dict) or not isinstance(b.get('car'), dict):
        raise fl.FeatureError('share_bad_code')
    code = str(b.get('code') or '')[:16]
    car = {k: b['car'][k] for k in ('model', 'preset', 'name', 'plate', 'words', 'rows') if k in b['car']}
    car['rows'] = []                                      # the website writes none; never take any from the server
    car = vehicleshare.check_car(car)
    vehicleshare.catalogue_check(car)
    with _LOCK:
        builds = _read(data_dir)
        hit = next((x for x in builds if code and x.get('web') == code), None)
        if hit is not None:
            hit.update(car=car, label=_label(b.get('label'), hit['label']), tags=_tags(b.get('tags')), edited=int(time.time()))
            builds.remove(hit)
            builds.insert(0, hit)
            _write(data_dir, builds)
            return listing(data_dir), False
    return _add(data_dir, car, b.get('label'), b.get('tags'), source='phone', web=code or None), True


def _add(data_dir, car, label, tags, source, web=None, bg=None):
    car = {k: car[k] for k in ('model', 'preset', 'name', 'plate', 'words', 'rows', 'drive') if k in car}   # drive: 1.6.35
    car = vehicleshare.check_car(car)
    vehicleshare.catalogue_check(car)
    with _LOCK:
        builds = _read(data_dir)
        if len(builds) >= MAX_BUILDS:
            raise fl.FeatureError('builds_full')
        b = {'id': 'b' + secrets.token_hex(5), 'label': _label(label, g.model_label(int(car['model'], 16))),
             'tags': _tags(tags), 'source': source, 'created': int(time.time()), 'car': car}
        if web:
            b['web'] = web                                  # its build code on Mod Garage Online (from_web)
        if background(bg):
            b['bg'] = bg
        builds.insert(0, b)
        _write(data_dir, builds)
    return listing(data_dir)


def update(data_dir, bid, label=None, tags=None, delete=False, words=None, bg=None):
    """Rename, retag or delete a build; words (Predatuh, Dec 13): the build edited further in Tuning / the Mod shop, its
    part words replaced (model, preset, phone name and plate stay), with every check a new build gets; bg: its 3D view
    background (1.4.0; None leaves it as it is)."""
    if words is not None:
        if not isinstance(words, list) or not words:
            raise fl.FeatureError('build_no_parts')
    with _LOCK:
        builds = _read(data_dir)
        hit = next((b for b in builds if b.get('id') == bid), None)
        if hit is None:
            raise fl.FeatureError('stale_item')
        if delete:
            builds.remove(hit)
        else:
            if label is not None:
                hit['label'] = _label(label, hit['label'])
            if tags is not None:
                hit['tags'] = _tags(tags)
            if background(bg):
                hit['bg'] = bg
            if words is not None:
                car = vehicleshare.check_car(dict(hit['car'], words=[str(w).lower() for w in words]))
                vehicleshare.catalogue_check(car)
                hit['car'] = car
                hit['edited'] = int(time.time())
        _write(data_dir, builds)
    return listing(data_dir)
