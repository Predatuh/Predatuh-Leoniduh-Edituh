// Predatuh’s Leoniduh Edituh 1.6.11 (Dec 20 2026, Tanner: "Can we add the classic editor features to mine so they
// don't have to go to the classic"): Save Garage's 3D Wardrobe (ui/wardrobe/, GPL v3, NotHGM; the "new Wardrobe") as a
// page of the neon app, #/wardrobe3d. The wardrobe mounts through its host bridge (ui/wardrobe/CONTRACT.md section 3);
// this file is the neon side of that bridge, in place of the classic page's nw3Host:
//  - the outfits it writes go into THIS app's edits (draft.outfitEditor[who].slots, the same shape the Wardrobe extras
//    outfit builder and the classic Outfit editor use), so Save & download writes them with everything else;
//  - the 3D models list is read the classic page's way (m3dManifest and its helpers below, copied from ui/app.js with the
//    cars' and guns' parts left out: the wardrobe draws people only);
//  - the "play as another character" parts point to the neon Character swap page.
// Save Garage's design tokens (ui/tokens.css) are loaded the first time the page opens: the wardrobe's own CSS reads them.
'use strict';
(() => {
  const M = window.PLE_MORE?._;
  if (!M) return;
  const {P, esc, toast, errText, VIEWS, head} = M;
  const W = {models3d: null, oe: {}, check: {}, root: null, inst: null, run: null, again: false, failed: '', who: 'lucia', css: false};
  const ver = () => (P.ST?.appVersion ? '?v=' + encodeURIComponent(P.ST.appVersion) : '');
  const M3D_FILE = /^(?!.*\.\.)[A-Za-z0-9_-][A-Za-z0-9_./-]{0,200}\.glb$/;
  const M3D_HEX = /^[0-9a-f]{8}$/;
  const M3D_WAITS = [1500, 4000];
  let G3D_MOD_SYNC = null, GN3_SYNC = null;
  // the cars and guns aren't drawn here: their readers answer nothing, so the list keeps the people only
  const g3dModule = async () => ({readGarage: () => ({}), readCargo: () => ({})});
  const gn3Module = async () => ({readWeapons: () => null});
  const gaCarpics = () => null;
  const m3dErr = (kind, extra = {}) => Object.assign(new Error(`3D assets: ${kind}`), {kind, ...extra});

  async function m3dGetJson(url, {stall = 20000, cap = 180000, fetchFn = fetch} = {}) {
    const ctl = new AbortController();
    let why = '', idle = null;
    const kick = () => { clearTimeout(idle); idle = setTimeout(() => { why = 'stalled'; ctl.abort(); }, stall); };
    const all = setTimeout(() => { why = 'slow'; ctl.abort(); }, cap);
    kick();
    try {
      let r;
      try {
        r = await fetchFn(url, {credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', cache: 'no-cache', signal: ctl.signal});
      } catch (e) { throw m3dErr(why || 'network', {name: e?.name || ''}); }
      if (!r.ok) throw m3dErr('http', {status: r.status});
      let text = '';
      try {
        const rd = r.body?.getReader?.();
        if (rd) {
          const dec = new TextDecoder(), parts = [];
          for (;;) {
            const {done, value} = await rd.read();
            if (done) break;
            kick();
            parts.push(dec.decode(value, {stream: true}));
          }
          parts.push(dec.decode());
          text = parts.join('');
        } else text = await r.text();
      } catch (e) { throw m3dErr(why || 'network', {name: e?.name || '', status: r.status}); }
      try { return JSON.parse(text); } catch { throw m3dErr('json', {status: r.status}); }
    } finally { clearTimeout(idle); clearTimeout(all); }
  }
  async function m3dFetchJson(url, {waits = M3D_WAITS, sleep = ms => new Promise(f => setTimeout(f, ms)), fetchFn = fetch, ...o} = {}) {
    let last = null;
    for (let i = 0; i <= waits.length; i++) {
      if (i) await sleep(waits[i - 1]);
      try { return await m3dGetJson(url, {fetchFn, ...o}); } catch (e) {
        last = Object.assign(e, {tries: i + 1});
        if (e.kind === 'http' && [401, 403, 404, 410].includes(e.status)) break;
      }
    }
    if (last.kind === 'network') {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
      try {
        await fetchFn(url, {method: 'HEAD', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl.signal});
        last.kind = 'cors';
      } catch { /* not reached at all */ } finally { clearTimeout(t); }
    }
    throw last;
  }
  async function m3dManifest(base) {
    const j = await m3dFetchJson(new URL('manifest.json', base).href);
    if (!j || typeof j !== 'object' || Array.isArray(j)) throw m3dErr('format', {tries: 1});
    const side = async (path, quiet) => { try { return await m3dFetchJson(new URL(path, base).href, {waits: [1500]}); } catch (e) { console.info(`3D: ${path} did not load (${e.kind})`); return quiet; } };
    try {
      const out = {bases: {}, garments: {}, vehicles: {}, garage: {}, chars: {}, items: {lucia: {}, jason: {}}};
      // the web3d export's format (1.51.0): cars made of a body and parts, per configuration (garage3d.js readGarage)
      if (String(j?.format || '').startsWith('save-garage-web3d/')) {
        try { const g3 = await g3dModule(); out.garage = g3.readGarage(j, base); G3D_MOD_SYNC ||= g3; } catch { /* no cars then */ }   // (G3D_MOD_SYNC: a parked car's picture is its closest configuration's)
        // the truck-bed cargo props (1.57.0, garage3d.js readCargo): models of their own, read for the Garage's 3D views
        try { out.cargo = (await g3dModule()).readCargo?.(j, base) || {}; } catch { out.cargo = {}; }
        // the guns (1.57.0, guns3d.js readWeapons): the "weapons" section, which only this version reads (older pages
        // never look at it); null without one, and then no gun has a 3D button
        out.weapons = null;
        if (j.weapons) { try { const gn = await gn3Module(); out.weapons = gn.readWeapons(j, base); GN3_SYNC ||= gn; } catch { /* no guns in 3D then */ } }
      }
      // and Lucia's and Jason's hair models (1.51.0: Story hairstyles' 3D buttons), by hair kit; the biggest file where
      // the export has two for one kit (a short stub and the whole style)
      const hair = String(j?.format || '').startsWith('save-garage-web3d/') && Array.isArray(j.garments) ? j.garments.filter(g => g && g.slot === 'hair' && typeof g.item_id === 'string') : [];
      const src = x => {
        if (!x || typeof x.file !== 'string' || !M3D_FILE.test(x.file)) return null;
        const url = new URL(x.file, base).href, n = Number(x.size ?? x.bytes);
        return url.startsWith(base) ? {url, size: Number.isFinite(n) && n > 0 ? n : 0, meshopt: true} : null;
      };
      // the HD+ tier (1.57, dev_scratch/research/wardrobe3d/04-hdplus-contract.md): read only in its known format; then
      // each entry with an HD+ file has tiers().hdp, and out.hdplus says the tier is there (the new Wardrobe offers it)
      const hdp = j?.hdplus?.format === 'save-garage-hdplus/1';
      out.hdplus = hdp ? {format: j.hdplus.format, totals: j.hdplus.totals && typeof j.hdplus.totals === 'object' ? j.hdplus.totals : null} : null;
      // a file in both tiers: {web, hd} (and hdp, the HD+ file or null, with that tier); hd as {hd: {file}}, {file_hd},
      // or {tiers: {hd: {file}}}. A character's HD+ hair is two files (04-hdplus-contract.md: hair.hdp is the scalp and
      // hair.hdp.face the brows and lashes): the face one is kept as hdpFace, so the HD+ scalp never sits over the web
      // tier's brows and lashes
      const tiers = x => {
        if (!x || typeof x !== 'object') return null;
        const web = src(x.tiers?.web) || src(x), hd = src(x.tiers?.hd) || src(x.hd) || src(x.file_hd ? {file: x.file_hd, bytes: x.bytes_hd} : null);
        const face = hdp ? src(x.hdp?.face) : null;
        return web || hd ? {web: web || hd, hd: hd || null, ...(hdp ? {hdp: src(x.hdp)} : {}), ...(face ? {hdpFace: face} : {})} : null;
      };
      const rgb = t => (typeof t === 'string' && /^#[0-9a-fA-F]{6}$/.test(t)) ? t
        : Array.isArray(t) && t.length === 3 && t.every(n => Number.isInteger(n) && n >= 0 && n < 256) ? t : null;
      const hex = (v, n) => typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v);
      const hides = h => (Array.isArray(h) ? h : []).filter(x => Array.isArray(x) && hex(x[0], 8) && typeof x[1] === 'string' && /^[0-9a-f]{1,64}$/.test(x[1])).slice(0, 64).map(x => [x[0], x[1]]);
      // the game rooms drawn behind the 3D views (bd3: tools' web3d backdrops), each a file and a few of its lamps
      out.backdrops = {};
      for (const k of ['wardrobe', 'garage']) {
        const x = j?.backdrops?.[k], f = src(x);
        if (!f) continue;
        const lights = (Array.isArray(x.lights) ? x.lights : []).slice(0, 4).filter(l => Array.isArray(l?.p) && l.p.length === 3 && l.p.every(Number.isFinite))
          .map(l => ({p: l.p.map(v => Math.max(-50, Math.min(50, v))), colour: typeof l.colour === 'string' && /^#[0-9a-fA-F]{6}$/.test(l.colour) ? l.colour : '#ffd2a0'}));
        out.backdrops[k] = {...f, lights};
      }
      if (j?.format === 'save-garage-web3d/1') {
        for (const w of ['lucia', 'jason']) {
          const c = j.characters?.[w], b = tiers(c?.base);
          if (!b) continue;
          const layers = {}, poses = {};
          for (const [g, l] of Object.entries(c.base.mesh_layers || {}).slice(0, 64)) if (hex(g, 16) && hex(l, 8)) layers[g] = l;
          for (const [k, x] of Object.entries(c.poses || {}).slice(0, 200)) {
            const f = /^[a-z0-9_+.-]{1,80}$/.test(k) && typeof x?.file === 'string' && /\.json$/.test(x.file) && !x.file.includes('..') ? new URL(x.file, base).href : '';
            if (f.startsWith(base)) poses[k] = f;
          }
          out.chars[w] = {base: b, hair: tiers(c.hair), layers, poses, shape: hex(c.base.body_shape, 8) ? c.base.body_shape : ''};
          out.bases[w] = b.web;
        }
        const G = Array.isArray(j.garments) ? j.garments : [];
        for (const [k, list] of Object.entries(j.garments_by_item || {})) {
          const [w, id] = k.split(':');
          if (!out.items[w] || !hex(id, 8) || !Array.isArray(list)) continue;
          // a hair kit the export has twice (a short stub and the whole style): the biggest file
          const e = list.map(i => G[i]).filter(g => g && g.character === w && g.item_id === id && tiers(g))
            .sort((a, b) => (a.slot === 'hair' && b.slot === 'hair' ? (Number(b.bytes) || 0) - (Number(a.bytes) || 0) : 0))[0];
          if (!e) continue;
          out.items[w][id] = {src: tiers(e), slot: typeof e.slot === 'string' ? e.slot.slice(0, 40) : '', layer: hex(e.layer, 8) ? e.layer : '',
            hides: hides(e.hides), rgb: rgb(e.preset_rgb), tint: e.colours_baked === false ? rgb(e.preset_rgb) : null, hair: e.strand_hair === true,
            drawable: hex(e.drawable_hash, 8) ? e.drawable_hash : id, body: e.kind === 'body',
            tag: typeof e.colour_tag === 'string' ? e.colour_tag.slice(0, 24) : '', similar: e.stand_in === true,   // a similar model of the same type (its own isn't in the game files)
            n: typeof e.hash_db?.name === 'string' && /^[a-z0-9_]{1,80}$/.test(e.hash_db.name) ? e.hash_db.name : ''};
          out.garments[id] ||= {src: out.items[w][id].src.web, slot: out.items[w][id].slot, tint: out.items[w][id].tint};
        }
        // the game's whole story looks (hd only): per character, by the game's outfit id
        out.looks = {lucia: {}, jason: {}};
        for (const w of ['lucia', 'jason']) for (const x of (Array.isArray(j.looks?.[w]) ? j.looks[w] : []).slice(0, 2000)) {
          const t = tiers(x), hair = src(x?.hd?.hair) || src(x?.hair);
          if (t && hex(x.outfit_id, 8)) out.looks[w][x.outfit_id] ||= {src: t, hair: hair ? {web: hair, hd: hair} : null};
        }
        // the catalogue's garment pictures (tools/thumbs3d), when the assets have them
        // (none: the cards show an icon)
        out.thumbs = {lucia: new Set(), jason: new Set()};
        const tj = await side('thumbs/manifest.json', null);
        if (tj?.format === 'save-garage-thumbs/1') for (const w of ['lucia', 'jason']) out.thumbs[w] = new Set((tj.items?.[w] || []).filter(id => hex(id, 8)));
        // the faces of the game's people (1.61.0, npcfaces: ui/npcfaces.js), by model hash; none: the looks keep their initials
        out.npcFaces = globalThis.SGNpcFaces?.faces(tj) || new Set();
        if (globalThis.SGNpcFaces && !out.npcFaces.size) out.npcFaces = globalThis.SGNpcFaces.faces(await side('thumbs/npc/manifest.json', null));   // their own list, if not merged in
        // the hairstyles' pictures (tools/thumbs3d --hair: each hair kit on the character's head), for Story hairstyles
        // (none: the cards show the scissors)
        out.hairThumbs = {lucia: new Set(), jason: new Set()};
        const hj = await side('thumbs/hair/manifest.json', null);
        if (hj?.format === 'save-garage-hair-thumbs/1') for (const w of ['lucia', 'jason']) out.hairThumbs[w] = new Set((hj.items?.[w] || []).filter(id => hex(id, 8)));
        // the Garage's car pictures (1.55.0, tools/carpics), when the assets have them
        out.carpics = null;
        try { out.carpics = gaCarpics(await side('carpics/manifest.json', null), base); } catch { /* no pictures: the cars keep the pictures the page has */ }
        out.web3d = true;
        out.hd = Object.values(out.chars).some(c => c.base.hd) || Object.values(out.items).some(m => Object.values(m).some(g => g.src.hd));
      }
      for (const w of ['lucia', 'jason']) { const b = src(j?.bases?.[w]); if (b && !out.bases[w]) out.bases[w] = b; }
      for (const [k, x] of Object.entries(Array.isArray(j?.garments) ? {} : j?.garments || {})) {
        const f = src(x);
        if (f && M3D_HEX.test(k)) out.garments[k] = {src: f, slot: typeof x.slot === 'string' ? x.slot.slice(0, 40) : '', tint: rgb(x.tint)};
      }
      for (const g of hair) {
        const f = src({file: g.file, size: g.bytes}), cur = out.garments[g.item_id];
        if (f && M3D_HEX.test(g.item_id) && (!cur || (cur.slot === 'hair' && cur.src.size < f.size))) out.garments[g.item_id] = {src: f, slot: 'hair', tint: null};
      }
      for (const [k, x] of Object.entries(j?.vehicles || {})) {
        const f = src(x);
        if (!f || !M3D_HEX.test(k)) continue;
        const configs = {};
        for (const [n, c] of Object.entries(x.configs || {}).slice(0, 40)) { const cf = src(c); if (cf) configs[String(n).slice(0, 40)] = cf; }
        out.vehicles[k] = {src: f, paint: (Array.isArray(x.paint) ? x.paint : []).filter(p => typeof p === 'string' && p).slice(0, 20).map(p => p.slice(0, 60)), configs};
      }
      return out;
    } catch (e) { throw m3dErr('format', {tries: 1, name: e?.name || ''}); }
  }
  // ---- the 3D models list (GET /api/models3d, then the assets' manifest.json)
  async function loadModels3d() {
    if (W.models3d && !W.models3d.failed && !W.models3d.error) return;
    W.models3d = {loading: true};
    let r;
    try { r = await P.api('/api/models3d'); } catch (e) { W.models3d = {failed: e.code || 'request_failed'}; P.render(true); return; }
    W.models3d = r && r.assets ? r : {failed: 'request_failed'};
    const base = W.models3d.assets?.base;
    if (base) {
      try { W.models3d.manifest = await m3dManifest(base); }
      catch (e) { W.models3d.manifest = null; W.models3d.error = {kind: e?.kind || 'other', status: e?.status || 0}; }
    }
    W.models3d.loading = false;
    W.inst?.update?.();
    P.render(true);
  }
  // ---- the save's outfits (GET /api/outfit-editor), and the check of the staged ones (POST /api/outfit-editor/check)
  async function oeLoad(file, force) {
    if (W.oe[file] && !force) return;
    W.oe[file] = {loading: true};
    try { W.oe[file] = await P.api('/api/outfit-editor?file=' + encodeURIComponent(file)); } catch (e) { W.oe[file] = {failed: e.code || 'request_failed'}; }
  }
  const oeChar = (file, who) => W.oe[file]?.characters?.find(c => c.key === who);
  const oeDraft = (file, who) => { const d = P.draft(file); d.outfitEditor ||= {}; return d.outfitEditor[who] ||= {slots: {}, acknowledgeUnverified: true}; };
  const oeOrig = (c, slot) => { const x = c.slots.find(z => z.slot === slot); return !x || x.empty ? null : {kits: x.kits.map(k => [k.id, k.state]), label: x.label, flag: x.flag}; };
  const oeNow = (file, who, c, slot) => { const d = P.draft(file).outfitEditor?.[who]?.slots || {}; return slot in d ? d[slot] : oeOrig(c, slot); };
  const oeEdit = oe => Object.fromEntries(Object.entries(oe || {}).filter(([, v]) => Object.keys(v?.slots || {}).length));
  let autoT = null;
  function autoCheck(file) {
    clearTimeout(autoT);
    autoT = setTimeout(async () => {
      const ed = oeEdit(P.draft(file).outfitEditor);
      if (!Object.keys(ed).length) { delete W.check[file]; return; }
      const sent = JSON.stringify(ed);
      let r;
      try { r = await P.api('/api/outfit-editor/check', {body: {file, edit: ed}}); } catch (e) { r = {refused: e.code || 'request_failed'}; }
      if (JSON.stringify(oeEdit(P.draft(file).outfitEditor)) !== sent) return;
      W.check[file] = {...r, auto: true};
      W.inst?.update?.();
    }, 350);
  }
  function oeSet(file, who, slot, target) {
    const c = oeChar(file, who), dr = oeDraft(file, who);
    if (target && !target.kits.length) target = {...target, flag: 0};
    if (c && JSON.stringify(target) === JSON.stringify(oeOrig(c, slot))) delete dr.slots[slot]; else dr.slots[slot] = target;
    if (!Object.keys(dr.slots).length) delete P.draft(file).outfitEditor[who];
    P.saveDraft();
    delete W.check[file];
    autoCheck(file);
  }
  // ---- the host bridge (ui/wardrobe/CONTRACT.md section 3)
  const T = x => (window.SGI18N?.tr ? window.SGI18N.tr(x) : x);
  function host() {
    const file = () => P.slot()?.file || '';
    return {contract: 1, version: P.ST?.appVersion || '', demo: false, file, who: () => W.who,
      api: (path, body) => P.api(path, body === undefined ? undefined : {body}), T, esc, lang: () => 'en',
      experimental: () => true,
      platform: () => (P.ST?.platform?.source === 'xbox' || P.ST?.xboxCloudSession ? 'xbox' : 'ps5'),
      models3d: () => W.models3d, loadModels3d: () => loadModels3d(),
      viewerModule: () => import('../viewer3d.js' + ver()).then(m => { m.setBackdrops?.(() => W.models3d?.manifest?.backdrops || null); return m; }),
      quality: () => window.SGQuality3D?.current?.() || 'web',
      setQuality: q => { try { window.SGQuality3D?.choose?.(q); } catch { /* no quality module */ } W.inst?.update?.(); },
      guard: async (kind, q) => { try { return window.SGQuality3D?.begin?.(q || window.SGQuality3D?.current?.() || 'web', kind) || (() => {}); } catch { return () => {}; } },
      toast: (msg, kind) => toast(msg, kind === 'error' ? 'red' : kind === 'ok' ? 'green' : ''),
      lost: q => { try { return !!window.SGQuality3D?.lost?.(q); } catch { return false; } },
      outfitEditor: async (force = false) => { const f = file(); if (!f) return null; await oeLoad(f, force); return W.oe[f] || null; },
      editorDraft: who => { const f = file(); return f ? JSON.parse(JSON.stringify(P.draft(f).outfitEditor?.[who] || {slots: {}})) : {slots: {}}; },
      stageSlot: (who, slot, target, opts) => { const f = file(); if (!f) return;
        if (opts && typeof opts === 'object') { const d = oeDraft(f, who);
          if ('allowUntested' in opts) { if (opts.allowUntested) d.allowUntested = true; else delete d.allowUntested; }
          if ('acknowledgeUnverified' in opts) d.acknowledgeUnverified = !!opts.acknowledgeUnverified; }
        oeSet(f, who, slot, target); P.render(); },
      lastCheck: () => W.check[file()] || null,
      outfitSlots: who => { const f = file(), c = f && W.oe[f] && !W.oe[f].loading ? oeChar(f, who) : null;
        if (!c || c.problem) return [];
        const d = P.draft(f).outfitEditor?.[who]?.slots || {};
        return c.slots.map((sl, i) => { const t = oeNow(f, who, c, sl.slot), lab = t ? (c.labels.find(l => l.hash === t.label)?.name || '') : '';
          return {slot: sl.slot, number: i + 1, listed: sl.listed !== false, name: lab && lab !== 'Outfit' ? lab : '', empty: !t, pieces: t ? t.kits.length : 0,
            free: sl.listed !== false && (!t || (sl.leftover && !(sl.slot in d))), edited: sl.slot in d, staged: null}; }); },
      takeEdit: () => null,
      charLooks: () => null, useCharLook: () => false,
      goTo: place => { location.hash = place === 'experimental' ? '#/wardrobe3d' : '#/charswap'; },
      npcLook: () => null, pickModel: async () => [], wearNow: () => false, wornNow: () => null,
      close: () => { location.hash = '#/looks'; }};
  }
  // ---- the page
  const page = body => `<div class="page">${head('3D Wardrobe', 'pink', 'Dress Lucia and Jason in 3D: browse every piece the game has, the pieces other characters wear too, and put the outfit into one of the save’s outfit slots. It goes in with your other edits on Save & download.')}${body}</div>`;
  VIEWS.wardrobe3d = () => {
    if (!P.hasSave()) return page('<p class="lead">Open a save first, on <a href="#/home">Home</a>.</p>');
    if (!W.css) { W.css = true; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'tokens.css'; document.head.append(l); }
    const fail = W.failed ? `<div class="note red">The 3D Wardrobe couldn’t load (${esc(W.failed)}). <button class="btn small" data-act="w3d-retry">Try again</button></div>` : '';
    const m = W.models3d, mfail = m && (m.failed || m.error) ? `<div class="note yellow">The 3D models from savegarage.dev didn’t load${m.error?.status ? ` (HTTP ${m.error.status})` : m.failed ? ` (${esc(m.failed)})` : ''}. The outfits still work; the 3D view needs the models. <button class="btn small" data-act="w3d-models">Try again</button></div>` : '';
    return page(`<div class="note yellow"><b>Experimental:</b> outfits with pieces the game hasn’t given a character may not show. Keep a backup. A piece only other characters wear is marked; for chains and pieces with drawing data, see <a href="#/charswap">Character swap</a> → NPC chains.</div>
      ${fail}${mfail}<div class="card wd3-card" style="margin-top:12px;padding:0;overflow:hidden"><div data-wdx-host></div></div>`);
  };
  // after every draw: the one wardrobe root moved into its place, mounted the first time
  P.afterDraw?.push(v => {
    const ph = v.querySelector('[data-wdx-host]');
    if (!ph) { if (W.inst) { try { W.inst.unmount?.(); } catch { /* gone */ } W.inst = null; W.root = null; } return; }
    if (!W.root) { W.root = document.createElement('div'); W.root.className = 'wdx-root'; }
    if (W.root.parentNode !== ph) ph.append(W.root);
    if (W.inst) { W.inst.update?.(); return; }
    if (W.run) { W.again = true; return; }
    if (!W.models3d) loadModels3d();
    const root = W.root;
    W.run = import('../wardrobe/index.js' + ver()).then(mod => mod.mount(root, host()))
      .then(inst => { if (W.root === root) { W.inst = inst; if (W.again) { W.again = false; inst?.update?.(); } } else inst?.unmount?.(); })
      .catch(e => { console.error('3D Wardrobe:', e); W.failed = String(e?.message || 'module'); W.root = null; P.render(true); })
      .finally(() => { W.run = null; });
  });
  M.CLICKS.push(async (a, b) => {
    switch (a) {
      case 'w3d-who': if (W.who !== b.dataset.who) { W.who = b.dataset.who === 'jason' ? 'jason' : 'lucia'; if (W.inst) { try { W.inst.unmount?.(); } catch { /* gone */ } W.inst = null; W.root = null; } P.render(true); } return true;
      case 'w3d-retry': W.failed = ''; P.render(true); return true;
      case 'w3d-models': W.models3d = null; loadModels3d(); return true;
    }
    return false;
  });
})();
