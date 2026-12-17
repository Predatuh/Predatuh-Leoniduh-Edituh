"""Predatuh's Leoniduh Edituh: engine/ple_makes.json, each road model's make (brand), for Add a car's "By make".

The game data in this repo has no make field. The map's vehicle spawns (ui/map/places-vehicles.json, GTAVIMap) name
each vehicle the way the game shows it, with its make: "'19 Bravado Buffalo". Our labels are those names without the
make ("'19 Buffalo"). So a make is what sits between the year and the label. Some names carry a livery in that place
instead ("Gold Rush Tempesta", "Donk Caddy"); only makes seen on 2 or more models without any doubt, or known makes,
are kept. A model the map never shows takes the make of its model line ("'67 Yosemite" from "Yosemite 1500").

Run from the repo root: python tools/gen_ple_makes.py
"""
import collections, json, re, sys

sys.path[:0] = ['engine', 'vendor']
import featurelib as fl          # noqa: E402
import garage as g               # noqa: E402

KNOWN = {'Albany', 'Annis', 'Benefactor', 'BF', 'Bollokan', 'Bravado', 'Brute', 'Buckingham', 'Canis', 'Chariot', 'Cheval',
         'Classique', 'Coil', 'Declasse', 'Dewbauchee', 'Dinka', 'Dundreary', 'Emperor', 'Enus', 'Gallivanter', 'Grotti',
         'Hijak', 'HVY', 'Imponte', 'Invetero', 'Jack Sheepe', 'JoBuilt', 'Karin', 'Lampadati', 'LCC', 'Maibatsu', 'Mammoth',
         'Maxwell', 'MTL', 'Nagasaki', 'Obey', 'Ocelot', 'Overflod', 'Pegassi', 'Pfister', 'Principe', 'Progen', 'Schyster',
         'Shitzu', 'Speedophile', 'Stanley', 'Truffade', 'Übermacht', 'Vapid', 'Vulcar', 'Weeny', 'Western', 'Willard',
         'Zirconium', 'Interstate', 'Osprey', 'Sirius'}
# makes from the game's names that are paint jobs or owners, never a make
NOT_MAKES = {'Donk', 'Gold Rush', 'Pink Sunset', 'Brute Rental', 'Whiffler Airport'}
# road models the map never names, whose make carries over from GTA V / GTA Online under the same model name
SERIES = {"'95 Cheetah": 'Grotti', "'65 Buccaneer": 'Albany', "'72 Deviant": 'Schyster', "Dorado '00": 'Bravado',
          "'03 Double-T": 'Dinka', 'Dump': 'HVY', 'FCR 1000': 'Pegassi', 'FR36': 'Fathom', 'Furia': 'Grotti',
          "'50 Hermes": 'Albany', 'Lectro': 'Principe', "'64 Mamba GT": 'Declasse', "'20 Marshall": 'Cheval',
          'Outlaw': 'Nagasaki', 'Paragon': 'Enus', 'Riata': 'Vapid', "'70 Riata": 'Vapid', 'Thrax': 'Truffade',
          'Vigero ZX': 'Declasse', 'Zorrusso': 'Pegassi', 'Tipper': 'Brute'}


def names():
    d = json.load(open('ui/map/places-vehicles.json', encoding='utf-8'))
    out = set()

    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in ('s', 'h', 'n') and isinstance(v, dict):
                    out.update(str(t) for t in v.values())
                else:
                    walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(d['pts'])
    return {n for n in out if re.search('[A-Za-z]', n)}


def split(label):
    m = re.match(r"^('\d\d )?(.*)$", label)
    return m.group(1) or '', m.group(2)


def main():
    labels = {}
    for mh, m in g.MODELS.items():
        if m.get('label'):
            labels.setdefault(m['label'], []).append(mh)
    cands = collections.defaultdict(set)
    for n in names():
        yr, rest = split(n)
        t = rest.split(' ')
        for k in (1, 2):
            if len(t) > k and yr + ' '.join(t[k:]) in labels:
                cands[yr + ' '.join(t[k:])].add(' '.join(t[:k]))
    sure = collections.Counter(next(iter(c)) for c in cands.values() if len(c) == 1)
    ok = lambda b: b not in NOT_MAKES and (b in KNOWN or sure[b] >= 2)
    make = {}
    for lab, c in cands.items():
        good = sorted((b for b in c if ok(b)), key=lambda b: (-(b in KNOWN), -sure[b], b))
        if good:
            make[lab] = good[0]
    # model lines: a label the map never names takes the make of another label of its line
    line = collections.defaultdict(collections.Counter)
    for lab, b in make.items():
        line[split(lab)[1].split(' ')[0]][b] += 1
    for lab in labels:
        w = split(lab)[1].split(' ')
        key = w[1] if w[0] == 'Police' and len(w) > 1 else w[0]     # a police car: its model's make ("Police Buffalo")
        if lab not in make and key != 'Cruiser' and line.get(key):     # (the Police Cruiser isn't the Walter Cruiser)
            make[lab] = line[key].most_common(1)[0][0]
    for lab, b in SERIES.items():
        if lab in labels and lab not in make:
            make[lab] = b
    out = {fl.hexid(mh): b for lab, b in sorted(make.items()) for mh in labels[lab]}
    json.dump({'about': __doc__.strip().split('\n')[0], 'makes': out}, open('engine/ple_makes.json', 'w', encoding='utf-8'),
              ensure_ascii=False, indent=0, sort_keys=True)
    print(len(out), 'models with a make;', len(set(out.values())), 'makes')
    return make, labels


if __name__ == '__main__':
    main()
