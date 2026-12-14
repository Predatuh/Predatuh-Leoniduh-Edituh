"""Predatuh’s Leoniduh Edituh's updater: checks the app's own GitHub repository for a newer release and installs it.

Every push to the repository's main branch that raises "version" in ple.json makes GitHub Actions build the installer
and publish it as the release v<version> (.github/workflows/release.yml). On every start the desktop app asks GitHub
for the latest release; when its version is newer than this one it downloads the release's *-Setup.exe and runs it
silently, which closes the app, installs the new version over it and starts it again.

A public repository needs no token. A private one needs a fine-grained personal access token with read-only access to
"Contents" of that one repository. It is kept in update.json in the app's data folder (never in the repository or the
program), set from the app's Settings page: {"repo": "Owner/Name", "token": "github_pat_...", "auto": true}.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

API = 'https://api.github.com'
UA = 'PredatuhLeoniduhEdituh-updater'
_VER = re.compile(r'^v?(\d+)\.(\d+)\.(\d+)$')


def parse(v):
    m = _VER.match(str(v or '').strip())
    return tuple(int(x) for x in m.groups()) if m else None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """GitHub answers an asset download with a redirect to its storage, which must be fetched without the token."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Updater:
    def __init__(self, data_dir, current, default_repo, exe_name):
        self.path = Path(data_dir) / 'update.json'
        self.current = current
        self.default_repo = default_repo
        self.exe_name = exe_name
        self.lock = threading.Lock()
        self.st = {'status': 'idle', 'current': current, 'latest': None, 'error': None, 'progress': None,
                   'total': None, 'checked': None, 'notes': None, 'testBuild': False}

    # ---- settings
    def settings(self):
        try:
            d = json.loads(self.path.read_text('utf-8'))
        except (OSError, ValueError):
            d = {}
        return {'repo': d.get('repo') or self.default_repo, 'token': d.get('token') or '', 'auto': d.get('auto', True) is not False}

    def public_settings(self):
        s = self.settings()
        t = s['token']
        return {'repo': s['repo'], 'auto': s['auto'], 'hasToken': bool(t), 'tokenHint': (t[:11] + '…' + t[-4:]) if len(t) > 20 else ('set' if t else '')}

    def save_settings(self, repo=None, token=None, auto=None):
        s = self.settings()
        if repo is not None:
            repo = str(repo).strip()
            if repo and not re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+', repo):
                raise ValueError('The repository must look like Owner/Name.')
            s['repo'] = repo or self.default_repo
        if token is not None:
            token = str(token).strip()
            if token and not re.fullmatch(r'[A-Za-z0-9_]{20,255}', token):
                raise ValueError('That doesn’t look like a GitHub token.')
            s['token'] = token
        if auto is not None:
            s['auto'] = bool(auto)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(s, indent=2), 'utf-8')
        try:
            os.chmod(self.path, 0o600)
        except OSError:
            pass
        return self.public_settings()

    def status(self):
        with self.lock:
            return dict(self.st, settings=self.public_settings())

    def _set(self, **kw):
        with self.lock:
            self.st.update(kw)

    # ---- GitHub
    def _get(self, url, token, accept='application/vnd.github+json', redirects=True):
        h = {'User-Agent': UA, 'Accept': accept, 'X-GitHub-Api-Version': '2022-11-28'}
        if token:
            h['Authorization'] = 'Bearer ' + token
        req = urllib.request.Request(url, headers=h)
        opener = urllib.request.build_opener() if redirects else urllib.request.build_opener(NoRedirect)
        return opener.open(req, timeout=20)

    def check(self):
        """Ask GitHub for the latest release. Sets status: no_token, up_to_date, available or error."""
        s = self.settings()
        self._set(status='checking', error=None)
        try:
            with self._get('%s/repos/%s/releases/latest' % (API, s['repo']), s['token']) as r:
                rel = json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code == 404 and not s['token']:        # a private repository (or no release yet): a token is needed to see it
                self._set(status='no_token', error=None, checked=time.time())
                return self.status()
            why = {401: 'GitHub refused the token (it may have expired).', 403: 'GitHub refused the token or is limiting requests.',
                   404: 'No release found. Check the repository name, that the token can read it, and that a release exists.'}
            self._set(status='error', error=why.get(e.code, 'GitHub answered HTTP %d.' % e.code), checked=time.time())
            return self.status()
        except (OSError, ValueError) as e:
            self._set(status='error', error='Couldn’t reach GitHub (%s).' % type(e).__name__, checked=time.time())
            return self.status()
        tag = rel.get('tag_name') or ''
        asset = next((a for a in rel.get('assets') or [] if str(a.get('name', '')).lower().endswith('setup.exe')), None)
        latest, cur = parse(tag), parse(self.current)
        # a TEST BUILD (Dec 14): this copy is newer than the latest release, so it's a pre-release nobody updates to yet
        # (release.yml publishes test builds as pre-releases; /releases/latest skips them). The page shows ALPHA for it,
        # and it goes away by itself once that build is promoted (the same Setup.exe becomes the latest release)
        info = {'latest': tag.lstrip('v') or None, 'notes': rel.get('html_url'), 'checked': time.time(), 'error': None,
                'testBuild': bool(latest and cur and cur > latest),
                'asset': {'url': asset['url'], 'name': asset['name'], 'size': asset.get('size')} if asset else None}
        if latest and cur and latest > cur and asset:
            self._set(status='available', **info)
        elif latest and cur and latest > cur:
            self._set(status='error', **dict(info, error='Release %s has no Setup.exe attached yet (GitHub may still be building it).' % tag))
        else:
            self._set(status='up_to_date', **info)
        return self.status()

    def download(self):
        """Download the available release's installer into a temp folder; returns its path."""
        with self.lock:
            asset = self.st.get('asset')
        if not asset:
            raise RuntimeError('No update to download.')
        s = self.settings()
        self._set(status='downloading', progress=0, total=asset.get('size'))
        try:
            r = self._get(asset['url'], s['token'], accept='application/octet-stream', redirects=False)
        except urllib.error.HTTPError as e:            # 302: the asset's storage address, fetched without the token
            if e.code not in (301, 302, 303, 307, 308) or not e.headers.get('Location'):
                self._set(status='error', error='The download failed (HTTP %d).' % e.code)
                raise
            r = urllib.request.build_opener().open(urllib.request.Request(e.headers['Location'], headers={'User-Agent': UA}), timeout=60)
        dest = Path(tempfile.mkdtemp(prefix='ple-update-')) / re.sub(r'[^A-Za-z0-9._-]', '_', asset['name'])
        done = 0
        with r, open(dest, 'wb') as f:
            while True:
                chunk = r.read(1 << 16)
                if not chunk:
                    break
                f.write(chunk)
                done += len(chunk)
                self._set(progress=done)
        if asset.get('size') and done != asset['size']:
            self._set(status='error', error='The download was cut short. It will try again next time.')
            raise RuntimeError('short download')
        self._set(status='downloaded')
        return dest

    def install(self, setup):
        """Run the installer silently on its own; it closes this app (CloseApplications), installs and starts it again."""
        self._set(status='installing')
        flags = 0
        if os.name == 'nt':
            flags = 0x00000008 | 0x00000200          # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
        subprocess.Popen([str(setup), '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CLOSEAPPLICATIONS', '/RESTARTAPPLICATIONS'],
                         creationflags=flags, close_fds=True)

    def run_auto(self, can_install=lambda: True, quit_app=lambda: None):
        """On start: check, and with automatic updates on, download and install a newer release."""
        st = self.check()
        if st['status'] != 'available' or not self.settings()['auto'] or not getattr(sys, 'frozen', False):
            return st
        try:
            setup = self.download()
        except Exception:
            return self.status()
        if not can_install():                         # a transfer started meanwhile: install on the next start
            self._set(status='waiting', error='The update is downloaded and installs when nothing is running.')
            return self.status()
        self.install(setup)
        time.sleep(1.5)
        quit_app()
        return self.status()
