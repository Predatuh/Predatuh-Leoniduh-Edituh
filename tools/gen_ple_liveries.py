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
         'e8b3eed0': 'National Office of Security Enforcement', '888559ca': 'Police badges and flag',
         # the '79 Youga XL's own; the game's shop calls it Death Metal
         '2fbc736c': 'Circles of Hell Youga (Death Metal)'}
# 1.6.38 (Tanner's list, Jan 1): shared wraps with no name of their own, each listed under the car it's known from. The first
# three are the one livery word of that standout car's recipe (engine/standoutdata.py). a43a1d69 is on no factory or
# standout build: the car and the name are Tanner's.
SPECIAL = {'87caec37': ('3944d5a0', 'Dragon Gate Furia'), '7ac84eb7': ('4ee74355', 'Royal Ruby Emerus'),
           'c3ee11fc': ('59e0fbf3', "Trippin' Picador"), 'a43a1d69': ('f3a5f200', 'Offroad Skin')}
UNSURE = ['a43a1d69']       # listed under a car no factory or standout build proves it on: the page says untested there too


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
    for mh in sorted(set(d['cars']) | set(own), key=lambda h: (label.get(h, h).lower(), h)):
        if mh not in label:
            continue
        o = d['cars'].get(mh, {}).get('o', {})
        for key, (slot, _h) in SLOTS.items():
            # 1.6.22: then the car's own mod shop liveries the studio data doesn't have ("Acid Trip", the artist ones)
            for w in ((o.get(slot) or []) + ([w for w in own.get(mh, []) if w not in studio] if key == 'l' else [])
                      + ([w for w, (m, _n) in SPECIAL.items() if m == mh and w in shop] if key == 'l' else [])):
                if (w, mh) in seen:
                    continue
                seen.add((w, mh))
                cars[mh] = [label[mh], makes.get(mh, '')]
                items.append([w, mh, key, KNOWN.get(w) or (SPECIAL[w][1] if w in SPECIAL else '') or names.get(w) or (gname.get(w, '') if key == 'l' else '')])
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
    out = {'v': 1, 'slots': {k: h for k, (_s, h) in SLOTS.items()}, 'cars': cars, 'items': items,
           'pic': sorted(set(pic)) if man is not None else None, 'stock': stock, 'more': more, 'unsure': UNSURE}
    p = ROOT / 'ui/ple/liveries.json'
    p.write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    n = {k: sum(1 for i in items if i[2] == k) for k in SLOTS}
    print('%s: %d cars, %d liveries, %d designs, %s with pictures, %d bytes' % (
        p.relative_to(ROOT), len(cars), n['l'], n['v'], len(out['pic'] or []) if man is not None else '?', p.stat().st_size))


if __name__ == '__main__':
    main()
