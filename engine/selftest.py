"""Release check: does the packed app have everything it needs? (Predatuh, Dec 13)

The copy on the owner's PC runs the project folder's files; the copy people download from GitHub is a packed .exe built
on GitHub's servers. A file the .exe leaves out (a data file next to the engine's modules, a page file, a helper) breaks
only the downloaded copy. The release workflow runs this inside the packed app before it publishes anything:

    PredatuhLeoniduhEdituh.exe --mod selftest        (engine/desktop.py runs it as a helper module)

It starts the engine on a free port with a throw-away data folder (usage counting off, no PS5, no sign-in), asks it for
its state and its page, checks the page's own files, the engine's data files, the license files and that a helper
module starts through the .exe. Exit code 0 when all is well, 1 otherwise; the report goes to stdout and, when
PLE_SELFTEST_OUT names a file, into that file too (a windowed .exe has no console). Works from source as well:
python engine/main.py --mod selftest."""
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request

REPORT = []


def say(ok, what):
    REPORT.append(('ok  ' if ok else 'FAIL') + '  ' + what)
    return ok


def free_port():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    port = s.getsockname()[1]
    s.close()
    return port


def run():
    data = tempfile.mkdtemp(prefix='ple-selftest-')
    with open(os.path.join(data, 'community.json'), 'w', encoding='utf-8') as f:
        json.dump({'count': False}, f)                      # never counted on the community server
    port, token = free_port(), secrets.token_urlsafe(24)
    os.environ.update({'SAVEGARAGE_DESKTOP': '1', 'SAVEGARAGE_NO_BROWSER': '1', 'SAVEGARAGE_PORT': str(port),
                       'SAVEGARAGE_TOKEN': token, 'SAVEGARAGE_DATA': data})
    import app                                              # reads the settings above at import
    say(True, 'engine %s, app %s, %s' % (app.VERSION, app.APP_VERSION, 'packed .exe' if app.FROZEN else 'from source'))

    # the page's own files, and the files index.html loads
    for rel in ('index.html', 'classic.html', 'ple/app.js', 'ple/neon.css', 'ple/errors.js', 'ple/more4.js', 'ple/vehhandling.json',
                'app.js', 'styles.css'):
        say((app.UI / rel).is_file(), 'page file ui/%s' % rel)
    # the Tutorial page's pictures (Dec 14)
    pics = ('1-home', '2-pair', '3-download', '4-account', '5-tuning', '6-save', '7-send')
    lost = [p for p in pics if not (app.UI / 'ple' / 'tutorial' / (p + '.webp')).is_file()]
    say(not lost, 'Tutorial pictures ui/ple/tutorial%s' % (': missing ' + ', '.join(lost) if lost else ''))
    # the Choose your theme pop-up's pictures (first install, Dec 15): one per theme
    shots = ['neon', 'gator', 'sunset', 'lights'] + ['flat-' + t for t in ('dark', 'light', 'amoled', 'slate', 'graphite', 'midnight', 'forest', 'crimson', 'sand', 'contrast')]
    lost = [p for p in shots if not (app.UI / 'ple' / 'themes' / (p + '.webp')).is_file()]
    say(not lost, 'Theme pictures ui/ple/themes%s' % (': missing ' + ', '.join(lost) if lost else ''))
    import pagecheck
    missing = pagecheck.check(app.UI)
    say(not missing, 'every file index.html loads%s' % (': missing ' + ', '.join(missing) if missing else ''))

    # the license and credit files that go with the app (GPL v3 and Save Garage's NOTICE)
    for rel in ('LICENSE', 'NOTICE', 'CREDITS.md', 'ple.json'):
        say((app.ROOT / rel).is_file(), rel)

    # data files the engine reads next to its own modules
    import charlooks
    say(bool(charlooks.SLIDERS), 'engine data: bodysliders.json (body sliders)')
    import garage
    say(len(garage.PLE_MAKES) > 100, 'engine data: ple_makes.json (Add a car by make)')

    # a helper module through the .exe (the PS5 search, the download and the send-back all run this way)
    try:
        r = subprocess.run(app.py_cmd('poc.dt_discovery', '--help'), capture_output=True, text=True, timeout=60,
                           env=app.vendor_env(), creationflags=getattr(app, 'NOWIN', 0))
        say(r.returncode == 0 and 'usage' in (r.stdout + r.stderr).lower(),
            'helper module poc.dt_discovery starts (exit %s)' % r.returncode)
    except Exception as e:
        say(False, 'helper module poc.dt_discovery: %s' % e)
    for name in ('dl_worker',):
        say(any(os.path.isfile(os.path.join(d, name + '.py')) for d in sys.path if d),
            'engine worker %s' % name)

    # the window's own files (Dec 16): a user whose antivirus had removed Microsoft.Web.WebView2.Core.dll got only a
    # traceback. Found the way pywebview finds them when it opens the window (webview.util.interop_dll_path)
    if os.name == 'nt' and app.FROZEN:
        try:
            from webview.util import interop_dll_path
            for dll in ('Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll'):
                try:
                    say(os.path.isfile(interop_dll_path(dll)), 'window file %s' % dll)
                except Exception as e:
                    say(False, 'window file %s: %s' % (dll, e))
            try:
                native = interop_dll_path('win-x64')
                say(os.path.isfile(os.path.join(native, 'WebView2Loader.dll')), 'window file WebView2Loader.dll (win-x64)')
            except Exception as e:
                say(False, 'window file WebView2Loader.dll (win-x64): %s' % e)
        except Exception as e:
            say(False, 'window package (pywebview): %s' % e)

    # the engine itself: its state and its page
    threading.Thread(target=app.main, daemon=True, name='engine').start()
    op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    state = None
    for _ in range(150):
        try:
            req = urllib.request.Request('http://127.0.0.1:%d/api/state' % port, headers={'X-SaveGarage-Token': token})
            with op.open(req, timeout=2) as r:
                state = json.loads(r.read().decode('utf-8'))
            break
        except Exception:
            time.sleep(0.2)
    say(isinstance(state, dict) and state.get('version') == app.VERSION, 'engine answers /api/state')
    if isinstance(state, dict):
        say(not state.get('uiMissing'), 'engine sees the whole page%s' % (
            ': ' + ', '.join(state['uiMissing']) if state.get('uiMissing') else ''))
    try:                                                    # as the window opens it: the token sets a cookie, then /
        import http.cookiejar
        jar = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        req = urllib.request.Request('http://127.0.0.1:%d/?sg_token=%s' % (port, token))
        with jar.open(req, timeout=5) as r:
            page = r.read().decode('utf-8', 'replace')
        say('ple/app.js' in page, 'engine serves the page')
    except Exception as e:
        say(False, 'engine serves the page: %s' % e)
    for path in ('/api/builds', '/api/garage?file=__workbench__', '/api/community/settings'):
        try:
            req = urllib.request.Request('http://127.0.0.1:%d%s' % (port, path), headers={'X-SaveGarage-Token': token})
            with op.open(req, timeout=10) as r:
                say(r.status == 200, 'engine answers %s' % path)
        except Exception as e:
            say(False, 'engine answers %s: %s' % (path, e))


def main():
    try:
        run()
    except BaseException as e:
        say(False, 'the check itself failed: %r' % (e,))
    text = '\n'.join(REPORT) + '\n'
    failed = sum(1 for line in REPORT if line.startswith('FAIL'))
    text += ('%d check(s) failed\n' % failed) if failed else 'all %d checks passed\n' % len(REPORT)
    out = os.environ.get('PLE_SELFTEST_OUT')
    if out:
        with open(out, 'w', encoding='utf-8') as f:
            f.write(text)
    try:
        sys.stdout.write(text)
        sys.stdout.flush()
    except Exception:
        pass
    os._exit(1 if failed else 0)


if __name__ == '__main__':
    main()
