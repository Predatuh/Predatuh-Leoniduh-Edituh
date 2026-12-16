# Predatuh's Leoniduh Edituh - GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
"""PHONE ↔ PC (Dec 15): website build codes (community.ple_code) and builds from the phone into My Builds
(mybuilds.from_web): a phone build goes in with the same checks as a new build, and the same code again replaces it."""
import pathlib
import sys

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth  # noqa: F401,E402  (adds engine/ to sys.path)
import community as C  # noqa: E402
import featurelib as fl  # noqa: E402
import mybuilds  # noqa: E402


def test_ple_code_reads_what_people_type():
    assert C.ple_code('PLE-7K3X-9QF2') == 'PLE-7K3X-9QF2'
    assert C.ple_code('ple 7k3x 9qf2') == 'PLE-7K3X-9QF2'
    assert C.ple_code('7K3X9QF2') == 'PLE-7K3X-9QF2'
    assert C.ple_code('PLE-7K3X-9QF') is None
    assert C.ple_code('SGV2-ABCDEFGH') is None
    assert C.ple_code('PLE-0O1I-9QF2') is None         # 0, O, 1 and I are never in a code


def _build(words, label='Phone build', code='PLE-AAAA-BBBB'):
    return {'code': code, 'label': label, 'tags': ['Lifted'],
            'car': {'model': '9c669788', 'preset': '00000000', 'name': ['00000000', '00000000'], 'plate': 'PLE BLD ',
                    'words': words, 'rows': [{'never': 'taken'}]}}


def test_from_web_adds_then_replaces(tmp_path):
    out, new = mybuilds.from_web(tmp_path, _build(['1c80385e', 'a16cdac3']))
    assert new and len(out['builds']) == 1
    b = out['builds'][0]
    assert b['source'] == 'phone' and b['web'] == 'PLE-AAAA-BBBB' and b['car']['rows'] == []
    out, new = mybuilds.from_web(tmp_path, _build(['1c80385e', 'a16cdac3', 'e46beb24'], label='Phone build v2'))
    assert not new and len(out['builds']) == 1
    assert out['builds'][0]['label'] == 'Phone build v2' and out['builds'][0]['car']['words'][-1] == 'e46beb24'
    out, new = mybuilds.from_web(tmp_path, _build(['1c80385e'], code='PLE-CCCC-DDDD'))
    assert new and len(out['builds']) == 2


def test_from_web_refuses_a_bad_car(tmp_path):
    with pytest.raises(fl.FeatureError):
        mybuilds.from_web(tmp_path, {'code': 'PLE-AAAA-BBBB', 'car': {'model': 'zzzz'}})
    with pytest.raises(fl.FeatureError):
        mybuilds.from_web(tmp_path, None)
