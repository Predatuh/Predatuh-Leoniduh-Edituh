// Predatuh's Leoniduh Edituh - GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
// LEONIDUH ONLINE (Dec 15): the phone website. The website is the app's own page (ui/), so Garage, Add a car, the Mod
// shop and Tuning are the real ones with every option. There is no engine on a website, so this file answers the
// page's /api/ calls in the browser:
// - the catalogue the car pages read with no save open (Build mode) comes from ple-web/data/*.json, written by
//   tools/build_web.py from the engine itself when the site is built;
// - My Builds, favorites and settings are kept in this browser (localStorage);
// - each build saved here is also sent to the community server (community/worker.js version 4), which gives it a build
//   code (PLE-XXXX-XXXX) and, when this phone is linked to a PC, drops it in that PC's inbox for the desktop app;
// - anything that needs a save, a PS5 or GarlicSaves answers web_only (the page says it needs the desktop app).
// It runs before the page's own scripts (ui/index.html → web index.html, built by tools/build_web.py).
(() => {
  'use strict';
  window.PLE_WEB = true;
  document.documentElement.classList.add('ple-web');
  const ORIG = window.fetch.bind(window);
  const BASE = new URL('.', document.currentScript?.src || location.href).href.replace(/ple-web\/$/, '');
  const DATA = BASE + 'ple-web/data/';
  const KEY = 'pleweb:v1';

  // ---- this browser's store (try/catch: private windows and some in-app browsers refuse storage)
  let mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { mem = null; }
    if (!mem || typeof mem !== 'object') mem = {};
    mem.builds = Array.isArray(mem.builds) ? mem.builds : [];
    mem.favs = mem.favs && typeof mem.favs === 'object' ? mem.favs : {cars: [], builds: []};
    mem.settings = mem.settings && typeof mem.settings === 'object' ? mem.settings : {};
    if (!/^[0-9a-f]{32}$/.test(mem.id || '')) mem.id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    return mem;
  }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* kept for this visit only */ } }

  // ---- the snapshot the build wrote
  const snaps = {};
  const snap = name => snaps[name] ||= ORIG(DATA + name + '.json').then(r => { if (!r.ok) throw new Error('missing ' + name); return r.json(); });
  const clone = x => JSON.parse(JSON.stringify(x));

  // ---- answers
  const reply = (obj, status = 200) => new Response(JSON.stringify(obj), {status, headers: {'Content-Type': 'application/json'}});
  const refuse = (error, detail, status = 400) => reply(detail ? {error, detail} : {error}, status);
  const WEB_ONLY = 'That needs the desktop app on your PC. Here you can build cars and keep them as My Builds; open them on your PC to put them in a save.';

  let ver = null;                                   // the server's version: phone links and codes need version 4
  async function server(method, path, body) {
    const s = (await settings()).url;
    if (!s) throw Object.assign(new Error('community_off'), {code: 'community_off'});
    ver ||= ORIG(s.replace(/\/+$/, '') + '/health').then(r => r.json()).then(j => +j.version || 0).catch(() => { ver = null; return -1; });
    const v = await ver;
    if (v >= 0 && v < 4) throw Object.assign(new Error('server_old'), {code: 'server_old'});
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await ORIG(s.replace(/\/+$/, '') + path, {method, signal: ctl.signal,
        headers: {'X-PLE-Web': load().id, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined});
      let j = {}; try { j = await r.json(); } catch { /* not JSON */ }
      if (!r.ok) throw Object.assign(new Error(j.error || 'community_http_' + r.status), {code: j.error || 'community_http_' + r.status});
      return j;
    } catch (e) { if (!e.code) e.code = 'community_offline'; throw e; }
    finally { clearTimeout(t); }
  }

  async function settings() {
    const base = await snap('settings');
    // the desktop app's pop-ups (What's new, Choose your theme, the PS5 tutorial) aren't for the website
    const ver = (await snap('state')).appVersion || '';
    return {...base, admin: false, mod: false, modName: '', customUrl: false, count: false, ...load().settings,
      url: base.url, seenVersion: ver, tutorialPopup: false};
  }

  let models = null;
  async function modelInfo(m) { models ||= await snap('models'); return models[m] || null; }

  async function listing() {
    const out = [];
    for (const b of load().builds) out.push({...b, model: b.car.model, modelLabel: (await modelInfo(b.car.model))?.label || b.modelLabel || '', code: b.web || null});
    return {builds: out};
  }

  // a build to the server: a new one gets its code, one with a code is updated. Linked: it's in the PC's inbox now.
  async function sync(b) {
    try {
      const r = await server('POST', '/web/builds' + (b.web ? '/' + encodeURIComponent(b.web) : ''),
        {label: b.label, tags: b.tags, modelLabel: (await modelInfo(b.car.model))?.label || '', car: b.car});
      b.web = r.code; b.synced = Math.floor(Date.now() / 1000); b.sentPc = !!r.sent; store();
      return {code: r.code, sent: !!r.sent};
    } catch (e) {
      if (e.code === 'not_yours' || e.code === 'not_found') { delete b.web; store(); return sync(b); }   // this browser's copy of an old code
      b.synced = 0; store(); return {offline: e.code};
    }
  }
  async function syncWaiting() {                // builds saved while offline (or before linking) go up when it can
    let sent = 0;
    for (const b of load().builds) if (!b.synced) { const r = await sync(b); if (r.offline) break; if (r.sent) sent++; }
    return sent;
  }

  const plateOf = p => (String(p || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean).join(' ').slice(0, 8) || 'PLE BLD').padEnd(8).slice(0, 8);
  const label = (t, fb) => String(t || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 60) || fb;
  const tags = x => Array.isArray(x) ? x.slice(0, 8).map(t => String(t).split(/\s+/).filter(Boolean).join(' ').slice(0, 24)).filter(Boolean) : [];

  async function buildsNew(body) {
    const model = String(body.model || '').toLowerCase(), info = await modelInfo(model);
    if (!/^[0-9a-f]{8}$/.test(model) || !info) return refuse('share_unknown_model');
    const words = Array.isArray(body.words) ? body.words.map(w => String(w).toLowerCase()).filter(w => /^[0-9a-f]{8}$/.test(w)) : [];
    if (!words.length) return refuse('build_no_parts');
    const S = load();
    if (S.builds.length >= 300) return refuse('builds_full');
    const b = {id: 'b' + [...crypto.getRandomValues(new Uint8Array(5))].map(x => x.toString(16).padStart(2, '0')).join(''),
      label: label(body.label, info.label), tags: tags(body.tags), source: 'build', created: Math.floor(Date.now() / 1000),
      car: {model, preset: info.preset || '00000000', name: ['00000000', '00000000'], plate: plateOf(body.plate), words, rows: []}};
    S.builds.unshift(b); store();
    const r = await sync(b);
    return reply({...(await listing()), ...r});
  }
  async function buildsUpdate(body) {
    const S = load(), hit = S.builds.find(b => b.id === body.id);
    if (!hit) return refuse('stale_item');
    if (body.delete === true) { S.builds.splice(S.builds.indexOf(hit), 1); store(); return reply(await listing()); }
    if (body.label != null) hit.label = label(body.label, hit.label);
    if (body.tags != null) hit.tags = tags(body.tags);
    if (Array.isArray(body.words)) {
      const words = body.words.map(w => String(w).toLowerCase()).filter(w => /^[0-9a-f]{8}$/.test(w));
      if (!words.length) return refuse('build_no_parts');
      hit.car = {...hit.car, words}; hit.edited = Math.floor(Date.now() / 1000);
    }
    store();
    const r = await sync(hit);
    return reply({...(await listing()), ...r});
  }
  async function buildsImport(body) {             // a PLE- code someone else made: into this phone's My Builds
    const m = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^PLE(?=[A-Z0-9]{8}$)/, '');
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(m)) return refuse('web_code_only', 'Here you can open PLE- build codes. SGV codes open in the desktop app.');
    let got;
    try { got = (await server('GET', '/web/builds/' + m)).build; }
    catch (e) { return refuse(e.code === 'not_found' ? 'ple_code_unknown' : e.code); }
    const S = load(), info = await modelInfo(got?.car?.model);
    if (!info) return refuse('share_unknown_model');
    S.builds.unshift({id: 'b' + [...crypto.getRandomValues(new Uint8Array(5))].map(x => x.toString(16).padStart(2, '0')).join(''),
      label: label(got.label, info.label), tags: tags(got.tags), source: 'code', created: Math.floor(Date.now() / 1000),
      car: {...got.car, rows: []}, synced: 0});
    store();
    return reply(await listing());
  }

  async function phone() {
    try { const r = await server('GET', '/link/me'); return {side: 'web', linked: !!r.linked, created: r.created}; }
    catch (e) { return {refused: e.code}; }
  }

  async function answer(path, q, method, body) {
    switch (path) {
      case '/api/state': {
        const st = clone(await snap('state'));
        return reply(Object.assign(st, {slots: [], web: true, devCopy: false, dataUsedBefore: true, job: null, canQuit: false,
          update: null, hasSession: false, console: null, paired: false, user: null, users: [], shell: 'web'}));
      }
      case '/api/community/settings': {
        if (method === 'POST') {
          const S = load();
          for (const k of ['theme', 'seenVersion', 'tutorialPopup', 'platform', 'xboxAck', 'maker']) if (k in body) S.settings[k] = body[k];
          store();
        }
        return reply(await settings());
      }
      case '/api/garage': return reply(await snap('garage'));
      // savegarage.dev sends its 3D models only to an app on the player's own computer (a website gets 403), so the
      // website has no 3D: the Mod shop lists every part from the app's own shop lists (modshop.js listsOnly)
      case '/api/models3d': return reply({feature: 'models3d', assets: {base: '', no3d: true}, source: 'none on the website'});
      case '/api/garage/donors': return reply(await snap('donors'));
      case '/api/garage/part-notes': return reply(method === 'POST' ? {} : {});
      case '/api/build-art': return reply({items: {}});
      case '/api/garlic/stats': return reply({ok: false, closed: false});
      case '/api/local-library': return reply({files: []});
      case '/api/offline-backups': return reply({backups: [], recoveries: [], sent: [], sentIds: [], notDecrypted: [], consoles: {}, folder: ''});
      case '/api/builds': return reply(await listing());
      case '/api/builds/new': return buildsNew(body);
      case '/api/builds/update': return buildsUpdate(body);
      case '/api/builds/import': return buildsImport(body);
      case '/api/favs': {
        const S = load();
        if (method === 'POST') {
          const kind = body.kind === 'builds' ? 'builds' : 'cars', key = String(body.key || '').slice(0, 80), list = S.favs[kind] ||= [];
          const i = list.indexOf(key);
          if (body.on === true && i < 0 && key) list.push(key); else if (body.on !== true && i >= 0) list.splice(i, 1);
          store();
        }
        return reply(S.favs);
      }
      case '/api/community/count-build': return reply({ok: true});   // the server counts a website build when it's saved
      case '/api/community/list': case '/api/community/botw':
        return reply({refused: 'web_community', detail: 'Community builds open in the desktop app for now.', builds: [], total: 0});
      case '/api/community/compat': return reply({models: {}});
      case '/api/phone': return reply(await phone());
      case '/api/phone/claim': {
        try { await server('POST', '/link/claim', {code: body.code, name: /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android phone' : 'Phone'}); }
        catch (e) { return reply({refused: e.code}); }
        for (const b of load().builds) b.synced = 0;      // every build already saved here goes to the PC too
        store();
        const sent = await syncWaiting();
        return reply({...(await phone()), sent});
      }
      case '/api/phone/unlink': {
        try { await server('POST', '/link/unlink', {}); } catch (e) { return reply({refused: e.code}); }
        return reply(await phone());
      }
    }
    if (path.startsWith('/api/community/')) return reply({refused: 'web_only', detail: WEB_ONLY});
    return refuse('web_only', WEB_ONLY, 404);
  }

  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return ORIG(input, init);
    const method = (init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
    let body = {};
    if (method === 'POST' && typeof init.body === 'string') { try { body = JSON.parse(init.body) || {}; } catch { body = {}; } }
    try { return await answer(url.pathname, url.searchParams, method, body); }
    catch (e) { console.warn('[ple-web]', url.pathname, e); return refuse('web_error', String(e?.message || e), 500); }
  };

  // ---- the website's own bits around the page
  // only the car pages: Home, the save pages and the PC-only tools aren't here
  const PAGES = ['garage', 'mods', 'tune', 'addcar', 'showroom', 'credits'];
  function onRoute() {
    const r = (location.hash.replace(/^#\/?/, '') || '').split('/')[0];
    if (!PAGES.includes(r)) location.replace('#/garage');
  }
  window.addEventListener('hashchange', onRoute);
  onRoute();
  // builds saved offline go up when the phone is back online
  window.addEventListener('online', () => { syncWaiting().catch(() => {}); });
  setTimeout(() => { syncWaiting().catch(() => {}); }, 4000);
})();
