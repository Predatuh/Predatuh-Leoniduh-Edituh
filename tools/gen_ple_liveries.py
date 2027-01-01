"""Build ui/ple/liveries.json: every livery in the game for the Mod shop's Liveries browser (1.6.15).

Source: ui/studio/studio-cars.json (Save Garage's game extraction): every model's options in
  - the 'livery' slot (joaat 805d8f10): the game's liveries (police departments, race and brand liveries, wraps), and
  - slot 46268fee (unnamed in the data): the named livery designs ("Twin Stripe", "Street Knight", ...).
Car names come from the engine's catalogue (garage.MODELS labels), makes from engine/ple_makes.json.
--manifest <Save Garage assets3d manifest.json> marks which ones can be drawn (a decal or pieces on their own car);
without it every livery is listed and the page simply finds out when it draws.

Output: {"v": 1, "slots": {"l": "805d8f10", "v": "46268fee"}, "cars": {model: [label, make]},
         "items": [[word, model, slot key, name or ""], ...], "pic": [words that have a picture],
         "stock": {slot key: [words]}}
"stock": unnamed words listed by 6 or more models in a slot with no picture anywhere (4fc940e1 on 48 models,
4488c076 on 33, feb98e92 on 22, 35755ab6 on 6): the slot's stock / no-livery option, not a livery. Left out of
items; the page shows them as "stock" and still replaces them when a livery is picked (one option per slot).
"more" (1.6.21): {word: name or ""}: the livery slot's other words, from the engine's shop tables (garagemods MODS and
LOOSE): the shared wraps any car may wear, mostly unnamed. (Each car's own shop liveries are items since 1.6.22.) Not tiles
in the Liveries tab; the page needs them to see that a car wears one and to take it off when another is picked (no
factory build of the 3D catalogue holds two livery words).
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
import garage  # noqa: E402

SLOTS = {'l': ('livery', '805d8f10'), 'v': ('46268fee', '46268fee')}
# names the game text doesn't give, from PS5 tests and the police kit ('19 Buffalo, Dec 9-10)
KNOWN = {'99b774ca': 'Leonida Highway Patrol', '2345c806': 'Vice-Dale Police', '05945925': 'Vice Beach Police',
         '7ebe88d0': 'City of Capri Police', 'cf9815d3': 'Waning Sands Police', 'e94e2194': 'Belville Police',
         'e8b3eed0': 'National Office of Security Enforcement', '888559ca': 'Police badges and flag'}
# SPECIAL CARS (1.6.38 five from Tanner's list; 1.6.39 all of them, "Yes add all of those"): a standout car's recipe
# (engine/standoutdata.py, garagevariants.STANDOUTS) holds at most one livery word. It is listed under that car's model by the
# standout car's name, with the game's own name for the livery behind it in brackets when there is one. Most of these are
# shared wraps without a name, which the tab didn't show.
# EXTRA is on no factory or standout build: the car and the name are Tanner's.
EXTRA = {('a43a1d69', 'f3a5f200'): 'Offroad Skin'}
GRADS = {'7516ec78', '296e90ba', '3d9f4119', 'efdf259a'}     # app.js GRADS: in the Gradients tab, not here
STOCK = '4488c076'        # the livery slot's stock word (main() finds it too, as "stock"): no special car's livery
COMMON = 8      # a special car's wrap that factory builds of this many models wear: the page says so ("common")
UNSURE = ['a43a1d69']       # listed under a car no factory or standout build proves it on: the page says untested there too


def special_cars(liveries):
    """{(livery word, model): standout car's name(s)} from the recipes, and EXTRA."""
    import garagevariants
    import standoutdata
    out = {}
    for table in (standoutdata.RECIPES, garagevariants.STANDOUTS):
        for (model, _preset), rec in table.items():
            ws = [w for w in ('%08x' % p for p in rec['parts']) if w in liveries and w not in GRADS]
            if len(ws) == 1:
                out.setdefault((ws[0], '%08x' % model), []).append(rec['name'])
    return {**{k: ' / '.join(sorted(v)) for k, v in out.items()}, **EXTRA}


def main():
    man = None
    if '--manifest' in sys.argv:
        man = json.load(open(sys.argv[sys.argv.index('--manifest') + 1]))['vehicles']
    d = json.load(open(ROOT / 'ui/studio/studio-cars.json'))
    names = d['names']
    makes = json.load(open(ROOT / 'engine/ple_makes.json'))
    label = {'%08x' % h: m['label'] for h, m in garage.MODELS.items()}
    import garagemods as gm
    gname = {}
    for n, ws in gm.NAMES.items():
        for i in range(0, len(ws), 8):
            gname.setdefault(ws[i:i + 8], n)

    def hexes(x):
        return [w if isinstance(w, str) else '%08x' % w for w in gm.words(x)]
    own = {'%08x' % h: hexes(sl['livery'][0]) for h, sl in gm.MODS.items() if 'livery' in sl}
    shop = set(hexes(gm.LOOSE.get('livery', ''))).union(*own.values())
    cars, items, pic, seen = {}, [], [], set()
    studio = {w for c in d['cars'].values() for w in c['o'].get('livery') or []}
    special = special_cars((shop | studio) - {STOCK})
    for mh in sorted(set(d['cars']) | set(own), key=lambda h: (label.get(h, h).lower(), h)):
        if mh not in label:
            continue
        o = d['cars'].get(mh, {}).get('o', {})
        for key, (slot, _h) in SLOTS.items():
            # 1.6.22: then the car's own mod shop liveries the studio data doesn't have ("Acid Trip", the artist ones)
            for w in ((o.get(slot) or []) + ([w for w in own.get(mh, []) if w not in studio] if key == 'l' else [])
                      + ([w for w, m in special if m == mh] if key == 'l' else [])):
                if (w, mh) in seen:
                    continue
                seen.add((w, mh))
                cars[mh] = [label[mh], makes.get(mh, '')]
                name = KNOWN.get(w) or names.get(w) or (gname.get(w, '') if key == 'l' else '')
                sp = special.get((w, mh)) if key == 'l' else None
                items.append([w, mh, key, '%s (%s)' % (sp, name) if sp and name else sp or name])
                if man is not None:
                    v = man.get(mh) or {}
                    if w in (v.get('decals') or {}) or (v.get('mods', {}).get(w, {}).get('pieces')):
                        pic.append(w)
    from collections import Counter
    many = Counter((i[0], i[2]) for i in items)
    stock = {k: sorted({w for (w, kk), n in many.items() if kk == k and n >= 6 and not KNOWN.get(w) and not names.get(w)
                        and (man is None or w not in pic)}) for k in SLOTS}
    sset = {(w, k) for k, ws in stock.items() for w in ws}
    items = [i for i in items if (i[0], i[2]) not in sset]
    listed = {i[0] for i in items if i[2] == 'l'} | set(stock['l'])
    more = {w: KNOWN.get(w) or names.get(w) or gname.get(w, '') for w in sorted(shop - listed)}
    common = {}
    if man is not None:
        for mh, v in man.items():
            c = v.get('configurations') or {}
            for w in {w for x in (c.values() if isinstance(c, dict) else c) for w in x.get('parts') or []}:
                common[w] = common.get(w, 0) + 1
        common = {w: common[w] for w in sorted({w for w, _m in special}) if common.get(w, 0) >= COMMON}
    out = {'v': 1, 'slots': {k: h for k, (_s, h) in SLOTS.items()}, 'cars': cars, 'items': items,
           'pic': sorted(set(pic)) if man is not None else None, 'stock': stock, 'more': more, 'unsure': UNSURE, 'common': common}
    p = ROOT / 'ui/ple/liveries.json'
    p.write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    n = {k: sum(1 for i in items if i[2] == k) for k in SLOTS}
    print('%s: %d cars, %d liveries, %d designs, %s with pictures, %d bytes' % (
        p.relative_to(ROOT), len(cars), n['l'], n['v'], len(out['pic'] or []) if man is not None else '?', p.stat().st_size))


if __name__ == '__main__':
    main()
