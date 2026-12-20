// Predatuh’s Leoniduh Edituh 1.6.11 (Dec 20 2026, Tanner: "Can we add the classic editor features to mine so they don't
// have to go to the classic"). Save Garage 1.65.0 / 1.66.0's character and house features in the neon pages:
//  ADD A CHARACTER (Kerosene, charlooksadd.py): a pasted Kerosene "Saved NPCs" line or a character dump joins
//    Character swap's looks for this editing session (POST /api/charlooks/custom; nothing saved until it's picked).
//  EYE COLOR (eyecolour.py, engine only in Save Garage): {eyeColour: {experimental, lucia|jason: {kit}}}.
//  NPC PIECES WORN NOW (npcwear.py, engine only in Save Garage): a curated NPC chain, bracelet, badge or pants on the
//    outfit the character has on, with the drawing data the game needs: {npcWear: {experimental, who: {kits: [[k, s]]}}}.
//  KEY LENTO HOUSE (safehouse.py, engine only in Save Garage): Jason's first house back as a safehouse after Chapter 1:
//    {restoreSafehouse: {experimental: true}}, on Garage extras.
// The engine reads all three in GET /api/items (eyeColour, npcWear, safehouse; added in PLE 1.6.11). Every one is
// experimental and not tested on a PS5. Code and research: Save Garage by NotHGM (GPL v3).
'use strict';
(() => {
  const M = window.PLE_MORE?._;
  if (!M) return;
  const {P, esc, api, toast, errText, WHO, badge, risk, rerender, data, q, X, save, prune, DATA, EXTRA_LINES, CLICKS, CHANGES, INPUTS, EXTRA_BODY, EXTRA_COUNT, fold} = M;
  const BASE_STATE = '44e21c90';             // the worn state npcwear.py's own tests use for a piece put on
  const items = f => DATA['items|' + f];
  // a new look (or the own look put back) waiting for a character rewrites the records eye color and worn pieces work
  // on, so in one save the eye kit is gone by the time eye color runs (save_no_eye_kit, seen in testing): save the look
  // first, then these. While a look waits, both are off for that character and left out of the save.
  const lookWaits = (f, who) => { const c = X(f).charLooks?.[who]; return !!(c && (c.preset || c.restore)); };
  const WAIT_NOTE = who => `<div class="note yellow">A new look is waiting for ${WHO[who]} in Character swap. Save that first, then come back for this: in one save they get in each other’s way.</div>`;

  // =================================================================== ADD A CHARACTER
  const AC = {text: '', name: '', busy: false, r: null, rWho: '', added: {lucia: [], jason: []}};
  // the added looks go at the front of Character swap's own list (more4.js calls this before it reads the list)
  P.csMerge = R => {
    if (!R?.presets) return;
    for (const w of ['lucia', 'jason']) R.presets[w] = [...AC.added[w].map(p => ({...p, custom: true})), ...(R.presets[w] || []).filter(p => !p.custom)];
  };
  const DROP = {unknown: 'not a kit the editor knows', outfit: 'clothing (not applied: a look’s clothes are written for confirmed looks only)', skin: 'make-up or a skin overlay (the character’s own is kept)'};
  function addCharHtml(who) {
    const r = AC.r && AC.rWho === who ? AC.r : null, added = AC.added[who] || [];
    const res = !r ? '' : r.refused
      ? `<div class="note yellow">${esc(r.refused === 'no_kits' ? 'None of the kits in that paste can be placed in a look. Nothing was added.' : r.refused === 'too_many' ? `You can keep up to ${r.detail || 16} added characters at once. Remove one first.` : 'That isn’t a character line or dump the editor can read.')}</div>`
      : r.ok ? `<div class="note green">${(r.added || []).map(x => `<b>${esc(x.look?.name || x.look?.id || 'Character')}</b> added${x.model ? ` (${esc(x.model)})` : ''}.${x.dropped?.length ? ` ${x.dropped.length} kit${x.dropped.length === 1 ? ' was' : 's were'} left out: ${esc([...new Set(x.dropped.map(d => DROP[d.reason] || d.reason))].join('; '))}.` : ''}`).join('<br>')} Find ${(r.added || []).length === 1 ? 'it' : 'them'} at the top of the looks below and press Use this look.</div>` : '';
    const list = added.length ? `<div class="stack" style="margin-top:10px">${added.map(p => `<div class="mo-row"><div class="grow"><b>${esc(p.name || p.id)}</b>${p.model ? ` <span class="muted small">${esc(p.model)}</span>` : ''}</div><button class="btn small danger" data-act="kero-rm" data-who="${who}" data-id="${esc(p.id)}">Remove</button></div>`).join('')}
      <div class="row"><button class="btn small" data-act="kero-clear" data-who="${who}">Remove all added characters</button></div></div>` : '';
    return fold('cs-addc', `<b>Add a character from a Kerosene line or dump</b> ${risk('experimental')}${added.length ? ` <span class="badge cyan">${added.length} added</span>` : ''}`, `<div style="padding:10px 0">
      <p class="muted small">Paste the line Kerosene saves under Model Changer → Saved NPCs (<code>npc.1=cs_vicki|look:2,=…</code>). A SixNG or Vice Outfit JSON character dump works too. Only the face, hair and body kits the editor knows are used: clothes and make-up from the paste aren’t written. Added characters stay until you close the app or open another save; they go into your save only if you pick one and save.</p>
      <textarea id="kero-text" data-keep rows="4" spellcheck="false" placeholder="npc.1=cs_vicki|look:2,=25F7F467:E42FA6F7,…" style="width:100%;font-family:monospace">${esc(AC.text)}</textarea>
      <div class="row" style="margin-top:8px"><input type="text" id="kero-name" data-keep maxlength="80" placeholder="Name for the list (optional)" value="${esc(AC.name)}" style="flex:1"><button class="btn small go" data-act="kero-add" data-who="${who}" ${AC.busy ? 'disabled' : ''}>${AC.busy ? '<span class="spin"></span> Adding…' : `Add for ${WHO[who]}`}</button></div>
      ${res}${list}</div>`, !!added.length);
  }

  // =================================================================== EYE COLOR
  function eyeHtml(f, who, I) {
    const E = I?.eyeColour?.[who], pick = X(f).eyeColour?.[who]?.kit || '';
    if (!E) return '';
    if (!E.on) return fold('cs-eye', `<b>Eye color</b> ${risk('experimental')}`, `<p class="muted small" style="padding:10px 0">No eye kit was found in ${WHO[who]}’s look in this save, so the eye color can’t be changed here.</p>`);
    if (lookWaits(f, who)) return fold('cs-eye', `<b>Eye color</b> ${risk('experimental')}`, `<div style="padding:10px 0">${WAIT_NOTE(who)}</div>`, !!pick);
    const nowLabel = E.currentLabel || (E.current ? `a kit of the save’s own (${E.current})` : 'unknown');
    const opts = (E.offer || []).map(o => `<option value="${o.hash}" ${pick === o.hash ? 'selected' : ''} ${o.hash === E.current && !pick ? 'disabled' : ''}>${esc(o.label)}${o.hash === E.current ? ' (on now)' : ''}</option>`).join('');
    return fold('cs-eye', `<b>Eye color</b> ${risk('experimental')}${pick ? ' <span class="badge yellow">changed</span>' : ''}`, `<div style="padding:10px 0">
      <p class="muted small">The color is part of the eye itself, so a color change swaps the eye ${WHO[who]} wears for another one the game has. ${who === 'lucia' ? 'Blue is the one players have shown working on a PS5; the others put her own eyes back.' : 'For Jason the game has only his own eyes, so this can only put those back.'} Not tested by the editor on a PS5 yet: keep a backup.</p>
      <p class="small">${WHO[who]}’s eyes now: <b>${esc(nowLabel)}</b></p>
      <div class="row"><select data-act="eye-pick" data-who="${who}"><option value="">Keep them as they are</option>${opts}</select>${pick ? `<button class="btn small danger" data-act="eye-undo" data-who="${who}">Undo</button>` : ''}</div></div>`, !!pick);
  }

  // =================================================================== NPC PIECES WORN NOW
  function wearHtml(f, who, I) {
    const W = I?.npcWear?.[who], picks = new Set((X(f).npcWear?.[who]?.kits || []).map(k => k[0]));
    if (!W || !(W.offer || []).length) return '';
    if (lookWaits(f, who)) return fold('cs-wear', `<b>NPC chains and pieces, worn now</b> ${risk('experimental')}`, `<div style="padding:10px 0">${WAIT_NOTE(who)}</div>`, !!picks.size);
    const worn = new Set(W.worn || []);
    const rows = W.offer.map(o => { const on = worn.has(o.hash);
      return `<label class="check small"><input type="checkbox" data-act="wear-pick" data-who="${who}" data-k="${o.hash}" ${picks.has(o.hash) || on ? 'checked' : ''} ${on || !W.on ? 'disabled' : ''}> ${esc(o.label)}${on ? ' <span class="muted">(worn now)</span>' : ''}</label>`; }).join('');
    return fold('cs-wear', `<b>NPC chains and pieces, worn now</b> ${risk('experimental')}${picks.size ? ` <span class="badge yellow">${picks.size} picked</span>` : ''}`, `<div style="padding:10px 0">
      <p class="muted small">Pieces only other characters wear in the game (chains, Kodak’s bracelet, a police badge${who === 'jason' ? ', the Chrome Hearts pants' : ''}) put on the outfit ${WHO[who]} has on now, with the drawing data the game needs, so they can show. One piece per slot: two chains can clash, and the save then says which. Not tested by the editor on a PS5 yet: keep a backup.</p>
      ${W.on ? '' : `<div class="note yellow">${WHO[who]} is wearing a saved outfit, not the clothes the save keeps as worn, so nothing can go on here. Change into clothes in the game, save, and download again.</div>`}
      <div class="stack">${rows}</div></div>`, !!picks.size);
  }

  P.csExtras = [...(P.csExtras || []), (s, I, who) => `<h2 class="neon pink soft" style="margin:18px 0 8px">More for ${WHO[who]}</h2>${addCharHtml(who)}${eyeHtml(s.file, who, I)}${wearHtml(s.file, who, I)}`];

  // =================================================================== KEY LENTO HOUSE (Garage extras)
  P.gxExtras = [...(P.gxExtras || []), (s, f) => {
    const I = data('items', f, '/api/items?file=' + q(f)), H = I?.safehouse, on = !!X(f).restoreSafehouse;
    if (I === undefined) return '';
    const body = !H ? '<p class="muted small">This part of the save couldn’t be read.</p>'
      : H.alreadyRestored ? '<p class="small">Jason’s Key Lento house is already a safehouse in this save (owned, and on the map).</p>'
      : !H.restorable ? '<p class="muted small">This save can’t have the house put back: it has no property storage, or no entry for the house, so it isn’t a story save the editor can restore it in.</p>'
      : `<label class="check"><input type="checkbox" data-act="klh-on" ${on ? 'checked' : ''}> Give Jason his Key Lento house back as a working safehouse</label>`;
    return fold('gx-keylento', `Jason’s Key Lento house ${risk('experimental')}${on ? ' <span class="badge yellow">picked</span>' : ''}`, `<div class="stack">
      <p class="muted small">After Chapter 1 the story burns the house down and it stops being a safehouse: no map icon, bed, wardrobe or shower. This makes the save own it again and switches it back on. Not tested by the editor on a PS5 yet: keep a backup.</p>${body}</div>`, on);
  }];

  // =================================================================== MORE XBOX TOOLS (Home → Xbox → More Xbox tools)
  // The classic Xbox page's two tools the neon Xbox card didn't have (ui/xbox-download.js, Save Garage 1.52.0 / 1.58.0):
  //  RESTORE AN OLDER SAVE: every download of this account kept on this PC, and the backup made before each send or
  //    restore (POST /api/xbox-cloud/backups); ticked saves of one go back on the Xbox (POST /api/xbox-cloud/putback).
  //  PUT A SAVE FROM THIS PC INTO A SLOT: a file, folder or zip (POST /api/platform/inspect), one of its story saves into
  //    one of this account's slots (POST /api/xbox-cloud/place); Send to Xbox sends it.
  const XB = {kept: null, tick: {}, more: false, place: {}};
  const XB_KIND = {download: 'Download of your cloud saves', 'before-send': 'Backup made before a send', 'before-restore': 'Backup made before a restore'};
  const xbWhen = iso => { const t = Date.parse(iso || ''); return t ? new Date(t).toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'}) : ''; };
  const pct = x => (x?.percent == null ? '' : ` (${x.percent}%)`);
  async function keptLoad() {
    XB.kept = {state: 'loading'}; rerender();
    try { const r = await api('/api/xbox-cloud/backups', {body: {}}); XB.kept = {state: 'ready', list: r.backups || [], others: r.others || 0}; }
    catch (e) { XB.kept = {state: 'error', text: errText(e)}; }
    rerender();
  }
  function keptHtml(c) {
    const K = XB.kept, busy = P.xbBusy();
    let body;
    if (!K) body = '<button class="btn small" data-act="xbk-load">Show the backups on this PC</button>';
    else if (K.state === 'loading') body = '<p class="muted small"><span class="spin"></span> Reading the backups on this PC…</p>';
    else if (K.state === 'error') body = `<div class="note red">${esc(K.text)}</div><button class="btn small" data-act="xbk-load">Try again</button>`;
    else if (!K.list.length) body = `<p class="muted small">${c.connected ? 'No download of this account on this PC yet. Every download stays here.' : 'No Xbox download on this PC yet.'}</p>`;
    else body = `<div class="stack">${K.list.slice(0, XB.more ? K.list.length : 5).map(b => { const picked = (XB.tick[b.id] || []).filter(n => (b.saves || []).some(x => x.container === n));
        return `<div class="card" style="padding:10px"><div class="row" style="justify-content:space-between"><b>${esc(xbWhen(b.createdAt) || b.id)}</b><span class="muted small">${esc(XB_KIND[b.kind] || XB_KIND.download)}${b.newest ? ' · newest' : ''}${b.open ? ' · open now' : ''}</span></div>
          ${(b.saves || []).length ? `<div class="stack" style="margin-top:6px">${b.saves.map(x => `<label class="check small"><input type="checkbox" data-act="xbk-tick" data-id="${esc(b.id)}" value="${esc(x.container)}" ${picked.includes(x.container) ? 'checked' : ''} ${busy ? 'disabled' : ''}> ${esc(x.title || x.slot || '')}${x.note?.name ? ` · ${esc(x.note.name)}` : ''} <span class="muted">${esc(x.slot || '')}${esc(pct(x))}${x.savedAt ? ` · saved ${esc(xbWhen(x.savedAt))}` : ''}</span></label>`).join('')}</div>
            <div class="row" style="margin-top:8px"><button class="btn small go" data-act="xbk-put" data-id="${esc(b.id)}" ${busy || !c.connected || !picked.length ? 'disabled' : ''}>Put the ticked saves back on Xbox</button></div>`
            : '<p class="muted small">No story save the editor can read is in this one.</p>'}</div>`; }).join('')}
      ${K.list.length > 5 && !XB.more ? '<button class="btn small" data-act="xbk-more">Show older backups</button>' : ''}</div>
      ${K.others ? '<p class="muted small">Downloads of your other Xbox accounts stay on this PC too: sign in with that account to see them.</p>' : ''}`;
    return `<h4 style="margin:14px 0 4px">Restore an older save</h4><p class="muted small" style="margin:0 0 8px">Every download stays on this PC, and so does the backup made of your cloud saves before each send. Tick saves to put back, in place of the saves in the same slots on your Xbox. Newest first.${c.connected ? '' : ' To put a save back, check your Xbox account and use it first (step 1).'}</p>${body}`;
  }
  async function placeOpen(blob, name) {
    XB.place = {busy: true}; rerender();
    try {
      if (!blob?.size) throw Object.assign(new Error('That file is empty.'), {code: 'platform_no_saves'});
      const info = await api('/api/platform/inspect?' + new URLSearchParams({name}), {raw: blob});
      if (!info?.supported) throw Object.assign(new Error(errText({code: info?.why || 'platform_no_saves'})), {code: info?.why || 'platform_no_saves'});
      XB.place = {info, save: (info.saves || []).find(x => x.supported)?.id};
    } catch (e) { XB.place = {error: errText(e)}; }
    rerender();
  }
  function placeHtml(c) {
    const X2 = XB.place, saves = c.saves || [], busy = P.xbBusy() || X2.busy;
    if (!X2.container || !saves.some(x => x.container === X2.container)) X2.container = saves[0]?.container;
    const ok = (X2.info?.saves || []).filter(x => x.supported), lab = x => [x.title || x.name || x.slot || x.path || '', x.slot || '', x.percent == null ? '' : x.percent + '%'].filter(Boolean).join(' · ');
    const found = X2.busy ? '<p class="muted small"><span class="spin"></span> Reading the file…</p>' : X2.error ? `<div class="note red">${esc(X2.error)}</div>`
      : X2.info ? `<p class="small">File: <b>${esc(X2.info.fileName || '')}</b></p>${ok.length > 1 ? `<label class="small">Save to put on your Xbox <select data-act="xbp-save">${ok.map(x => `<option value="${esc(x.id)}" ${String(x.id) === String(X2.save) ? 'selected' : ''}>${esc(lab(x))}</option>`).join('')}</select></label>` : ok[0] ? `<p class="small">Save: <b>${esc(lab(ok[0]))}</b></p>` : ''}` : '';
    const target = saves.find(x => x.container === X2.container);
    const put = X2.info && ok.length ? !saves.length ? '<p class="muted small">Get your Xbox saves first (step 2): the save goes into one of their slots.</p>'
      : `<label class="small">Slot to replace <select data-act="xbp-slot">${saves.map(x => `<option value="${esc(x.container)}" ${x.container === X2.container ? 'selected' : ''}>${esc(x.title || x.slot)} · ${esc(x.slot)}${esc(pct(x))}</option>`).join('')}</select></label>
        <p class="muted small">Only the slot’s name and number change, so the game accepts the save there; the game data stays as it is. The slot on your Xbox is replaced when you Send to Xbox.</p>
        ${c.keys ? '' : '<p class="muted small">This needs the key file: Get my Xbox saves downloads it.</p>'}
        <div class="row"><button class="btn small go" data-act="xbp-put" ${busy || !c.keys || !target ? 'disabled' : ''}>Put it in this slot</button></div>` : '';
    return `<h4 style="margin:14px 0 4px">Put a save from this PC into one of your slots</h4><p class="muted small" style="margin:0 0 8px">Someone else’s save, or your own from another platform: a file, the folder holding Save Game Data and Save Game Header, or a zip.</p>
      <div class="row"><label class="btn small"><input type="file" id="xbp-file" hidden ${busy ? 'disabled' : ''}>Choose a file or zip</label><label class="btn small"><input type="file" id="xbp-folder" webkitdirectory hidden ${busy ? 'disabled' : ''}>Choose a folder</label></div>
      ${found}${put}`;
  }
  if (P.xbExtras) P.xbExtras.push(c => `<div style="margin-top:6px">${keptHtml(c)}${placeHtml(c)}</div>`);
  CLICKS.push(async (a, b) => {
    switch (a) {
      case 'xbk-load': keptLoad(); return true;
      case 'xbk-more': XB.more = true; rerender(); return true;
      case 'xbk-put': {
        const id = b.dataset.id, bk = (XB.kept?.list || []).find(x => x.id === id), names = (XB.tick[id] || []).filter(n => bk?.saves.some(x => x.container === n));
        if (!bk || !names.length) return true;
        const which = bk.saves.filter(x => names.includes(x.container)).map(x => `<li>${esc(x.title || x.slot)} · ${esc(x.slot)}${esc(pct(x))}</li>`).join('');
        const yes = await P.ask('Put these saves back on your Xbox?', `<p>They replace the saves in the same slots of your GTA VI cloud saves. A fresh backup is kept first.</p><ul>${which}</ul><p class="note yellow small"><b>Close GTA VI on your Xbox first.</b> Sending makes Microsoft close the game if it’s running, and anything not saved there is lost.</p>`, [['yes', 'Put them back']]);
        if (!yes) return true;
        await P.xbRun('Putting the saves back on your Xbox', async () => { await P.xbJob('putback', {confirmed: true, backup: id, containers: names}); XB.tick[id] = []; toast('Those saves are back on your Xbox. Start GTA VI there to load them.', 'green', 7000); });
        XB.kept = null; keptLoad(); return true;
      }
      case 'xbp-put': {
        const c = P.xc(), target = (c.saves || []).find(x => x.container === XB.place.container);
        if (!XB.place.info || XB.place.save == null || !target) return true;
        const yes = await P.ask('Put this save in that slot?', `<p>This slot will be replaced: <b>${esc(target.title || target.slot)} · ${esc(target.slot)}</b>.</p><p>It’s replaced on your Xbox when you choose Send to Xbox. Your download stays as it was.</p>`, [['yes', 'Put it in this slot']]);
        if (!yes) return true;
        await P.xbRun('Putting the save in the slot', async () => { await P.xbJob('place', {upload: XB.place.info.id, save: XB.place.save, container: target.container}); XB.place = {container: target.container}; toast('The save is in the slot. Save & download → Send to Xbox puts it on your Xbox.', 'green', 7000); });
        return true;
      }
    }
    return false;
  });
  CHANGES.push(t => {
    if (t.dataset?.act === 'xbk-tick') { const id = t.dataset.id, set = new Set(XB.tick[id] || []); if (t.checked) set.add(t.value); else set.delete(t.value); XB.tick[id] = [...set]; rerender(); return true; }
    if (t.dataset?.act === 'xbp-save') { XB.place.save = t.value; return true; }
    if (t.dataset?.act === 'xbp-slot') { XB.place.container = t.value; rerender(); return true; }
    if (t.id === 'xbp-file') { const f = t.files?.[0]; t.value = ''; if (f) placeOpen(f, f.name); return true; }
    if (t.id === 'xbp-folder') { const fs = [...(t.files || [])]; t.value = ''; if (fs.length) P.folderZip(fs).then(({zip, name}) => placeOpen(zip, name)).catch(e => { XB.place = {error: errText(e)}; rerender(); }); return true; }
    return false;
  });

  // =================================================================== the edit, counts, lines on Save & download
  EXTRA_BODY.push(x => {
    const out = {}, waits = w => !!(x.charLooks?.[w]?.preset || x.charLooks?.[w]?.restore);
    for (const k of ['eyeColour', 'npcWear']) {
      const v = Object.fromEntries(['lucia', 'jason'].filter(w => x[k]?.[w] && !waits(w)).map(w => [w, JSON.parse(JSON.stringify(x[k][w]))]));
      if (Object.keys(v).length) out[k] = {experimental: true, ...v};
    }
    if (x.restoreSafehouse) out.restoreSafehouse = {experimental: true};
    return out;
  });
  EXTRA_COUNT.push(x => Object.keys(x.eyeColour || {}).length + Object.values(x.npcWear || {}).reduce((n, v) => n + (v.kits || []).length, 0) + (x.restoreSafehouse ? 1 : 0));
  EXTRA_LINES.push(x => {
    const f = P.slot()?.file, I = f ? items(f) : null, out = [];
    const waits = w => !!(x.charLooks?.[w]?.preset || x.charLooks?.[w]?.restore);
    for (const [w, v] of Object.entries(x.eyeColour || {})) if (!waits(w)) out.push(`${WHO[w]}: eyes → ${(I?.eyeColour?.[w]?.offer || []).find(o => o.hash === v.kit)?.label || v.kit} (experimental)`);
    for (const [w, v] of Object.entries(x.npcWear || {})) if (!waits(w)) out.push(`${WHO[w]}: wears ${(v.kits || []).map(([k]) => (I?.npcWear?.[w]?.offer || []).find(o => o.hash === k)?.label || k).join(', ')} now (experimental)`);
    if (x.restoreSafehouse) out.push('Jason’s Key Lento house back as a safehouse (experimental)');
    return out;
  });

  async function custom(body) {
    const r = await api('/api/charlooks/custom', {body});
    if (r?.ok) { AC.added = {lucia: r.looks?.lucia || [], jason: r.looks?.jason || []}; }
    return r;
  }
  CLICKS.push(async (a, b) => {
    const f = P.slot()?.file;
    switch (a) {
      case 'kero-add': {
        const who = b.dataset.who === 'jason' ? 'jason' : 'lucia';
        AC.text = document.getElementById('kero-text')?.value ?? AC.text; AC.name = document.getElementById('kero-name')?.value ?? AC.name;
        if (!AC.text.trim()) { toast('Paste a Kerosene line or a character dump first.', 'yellow'); return true; }
        AC.busy = true; rerender();
        try { const r = await custom({who, dump: AC.text, name: AC.name}); AC.r = r; AC.rWho = who; if (r?.ok) { AC.text = ''; AC.name = ''; toast(`${(r.added || []).length === 1 ? 'Character' : 'Characters'} added to ${WHO[who]}’s looks. Pick one and save to write it.`, 'green'); } }
        catch (e) { toast(errText(e), 'red'); }
        AC.busy = false; rerender(); return true;
      }
      case 'kero-rm': case 'kero-clear': {
        const who = b.dataset.who === 'jason' ? 'jason' : 'lucia';
        try { await custom(a === 'kero-clear' ? {who, clear: true} : {who, remove: b.dataset.id}); AC.r = null;
          const pick = f && X(f).charLooks?.[who];   // a removed look that was picked comes off the pick too
          if (pick?.preset && !Object.values(AC.added).flat().some(p => p.id === pick.preset) && String(pick.preset).startsWith('import_')) { delete X(f).charLooks[who]; prune(X(f)); save(); }
        } catch (e) { toast(errText(e), 'red'); }
        rerender(); return true;
      }
      case 'eye-undo': if (f) { delete (X(f).eyeColour || {})[b.dataset.who]; prune(X(f)); save(); } return true;
    }
    return false;
  });
  CHANGES.push(t => {
    const f = P.slot()?.file;
    if (t.dataset?.act === 'klh-on' && f) { if (t.checked) X(f).restoreSafehouse = true; else delete X(f).restoreSafehouse; prune(X(f)); save(); return true; }
    if (t.dataset?.act === 'wear-pick' && f) {
      const who = t.dataset.who, k = t.dataset.k, w = ((X(f).npcWear ||= {})[who] ||= {kits: []});
      w.kits = w.kits.filter(x => x[0] !== k);
      if (t.checked) w.kits.push([k, BASE_STATE]);
      if (!w.kits.length) delete X(f).npcWear[who];
      prune(X(f)); save(); return true;
    }
    if (t.dataset?.act === 'eye-pick' && f) {
      const who = t.dataset.who;
      if (t.value) (X(f).eyeColour ||= {})[who] = {kit: t.value}; else delete (X(f).eyeColour || {})[who];
      prune(X(f)); save(); return true;
    }
    return false;
  });
  INPUTS.push(t => {
    if (t.id === 'kero-text') { AC.text = t.value; return true; }
    if (t.id === 'kero-name') { AC.name = t.value; return true; }
    return false;
  });
})();
