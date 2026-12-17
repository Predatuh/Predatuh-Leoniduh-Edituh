// Predatuh’s Leoniduh Edituh, 1.4.2 (Dec 16 2026, Tanner: "add save garages character swap feature into mine a lot of
// people asking for it also a delete saves button and or previous downloads button"):
//  CHARACTER SWAP: Save Garage's NPC swap in the neon interface. Another character's face, hair and body (and for the
//    looks confirmed by working saves, her clothes) on Lucia or Jason, their own look put back, and under Advanced the
//    player model swap. The engine does it all (Save Garage 1.63.1's charlooks.py and mmchar.py, GPL v3, credit NotHGM):
//    GET /api/items (charLooks: the looks on offer, each character's own look), /api/charlooks/now (the look as last
//    written), /api/charlooks/presets (the game's other people), POST /api/charlooks/check (can the kept copy go back),
//    /api/mymods/char (the player model); the edit is {charLooks: {experimental, lucia|jason: {preset, parts} |
//    {restore}}} and {mmChar: {experimental, model}}. Before the first look is staged, the character's own look is kept
//    in the data folder (/api/community/kept-looks, community.py), not in browser storage: the desktop window's storage
//    is new on every start.
//  MY SAVES: every download and every edited file on this PC, with Open, Show the folder and Delete
//    (/api/local-library, /api/local-history, /api/offline-backups, /api/local-open-folder, /api/local-delete).
'use strict';
(() => {
  const M = window.PLE_MORE?._;
  if (!M) return;
  const {P, esc, nf, api, toast, errText, WHO, TONE, badge, head, rerender, data, q, loading, problem, X, save, prune, DATA, VIEWS, EXTRA_LINES, CLICKS, CHANGES, INPUTS, EXTRA_BODY, EXTRA_COUNT, fold} = M;

  // =================================================================== CHARACTER SWAP
  const CS = {who: 'lucia', q: '', n: 40, gen: false, mcOk: false, mcTxt: '', kb: {}, kept: {}};
  const PART_NAME = {face: 'Face and make-up', hair: 'Hair', body: 'Body and skin', outfit: 'Her clothes (the outfit she wears)'};
  const TIPS = ['In GTA VI, load the save as Jason, then switch to Lucia (or the other way round for Jason).', 'If the look doesn’t show, load the save a second time.',
    'Another save slot may keep the old look until you load that slot again.'];
  const LOOKS = f => data('items', f, '/api/items?file=' + q(f));
  const clx = f => (X(f).charLooks ||= {});
  const keptKey = (f, who) => `${P.ST?.console?.hostId || 'pc'}|${f}|${who}`;
  function keptAll() { return data('kept', '*', '/api/community/kept-looks'); }
  // the look as last written (it changes after a save; the read of the download doesn't)
  function nowOf(s, who) {
    const N = data('clnow', s.file + '|' + (s.changes || []).length, '/api/charlooks/now?file=' + q(s.file));
    return N?.characters?.[who] || null;
  }
  // the own look, kept once before the first look is staged (and refreshed while the save still has it)
  async function keep(s, who, own) {
    if (!own?.records || !Object.keys(own.records).length) return;
    const key = keptKey(s.file, who), value = {records: own.records, ...['size', 'worn', 'barber', 'whole'].reduce((o, k) => own[k] != null ? {...o, [k]: own[k]} : o, {}), at: Date.now()};
    const all = keptAll();
    if (!all) return;
    if (all[key] && JSON.stringify(all[key].records) === JSON.stringify(value.records)) return;
    if (CS.kept[key]) return;
    CS.kept[key] = true;
    try { await api('/api/community/kept-looks', {body: {key, value}}); all[key] = value; } catch { CS.kept[key] = false; }
  }
  const restoreOf = k => ({records: k.records, ...(Number.isInteger(k.size) ? {size: k.size} : {}), ...(k.worn ? {worn: k.worn} : {}), ...(k.barber ? {barber: k.barber} : {}), ...(k.whole ? {whole: k.whole} : {})});
  function checkKept(s, who, kept) {        // can the kept copy go back exactly? (asked once per save and copy)
    const k = `${s.file}|${who}|${kept.at || ''}|${(s.changes || []).length}`;
    if (k in CS.kb) return CS.kb[k];
    CS.kb[k] = undefined;
    api('/api/charlooks/check', {body: {file: s.file, who, restore: restoreOf(kept), selectionId: P.ST?.selectionId}})
      .then(r => { CS.kb[k] = r && typeof r.match === 'boolean' ? r : null; }).catch(() => { CS.kb[k] = null; }).finally(rerender);
    return undefined;
  }
  const lookName = (R, who, id) => id === 'own' ? WHO[who] : (R.presets?.[who] || []).find(p => p.id === id)?.name || (CS.genList?.[who] || []).find(p => p.id === id)?.name || id;
  const PRIMARY = p => p.confirmed;
  // whether the pick is what the save holds now (saved): the look written matches it
  const savedPick = (s, who, pick) => { const n = nowOf(s, who)?.now; return pick.restore || pick.preset === 'own' ? n === 'own' : n === pick.preset; };
  function partsOf(p) { return (p.parts || ['face', 'hair', 'body']).filter(g => g !== 'outfit' || p.confirmed); }
  function lookCard(R, who, p, pick) {
    const on = pick?.preset === p.id, tone = TONE[who];
    const tag = p.confirmed ? badge('reported working on PS5 and Xbox', 'green') : p.src === 'community' ? badge('from a community save, not tested', 'orange') : badge('not tested yet', 'orange');
    return `<div class="card cs-look${on ? ' on' : ''}"><div class="row" style="justify-content:space-between;align-items:baseline"><b class="neon ${tone} soft" style="font-size:18px">${esc(p.name)}</b>${tag}</div>
      ${p.about || p.note ? `<p class="muted small" style="margin:4px 0 0">${esc(p.about || p.note)}</p>` : ''}
      <p class="muted small" style="margin:4px 0 8px">Changes: ${esc(partsOf(p).map(g => PART_NAME[g].replace(' (the outfit she wears)', '')).join(', '))}${p.faceOnly ? ' · face only of its own' : ''}</p>
      ${on ? `<button class="btn small danger" data-act="cs-undo" data-who="${who}">Undo</button>` : `<button class="btn small ${p.confirmed ? 'go' : ''}" data-act="cs-pick" data-who="${who}" data-id="${esc(p.id)}">Use this look</button>`}</div>`;
  }
  function viewCharSwap() {
    const s = P.slot(), f = s.file, I = LOOKS(f), who = CS.who, tone = TONE[who];
    const lead = 'Put another character’s face, hair and body on Lucia or Jason. You still play their story with their voice and missions: only the look changes.';
    if (I === undefined) return `<div class="page">${head('Character swap', 'pink', lead)}${loading('the characters’ looks')}</div>`;
    if (!I) return `<div class="page">${head('Character swap', 'pink', lead)}${problem('items', f)}</div>`;
    const R = I.charLooks;
    if (!R?.characters) return `<div class="page">${head('Character swap', 'pink', lead)}<div class="note red">The characters’ looks in this save can’t be read, so the swap isn’t offered for it.</div></div>`;
    const c0 = R.characters[who] || {}, now = nowOf(s, who), nowId = now?.now || c0.now, pick = clx(f)[who];
    const all = keptAll(), kept = all?.[keptKey(f, who)] || null;
    if (c0.now === 'own' && (!now || now.now === 'own')) keep(s, who, c0.own);
    // ---- what's on now and what's staged
    let staged = '';
    if (pick) {
      const p = pick.preset && (R.presets?.[who] || []).concat(CS.genList?.[who] || []).find(x => x.id === pick.preset);
      const parts = p ? partsOf(p) : [];
      staged = `<div class="card tube ${tone}"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Ready to save for ${WHO[who]}</h3><button class="btn small danger" data-act="cs-undo" data-who="${who}">Undo</button></div>
        <p style="margin:8px 0">${pick.restore ? `${WHO[who]}’s own look goes back${pick.restore.anyway ? ' (anyway: face, hair and body from the kept copy)' : ''}.` : pick.preset === 'own' ? `The look the game gives ${WHO[who]} at the start goes back.` : `<b>${esc(lookName(R, who, pick.preset))}</b>’s look goes on ${WHO[who]}.`}</p>
        ${p && pick.preset !== 'own' && parts.length > 1 ? `<div class="row">${parts.map(g => `<label class="check small"><input type="checkbox" data-act="cs-part" data-who="${who}" data-part="${g}" ${(pick.parts || parts).includes(g) ? 'checked' : ''}> ${esc(PART_NAME[g])}</label>`).join('')}</div>` : ''}
        <p class="muted small" style="margin:8px 0 0">${P.isDirty?.(f) === false && savedPick(s, who, pick) ? `Saved in this save. To take it off again, press Undo and save again: the save is rebuilt from your download without it.` : `Saved with your other edits on <a href="#/save">Save &amp; download</a>.`}</p></div>`;
    }
    // ---- the way back
    let back = '';
    if (c0.now && c0.now !== 'own' && !pick) {
      const kb = kept ? checkKept(s, who, kept) : null;
      const game = `<button class="btn small" data-act="cs-own" data-who="${who}">Put back the look the game gives ${WHO[who]}</button>`;
      back = `<div class="card"><h3 style="margin-top:0">Put ${WHO[who]}’s own look back</h3>
        ${!kept ? `<p class="muted small">No copy of ${WHO[who]}’s own look was kept on this PC for this save, so the look the game gives ${who === 'lucia' ? 'her' : 'him'} at the start can go back instead. Or open a download from before the swap in <a href="#/mysaves">My saves</a>.</p><div class="row">${game}</div>`
          : kb === undefined ? '<p class="muted small"><span class="spin"></span> Checking the kept copy…</p>'
          : !kb || kb.match ? `<div class="row"><button class="btn go" data-act="cs-restore" data-who="${who}">Put ${WHO[who]}’s own look back</button>${game}</div><p class="muted small">Writes back the copy kept on this PC before the first swap, kit for kit.</p>`
          : `<div class="note yellow"><b>The kept copy doesn’t match this save any more.</b> The game rewrote the look when it saved after the swap. Ways back:</div>
            <div class="row" style="margin-top:8px">${kb.anyway ? `<button class="btn small go" data-act="cs-anyway" data-who="${who}">Put it back anyway</button>` : ''}${game}</div>
            <p class="muted small">${kb.anyway ? 'Anyway: the face, hair and body from the kept copy replace the look on now; clothes and what was bought since stay. ' : ''}Or open a download from before the swap in <a href="#/mysaves">My saves</a>.</p>`}</div>`;
    }
    // ---- the looks
    const list = (R.presets?.[who] || []).filter(p => p.id !== 'own');
    const conf = list.filter(PRIMARY), other = list.filter(p => !PRIMARY(p));
    const G = CS.gen ? data('clgen', '*', '/api/charlooks/presets') : null;
    if (G) CS.genList = G;
    let gen = '';
    if (!CS.gen) gen = R.more?.[who] ? `<button class="btn small" data-act="cs-gen">Show ${nf.format(R.more[who])} more of the game’s people</button>` : '';
    else if (G === undefined) gen = loading('the game’s people');
    else if (G) {
      const qq = CS.q.trim().toLowerCase(), all2 = (G[who] || []).filter(p => !qq || `${p.name} ${p.model || ''}`.toLowerCase().includes(qq));
      gen = `<div class="row" style="margin:8px 0"><input type="search" id="cs-q" data-keep placeholder="Search ${nf.format((G[who] || []).length)} people" value="${esc(CS.q)}" style="flex:1"></div>
        <div class="mo-list">${all2.slice(0, CS.n).map(p => `<div class="mo-row${pick?.preset === p.id ? ' on' : ''}"><div class="grow"><b>${esc(p.name)}</b> <span class="muted small">${esc(partsOf(p).join(', '))}${p.faceOnly ? ' · face only of its own' : ''}</span></div>
          ${pick?.preset === p.id ? `<button class="btn small danger" data-act="cs-undo" data-who="${who}">Undo</button>` : `<button class="btn small" data-act="cs-pick" data-who="${who}" data-id="${esc(p.id)}">Use</button>`}</div>`).join('') || '<p class="empty">Nobody matches.</p>'}</div>
        ${all2.length > CS.n ? '<button class="btn small" data-act="cs-moregen">Show more</button>' : ''}`;
    }
    // ---- Advanced: the player model swap
    const MC = CS.mcOpen ? data('mmchar', f, '/api/mymods/char?file=' + q(f)) : null, mpick = X(f).mmChar?.model;
    let adv = '<button class="btn small" data-act="cs-mcopen">Show it</button>';
    if (CS.mcOpen) adv = MC === undefined ? loading('the player model') : !MC ? problem('mmchar', f) : `
      <p class="muted small">The save now loads in as <b>${esc(MC.modelName || MC.model)}</b>${mpick ? ` → <b style="color:var(--yellow-core)">${esc(modelName(MC, mpick))}</b>` : ''}.</p>
      <label class="check small"><input type="checkbox" data-act="cs-mcok" ${CS.mcOk ? 'checked' : ''}> I understand this can stop the save from loading, and I keep a backup</label>
      <div class="row" style="margin-top:8px"><select data-act="cs-model" ${CS.mcOk ? '' : 'disabled'}><option value="">Pick a model…</option>${(MC.models || []).map(m => `<option value="${m.id}" ${m.id === mpick ? 'selected' : ''}>${esc(m.name)}${m.id === MC.model ? ' (now)' : ''}</option>`).join('')}</select>
        <input type="text" id="cs-mctxt" data-keep placeholder="or any model name or hash" value="${esc(CS.mcTxt)}" ${CS.mcOk ? '' : 'disabled'}><button class="btn small" data-act="cs-mcuse" ${CS.mcOk ? '' : 'disabled'}>Use it</button>
        ${mpick ? '<button class="btn small danger" data-act="cs-mcundo">Undo</button>' : ''}</div>`;
    const charTab = w => `<button class="tn-seg${w === who ? ' on' : ''}" data-act="cs-who" data-who="${w}">${WHO[w]}${clx(f)[w] ? ' •' : ''}</button>`;
    return `<div class="page">${head('Character swap', 'pink', lead)}
      <div class="note yellow"><b>Experimental.</b> Looks other than the four confirmed ones haven’t been shown working in the game yet: it may not show the look, or show it broken (no face, the wrong skin). Keep a backup of your save; the way back is on this page.</div>
      <div class="row" style="margin:14px 0"><div class="tn-segs">${charTab('lucia')}${charTab('jason')}</div>
        <span class="muted small">${WHO[who]} now: <b>${esc(lookName(R, who, nowId || 'own'))}</b>${nowId && nowId !== 'own' ? ' (another character’s look)' : ''}</span></div>
      ${c0.problem ? `<div class="note red">${esc(errText({code: c0.problem}))}</div>` : ''}
      ${staged}${back}
      ${conf.length ? `<h2 class="neon ${tone} soft" style="margin:18px 0 8px">Confirmed looks</h2><p class="muted small" style="margin:0 0 10px">These copy community saves that players report working on PS5 and Xbox.</p><div class="grid three">${conf.map(p => lookCard(R, who, p, pick)).join('')}</div>` : ''}
      <h2 class="neon ${tone} soft" style="margin:18px 0 8px">More looks for ${WHO[who]}</h2><p class="muted small" style="margin:0 0 10px">${who === 'lucia' ? 'Women’s looks go on Lucia' : 'Men’s looks go on Jason'}: a look goes on the character’s own body frame. Nobody has shown these working yet.</p>
      <div class="grid three">${other.map(p => lookCard(R, who, p, pick)).join('')}</div>
      <div style="margin-top:12px">${gen}</div>
      <div class="card" style="margin-top:18px"><h3 style="margin-top:0">After you send the save back</h3><ul class="tut-list">${TIPS.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
      ${fold('cs-adv', `<b>Advanced: Player model swap</b> ${badge('risky', 'red')}`, `<div style="padding:10px 0">
        <p class="muted small">Changes the model the save loads in as. Nobody has shown this working: the game may ignore it, or refuse the save or crash. The confirmed looks above don’t need it.</p>${adv}</div>`)}
    </div>`;
  }
  // GTA's joaat, for a typed model name (the engine takes the hash)
  function joaat(str) {
    let h = 0;
    for (const ch of str.toLowerCase()) { h = (h + ch.charCodeAt(0)) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
    h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0; h = (h + (h << 15)) >>> 0;
    return h.toString(16).padStart(8, '0');
  }
  const modelName = (MC, id) => (MC?.models || []).find(m => m.id === id)?.name || CS.mcNames?.[id] || id;
  function stage(f, who, v) { const c = clx(f); if (v) c[who] = v; else delete c[who]; prune(X(f)); save(); }

  // =================================================================== MY SAVES
  const MS = {sub: {}, busy: null};
  async function msLoad() {
    MS.lib = await api('/api/local-library').catch(() => ({files: []}));
    MS.hist = P.ST?.console ? await api('/api/local-history').catch(() => null) : null;
    MS.off = P.ST?.console ? null : await api('/api/offline-backups').catch(() => null);
    MS.at = Date.now(); rerender();
  }
  const dt = d => { const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(d || ''); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'}) : d; };
  const when = t => t ? new Date(t * 1000).toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'}) : '';
  function viewMySaves() {
    if (!MS.at || Date.now() - MS.at > 30000) { if (!MS.loading) { MS.loading = true; msLoad().finally(() => { MS.loading = false; }); } }
    const busy = P.jobRunning() || !!MS.busy;
    const lead = 'Every download and every save edited on this PC. Open one again, show where it’s kept, or delete it from this PC.';
    if (!MS.at) return `<div class="page">${head('My saves', 'purple', lead)}${loading('your saves')}</div>`;
    const del = (kind, id, label) => `<button class="btn small danger" data-act="ms-del" data-kind="${kind}" data-id="${esc(id)}" data-label="${esc(label)}" ${busy ? 'disabled' : ''}>${MS.busy === kind + ':' + id ? '<span class="spin"></span>' : 'Delete'}</button>`;
    const lib = MS.lib?.files || [];
    const edited = lib.length ? `<ul class="list">${lib.map(f => `<li><div class="grow"><div class="t">${esc(f.note || f.name)}${f.note ? ` <span class="muted small">${esc(f.name)}</span>` : ''}</div>
        <div class="s">Edited ${esc(when(f.modified))}${f.platform ? ' · from ' + esc(f.platform.toUpperCase() === 'PS5' ? 'a PS5' : f.platform) : ''}${f.encrypted ? ' · encrypted copy kept' : ''}</div></div>
        <button class="btn small" data-act="reopen" data-id="${esc(f.id)}" ${busy ? 'disabled' : ''}>Open</button>${del('edited', f.id, f.note || f.name)}</li>`).join('')}</ul>` : '<p class="empty">No saves edited on their own on this PC.</p>';
    const H = MS.hist, c = P.ST?.console;
    const dlRow = (id, sent, notDec, other) => {
      const date = id.includes('/') ? id.split('/')[1] : id, sub = MS.sub[id];
      return `<li style="flex-wrap:wrap"><div class="grow"><div class="t">Download from ${esc(dt(date))}</div><div class="s">${sent ? 'Sent back to the PS5 before' : 'Not sent back yet'}${notDec ? ' · not decrypted' : ''}${other ? ' · another PS5, or before pairing' : ''}</div></div>
        ${other ? `<button class="btn small" data-act="ms-slots" data-id="${esc(id)}" ${busy ? 'disabled' : ''}>Show saves</button>` : `<button class="btn small" data-act="history" data-id="${esc(id)}" ${busy || notDec ? 'disabled' : ''}>Open</button>`}
        <button class="btn small" data-act="ms-folder" data-id="${esc(id)}">Show the folder</button>${del('download', id, 'the download from ' + dt(date))}
        ${sub ? `<div style="flex-basis:100%" class="row">${Object.entries(sub.slots || {}).map(([n, t]) => `<button class="btn small cyan" data-act="backup-open" data-id="${esc(id)}" data-name="${esc(n)}" ${busy ? 'disabled' : ''}>${esc(t || n)}</button>`).join('') || '<span class="empty">No readable saves.</span>'}</div>` : ''}</li>`;
    };
    const mine = c && H ? (H.sessions || []).map(id => dlRow(id, (H.sent || []).includes(id), (H.notDecrypted || []).includes(id), false)) : [];
    const others = c && H ? (H.elsewhere || []).map(id => dlRow(id, (H.elsewhereSent || []).includes(id), (H.elsewhereNotDecrypted || []).includes(id), true))
      : (MS.off?.backups || []).map(id => dlRow(id, (MS.off.sentIds || MS.off.sent || []).includes(id), (MS.off.notDecrypted || []).includes(id), true));
    return `<div class="page">${head('My saves', 'purple', lead)}
      <div class="row" style="margin-bottom:12px"><button class="btn small" data-act="ms-reload" ${busy ? 'disabled' : ''}>Look again</button><button class="btn small" data-act="ms-folder" data-id="">Show the folder they’re kept in</button></div>
      <div class="card tube purple"><h2 class="neon purple soft" style="margin-top:0">${c ? 'Downloads from your PS5' : 'Downloads'}</h2>
        ${c ? (mine.length ? `<ul class="list">${mine.join('')}</ul>` : '<p class="empty">No downloads from this PS5 yet.</p>') : ''}
        ${others.length ? `${c ? '<h3>From another PS5, or before pairing</h3>' : ''}<ul class="list">${others.join('')}</ul>` : c ? '' : '<p class="empty">No downloads on this PC yet.</p>'}</div>
      <div class="card tube pink" style="margin-top:16px"><h2 class="neon pink soft" style="margin-top:0">Edited on this PC</h2>${edited}</div>
      <p class="muted small" style="margin-top:12px">Deleting removes it from this PC only. A save on your PS5 is never touched here: to take a save off your PS5, open its download and use <b>Delete a save from your PS5</b> on <a href="#/save">Save &amp; download</a>.</p></div>`;
  }

  VIEWS.charswap = () => P.hasSave() ? viewCharSwap() : `<div class="page">${head('Character swap', 'pink')}<p class="lead">Open a save first, on <a href="#/home">Home</a>.</p></div>`;
  VIEWS.mysaves = viewMySaves;

  // ---- the edit, what it counts, the lines on Save & download
  EXTRA_BODY.push(x => {
    const out = {}, c = x.charLooks;
    if (c && (c.lucia || c.jason)) out.charLooks = {experimental: true, ...JSON.parse(JSON.stringify(c))};
    if (x.mmChar?.model) out.mmChar = {experimental: true, model: x.mmChar.model};
    return out;
  });
  EXTRA_COUNT.push(x => Object.keys(x.charLooks || {}).length + (x.mmChar?.model ? 1 : 0));
  EXTRA_LINES.push(x => {
    const out = [], f = P.slot()?.file, R = f ? DATA['items|' + f]?.charLooks : null;
    for (const [w, v] of Object.entries(x.charLooks || {})) {
      if (v.restore) out.push(`${WHO[w]}: own look put back${v.restore.anyway ? ' (anyway)' : ''} (experimental)`);
      else if (v.preset === 'own') out.push(`${WHO[w]}: the look the game gives put back (experimental)`);
      else out.push(`${WHO[w]}: ${R ? lookName(R, w, v.preset) : v.preset}’s look (${(v.parts || []).join(', ')}) (experimental)`);
    }
    if (x.mmChar?.model) out.push(`Player model swap → ${modelName(f ? DATA['mmchar|' + f] : null, x.mmChar.model)} (risky)`);
    return out;
  });

  CLICKS.push(async (a, b) => {
    const s = P.slot(), f = s?.file;
    switch (a) {
      case 'cs-who': CS.who = b.dataset.who === 'jason' ? 'jason' : 'lucia'; CS.q = ''; CS.n = 40; rerender(); return true;
      case 'cs-pick': {
        const R = DATA['items|' + f]?.charLooks, who = b.dataset.who, id = b.dataset.id;
        const p = (R?.presets?.[who] || []).concat(CS.genList?.[who] || []).find(x => x.id === id);
        if (!p) return true;
        const c0 = R.characters?.[who];
        if (c0?.now === 'own') await keep(s, who, c0.own);           // the own look kept before the first swap
        stage(f, who, {preset: id, parts: partsOf(p)}); toast(`${p.name}’s look is ready for ${WHO[who]}. Save it on Save & download.`, 'green'); return true;
      }
      case 'cs-undo': stage(f, b.dataset.who, null); return true;
      case 'cs-own': stage(f, b.dataset.who, {preset: 'own', parts: ['face', 'hair', 'body']}); return true;
      case 'cs-restore': case 'cs-anyway': {
        const who = b.dataset.who, kept = keptAll()?.[keptKey(f, who)];
        if (!kept) return true;
        if (a === 'cs-anyway' && await P.ask(`Put ${WHO[who]}’s own look back anyway?`, `<p class="muted">The face, hair and body from the kept copy replace the look on now. Clothes and what was bought since stay. Keep a backup of your save.</p>`, [['yes', 'Put it back anyway']]) !== 'yes') return true;
        stage(f, who, {restore: {...restoreOf(kept), ...(a === 'cs-anyway' ? {anyway: true} : {})}}); return true;
      }
      case 'cs-gen': CS.gen = true; rerender(); return true;
      case 'cs-moregen': CS.n += 60; rerender(); return true;
      case 'cs-mcopen': CS.mcOpen = true; rerender(); return true;
      case 'cs-mcundo': delete X(f).mmChar; prune(X(f)); save(); return true;
      case 'cs-mcuse': {
        const t = CS.mcTxt.trim().replace(/^0x/i, '');
        if (!t) return true;
        const id = /^[0-9a-f]{8}$/i.test(t) ? t.toLowerCase() : joaat(t);
        (CS.mcNames ||= {})[id] = /^[0-9a-f]{8}$/i.test(t) ? t : `${t} (${id})`;
        X(f).mmChar = {model: id}; save(); return true;
      }
      // ---- My saves
      case 'ms-reload': MS.at = 0; rerender(); return true;
      case 'ms-folder': api('/api/local-open-folder', {body: b.dataset.id ? {id: b.dataset.id} : {}}).catch(e => toast(errText(e), 'red')); return true;
      case 'ms-slots': {
        const id = b.dataset.id;
        if (MS.sub[id]) { delete MS.sub[id]; rerender(); return true; }
        try { MS.sub[id] = await api('/api/offline-backups?backup=' + encodeURIComponent(id)); } catch (e) { toast(errText(e), 'red'); }
        rerender(); return true;
      }
      case 'ms-del': {
        const {kind, id, label} = b.dataset;
        const open = kind === 'edited' ? P.ST?.localEdit : !P.ST?.localEdit && P.hasSave();
        if (await P.ask(`Delete ${label} from this PC?`, `<p class="muted">${kind === 'download' ? 'Its saves, the backups made from it and the copies recovered from it are deleted from this PC.' : 'The edited file and its backup are deleted from this PC.'} Your PS5 isn’t touched. This can’t be undone.</p>${open ? '<p class="muted">If it’s the save open now, it closes first.</p>' : ''}`, [['yes', 'Delete it']]) !== 'yes') return true;
        MS.busy = kind + ':' + id; rerender();
        try { await api('/api/local-delete', {body: {kind, id}}); toast('Deleted from this PC.', 'green'); await P.poll(); }
        catch (e) { toast(errText(e), 'red', 8000); }
        MS.busy = null; MS.at = 0; rerender(); return true;
      }
    }
    return false;
  });
  CHANGES.push(t => {
    const f = P.slot()?.file;
    switch (t.dataset?.act) {
      case 'cs-part': {
        const c = clx(f)[t.dataset.who]; if (!c) return true;
        const R = DATA['items|' + f]?.charLooks, p = (R?.presets?.[t.dataset.who] || []).concat(CS.genList?.[t.dataset.who] || []).find(x => x.id === c.preset);
        const all = p ? partsOf(p) : [], set = new Set(c.parts || all);
        if (t.checked) set.add(t.dataset.part); else set.delete(t.dataset.part);
        if (!set.size) { t.checked = true; toast('Keep at least one part.', 'yellow'); return true; }
        c.parts = all.filter(g => set.has(g)); save(); return true;
      }
      case 'cs-mcok': CS.mcOk = t.checked; rerender(); return true;
      case 'cs-model': { if (!f) return true; if (t.value) X(f).mmChar = {model: t.value}; else delete X(f).mmChar; prune(X(f)); save(); return true; }
    }
    return false;
  });
  INPUTS.push(t => {
    if (t.id === 'cs-q') { CS.q = t.value; CS.n = 40; clearTimeout(CS.t); CS.t = setTimeout(rerender, 220); return true; }
    if (t.id === 'cs-mctxt') { CS.mcTxt = t.value; return true; }
    return false;
  });
})();
