// Predatuh’s Leoniduh Edituh: the classic editor's wardrobe-and-gear and garage tools that the neon pages didn't have
// yet (Predatuh): add any catalogue item, saved outfits, share codes, an outfit builder, Lucia's story hair, tattoos,
// shop cosmetics, inventory repair, equip by hash; and garages and properties, standout vehicles, police and
// emergency vehicles, edition cars and removing cars.
'use strict';
(() => {
  const M = window.PLE_MORE?._;
  if (!M) return;
  const {P, esc, nf, api, toast, errText, WHO, TONE, badge, risk, head, rerender, data, q, loading, problem, X, save, setX, prune, getPath, errCode, fold, DATA, VIEWS, EXTRA_LINES, CLICKS, CHANGES, INPUTS, BODY_KEYS} = M;
  const file = () => P.slot()?.file;

  // =================================================================== WARDROBE EXTRAS
  const LK = {q: '', who: 'lucia', cat: '', n: 60, owned: false, code: '', codeWho: 'lucia', eqWho: 'lucia', eqHash: '', ob: {who: 'lucia', slot: null, kits: null, q: ''}};
  const CATS = ['tops', 'bottoms', 'shoes', 'hats', 'glasses', 'underwear', 'jewellery', 'bags', 'other', 'cosmetics', 'hair', 'piercings', 'tattoos', 'phone', 'weapons', 'gear'];
  const catalog = () => data('catalog', '*', '/api/items/catalog');
  const garments = () => data('garments', '*', '/api/garments');
  let gmIdx = null;
  function nameOf(it) {
    if (it.t) return it.t;
    const G = DATA['garments|*'];
    if (G && !gmIdx) gmIdx = new Map((G.garments || []).map(g => [g.id, g.readable]));
    return gmIdx?.get(it.id) || it.n || it.id;
  }
  const itemKey = e => `${e.owner}:${e.item}${e.gun ? ':' + e.gun : ''}`;
  function viewLooks() {
    const s = P.slot(), f = s.file, I = data('items', f, '/api/items?file=' + q(f)), C = catalog(); garments();
    if (I === undefined) return `<div class="page">${head('Wardrobe extras', 'pink')}${loading('the wardrobe')}</div>`;
    if (!I) return `<div class="page">${head('Wardrobe extras', 'pink')}${problem('items', f)}</div>`;
    const d = P.draft(f), x = X(f);
    // ---- add any item
    const chars = Object.fromEntries((I.characters || []).map(c => [c.key, c])), have = new Set(chars[LK.who]?.have || []);
    let addBlock = loading('the catalogue');
    if (C) {
      const letter = LK.who === 'lucia' ? 'L' : 'J', qq = LK.q.trim().toLowerCase();
      if (!C._sorted) { const R = {clothing: 0, piercing: 1, hair: 2, makeup: 2, nail_polish: 2, toenail_polish: 2, grillz: 2, tattoo: 3, weapon: 4, weapon_kit: 5, finish: 6, camo: 6, attachment: 7}; C.items.sort((a2, b2) => (R[a2.k] ?? 3) - (R[b2.k] ?? 3)); C._sorted = true; }
      if (!C._text) for (const it of C.items) it._text = `${nameOf(it)} ${it.n || ''} ${it.id}`.toLowerCase();
      const list = C.items.filter(it => it.c.includes(letter) && (!LK.cat || it.cat === LK.cat) && (!qq || (it._text ||= `${nameOf(it)} ${it.n || ''} ${it.id}`.toLowerCase()).includes(qq)) && (LK.owned || !have.has(it.id)));
      const picked = id => d.items?.[`${LK.who}:${id}`];
      const gunFor = it => it.g ? it.g.find(g => have.has(g)) : null;
      const row = it => { const on = !!picked(it.id), owned = have.has(it.id), needGun = it.k === 'attachment' || it.k === 'camo' || it.k === 'finish' || (it.k === 'weapon_kit' && it.g), gun = needGun ? gunFor(it) : null;
        return `<div class="mo-row${on ? ' on' : ''}"><div class="grow"><b>${esc(nameOf(it))}</b> <span class="muted small">${esc(it.cat || it.k)}${it.tg?.includes('edited') ? ' · only seen in edited saves' : ''}${it.tg?.includes('story') ? ' · story item' : ''}${it.tg?.includes('edition') ? ' · edition item' : ''}</span></div>
          ${owned ? badge('owned', 'green') : needGun && !gun ? '<span class="muted small">needs its gun</span>' : `<button class="btn small ${on ? 'go' : ''}" data-act="lk-add" data-id="${it.id}" ${gun ? `data-gun="${gun}"` : ''}>${on ? 'Added ✓' : 'Add'}</button>`}</div>`; };
      const shown = list.slice(0, LK.n), addable = list.filter(it => !have.has(it.id) && !(it.k === 'attachment' || it.k === 'camo' || it.k === 'finish' || (it.k === 'weapon_kit' && it.g)));
      const nWho = Object.keys(d.items || {}).filter(k => k.startsWith(LK.who + ':')).length;
      addBlock = `<div class="row"><select data-act="lk-who"><option value="lucia" ${LK.who === 'lucia' ? 'selected' : ''}>Lucia</option><option value="jason" ${LK.who === 'jason' ? 'selected' : ''}>Jason</option></select>
          <select data-act="lk-cat"><option value="">Every kind</option>${CATS.map(c => `<option value="${c}" ${c === LK.cat ? 'selected' : ''}>${c}</option>`).join('')}</select>
          <input type="search" id="lk-q" data-keep placeholder="Search ${nf.format(C.items.length)} items" value="${esc(LK.q)}" style="flex:1">
          <label class="check small"><input type="checkbox" data-act="lk-owned" ${LK.owned ? 'checked' : ''}> show owned</label></div>
        <div class="row" style="margin-top:8px"><span class="muted small">${nf.format(list.length)} match · ${nf.format(chars[LK.who]?.items || 0)} of ${nf.format(I.itemMax)} inventory entries used${nWho ? ` · ${nWho} added for ${WHO[LK.who]}` : ''}</span>
          ${addable.length ? `<button class="btn small" data-act="lk-addall">Add all ${nf.format(addable.length)} shown</button>` : ''}${nWho ? `<button class="btn small danger" data-act="lk-clear">Undo ${WHO[LK.who]}’s adds</button>` : ''}</div>
        <div class="mo-list" style="margin-top:10px">${shown.map(row).join('') || '<p class="empty">Nothing matches.</p>'}</div>
        ${list.length > LK.n ? `<button class="btn small" data-act="lk-more">Show more</button>` : ''}
        <p class="muted small">${risk('tested')} Clothing tested on a PS5 (shows in the wardrobe). Other items aren’t tested yet. A weapon comes with its kit and factory parts; parts go on a gun the character has.</p>`;
    }
    // ---- saved outfits from the finished saves
    const O = I.outfits, ofPick = x.outfits || {};
    const outfits = !O ? '<p class="muted">Can’t be read.</p>' : (O.characters || []).map(c => {
      const mine = ofPick[c.key] === 'all' ? (c.outfits || []).filter(o => o.state === 'add').map(o => o.id) : (ofPick[c.key] || []);
      return `<div class="card tube ${TONE[c.key]}"><div class="row"><h3 style="margin:0">${esc(c.name)}</h3><span class="muted small">${nf.format(c.empty)} empty outfit slot${c.empty === 1 ? '' : 's'}</span></div>${c.problem ? `<div class="note red">${esc(errCode(c.problem))}</div>` : ''}
        <div class="stack" style="margin-top:8px">${(c.outfits || []).map(o => `<label class="check small"><input type="checkbox" data-act="of-one" data-who="${c.key}" data-id="${esc(o.id)}" ${mine.includes(o.id) ? 'checked' : ''} ${o.state !== 'add' ? 'disabled' : ''}> ${esc(o.name)}${o.variant ? ' ' + esc(o.variant) : ''} <span class="muted">${o.state === 'add' ? `slot ${o.number}` : o.state === 'has' ? 'already in the save' : esc(o.state)}${o.notes?.length ? ' · ' + esc(o.notes.join(', ')) : ''}</span></label>`).join('')}</div></div>`;
    }).join('');
    // ---- share codes: the outfits as codes, and a code into an outfit slot
    const oe = data('oe', f, '/api/outfit-editor?file=' + q(f));
    let share = loading('the outfits');
    if (oe) {
      const OS = window.SGOutfitShare, by = Object.fromEntries(oe.characters.map(c => [c.key, c]));
      const codeOf = (who, kits, label, flag) => { try { return OS ? OS.encode(who, kits.map(k => [k.id || k[0], k.state || k[1]]), label || 'cbe62f7c', flag || 0) : ''; } catch { return ''; } };
      const rows = ['lucia', 'jason'].map(w => { const c = by[w]; if (!c) return '';
        const list = [['What ' + WHO[w] + ' is wearing now', c.current?.kits || [], 'cbe62f7c', 0], ...(c.slots || []).filter(z => !z.empty && z.kits?.length).map((z, i) => [z.labelName || 'Saved outfit ' + (i + 1), z.kits, z.label, z.flag])];
        return `<h4 style="margin:10px 0 6px">${WHO[w]}</h4>${list.map(([n, kits, label, flag]) => { const code = codeOf(w, kits, label, flag);
          return `<div class="mo-row"><div class="grow"><b>${esc(n)}</b> <span class="muted small">${kits.length} pieces</span><div class="muted small" style="word-break:break-all;user-select:all">${esc(code || 'can’t make a code')}</div></div>${code ? `<button class="btn small" data-act="sh-copy" data-code="${esc(code)}">Copy</button>` : ''}</div>`; }).join('')}`; }).join('');
      const empty = w => (by[w]?.slots || []).map((z, i) => ({...z, n: i + 1}));
      share = `${rows}<h4 style="margin:14px 0 6px">Use a code</h4><div class="row"><input type="text" id="sh-code" data-keep placeholder="SG1-L-… or SG1-J-…" value="${esc(LK.code)}" style="flex:1">
        <select data-act="sh-slot">${['lucia', 'jason'].flatMap(w => empty(w).map(z => `<option value="${w}|${z.slot}" ${LK.codeSlot === w + '|' + z.slot ? 'selected' : ''}>${WHO[w]} · outfit slot ${z.n}${z.empty ? ' (empty)' : ` (replaces ${esc(z.labelName || 'outfit')})`}</option>`)).join('')}</select>
        <button class="btn go" data-act="sh-use">Put it in</button></div><p class="muted small">${risk('experimental')} The code’s outfit goes through the outfit editor’s checks for that character before it’s added.</p>`;
    }
    // ---- outfit builder: pick pieces the character owns into an outfit slot
    let builder = '';
    if (oe) {
      const ob = LK.ob, c = oe.characters.find(z => z.key === ob.who) || {};
      const slotsW = c.slots || [];
      if (!ob.slot || !slotsW.some(z => z.slot === ob.slot)) { ob.slot = slotsW.find(z => z.empty)?.slot || slotsW[0]?.slot; ob.kits = null; }
      if (!ob.kits) { const z = slotsW.find(y => y.slot === ob.slot); ob.kits = (z && !z.empty ? z.kits : c.current?.kits || []).map(k => [k.id || k[0], k.state || k[1]]); }
      const lab = id => (c.labels?.[id]) || (gmIdx?.get(id)) || nameOf({id});
      const owned = (c.owned || []), qq = ob.q.trim().toLowerCase();
      const pickList = qq.length >= 2 ? owned.filter(id => !ob.kits.some(k => k[0] === id) && lab(id).toLowerCase().includes(qq)).slice(0, 40) : [];
      const staged = Object.keys(d.outfitEditor?.[ob.who]?.slots || {}).length;
      builder = `<div class="row"><select data-act="ob-who"><option value="lucia" ${ob.who === 'lucia' ? 'selected' : ''}>Lucia</option><option value="jason" ${ob.who === 'jason' ? 'selected' : ''}>Jason</option></select>
          <select data-act="ob-slot">${slotsW.map((z, i) => `<option value="${z.slot}" ${z.slot === ob.slot ? 'selected' : ''}>Outfit slot ${i + 1}${z.empty ? ' (empty)' : `: ${esc(z.labelName || 'Outfit')}`}</option>`).join('')}</select>
          <button class="btn small" data-act="ob-wear">Start from what ${WHO[ob.who]} wears</button><button class="btn small" data-act="ob-clear">Start empty</button></div>
        <div class="stack" style="margin-top:10px">${ob.kits.map(([id], i) => `<div class="mo-row"><div class="grow">${esc(lab(id))} <span class="muted small">${id}</span></div><button class="btn small danger" data-act="ob-rm" data-i="${i}">Take out</button></div>`).join('') || '<p class="muted">No pieces: an empty outfit.</p>'}</div>
        <input type="search" id="ob-q" data-keep placeholder="Add a piece ${WHO[ob.who]} owns (type 2+ letters)" value="${esc(ob.q)}" style="width:100%;margin-top:10px">
        <div class="mo-list" style="margin-top:6px">${pickList.map(id => `<div class="mo-row"><div class="grow">${esc(lab(id))}</div><button class="btn small" data-act="ob-add" data-id="${id}">Add</button></div>`).join('')}</div>
        <div class="row" style="margin-top:10px"><button class="btn primary lit" data-act="ob-save">Save as ${WHO[ob.who]}’s outfit</button>${staged ? `<span class="badge yellow">${staged} outfit edit${staged === 1 ? '' : 's'} for ${WHO[ob.who]}</span>` : ''}</div>
        <p class="muted small">${risk('tested')} Saved outfits made with the outfit editor were tested on a PS5. Then pick the outfit in a wardrobe in the game. To build an outfit in 3D, use the <a href="#/wardrobe3d">3D Wardrobe</a>.</p>`;
    }
    // ---- story hair (Lucia)
    const H = I.storyHair, hc = H?.characters?.find(c => c.key === 'lucia'), hp = x.storyHair?.lucia;
    const hair = !hc ? '<p class="muted">Can’t be read for this save.</p>' : hc.problem ? `<div class="note red">${esc(errCode(hc.problem))}</div>`
      : `<div class="field${hp ? ' edited' : ''}"><div><div class="name">Lucia’s story hairstyle</div><div class="now">Now ${esc(hc.styleName || hc.style)}${hc.colourName ? ', ' + esc(hc.colourName) : ''}</div></div>
        <div class="ctl"><select data-act="sh-style"><option value="">Leave</option>${(H.styles || []).map(st => `<option value="${st.id}" ${hp?.style === st.id ? 'selected' : ''}>${esc(st.name)}${st.tested ? '' : ' (not tested)'}</option>`).join('')}</select>
          <select data-act="sh-colour"><option value="keep" ${hp?.colour !== 'story' ? 'selected' : ''}>Keep the colour</option><option value="story" ${hp?.colour === 'story' ? 'selected' : ''}>Story colour</option></select></div>
        <div class="help">The hairstyles Lucia has in the story, for the look in cutscenes and missions.</div></div>`;
    // ---- tattoos
    const T = I.tattoos, tp = new Set((x.tattoos?.add || []).map(e => e.owner + ':' + e.item));
    const tats = !T ? '<p class="muted">Can’t be read.</p>' : T.problem ? `<div class="note red">${esc(errCode(T.problem))}</div>`
      : `<div class="mo-list">${(T.offer || []).map(t => `<label class="check small"><input type="checkbox" data-act="tt-one" data-who="${t.who}" data-id="${t.id}" ${tp.has(t.who + ':' + t.id) ? 'checked' : ''} ${t.owned ? 'disabled' : ''}> ${esc(t.name)} (${esc(t.style)}) <span class="muted">${WHO[t.who] || t.who}${t.owned ? ' · owned' : ''}${t.seen ? '' : ' · never seen in a save'}</span></label>`).join('') || '<p class="muted">None to offer.</p>'}</div>`;
    // ---- shop cosmetics that break the shops (hair, make-up…)
    const R = I.removable || {}, rp = new Set((x.removeItems?.remove || []).map(e => e.owner + ':' + e.item)), sr = I.salonReport?.characters || {};
    const nameIn = (w, id) => { for (const list of Object.values(sr[w]?.slots || {})) for (const e of list) if (e.item === id) return e.name; return id; };
    const cosm = ['lucia', 'jason'].map(w => (R[w]?.items || []).length ? `<h4 style="margin:8px 0 4px">${WHO[w]}</h4>${R[w].items.map(id => `<label class="check small"><input type="checkbox" data-act="rm-one" data-who="${w}" data-id="${id}" ${rp.has(w + ':' + id) ? 'checked' : ''}> ${esc(nameIn(w, id))}</label>`).join('')}` : '').join('');
    // ---- inventory repair
    const IR = I.invRepair, fx = new Set(x.fixInventory?.characters || []);
    const repair = !IR ? '' : (IR.characters || []).map(c => `<div class="mo-row"><div class="grow"><b>${esc(c.name)}</b> <span class="muted small">${c.state === 'ok' ? 'nothing to repair' : esc(Object.keys(c.problems || {}).join(', '))}</span></div>${c.state !== 'ok' && c.changes ? `<label class="check small"><input type="checkbox" data-act="fi-one" data-who="${c.key}" ${fx.has(c.key) ? 'checked' : ''}> Repair</label>` : ''}</div>`).join('');
    // ---- equip by hash
    const eqd = x.equip || {};
    const equip = `<div class="row"><select data-act="eq-who"><option value="lucia" ${LK.eqWho === 'lucia' ? 'selected' : ''}>Lucia</option><option value="jason" ${LK.eqWho === 'jason' ? 'selected' : ''}>Jason</option></select>
        <input type="text" id="eq-hash" data-keep placeholder="item hash, e.g. 0x324ecb8c" value="${esc(LK.eqHash)}" style="flex:1"><button class="btn small go" data-act="eq-add" data-m="equip">Put on</button><button class="btn small" data-act="eq-add" data-m="unequip">Take off</button></div>
      ${['lucia', 'jason'].map(w => [...(eqd[w]?.equip || []).map(h => ['on', h]), ...(eqd[w]?.unequip || []).map(h => ['off', h])].map(([m, h]) => `<div class="mo-row"><div class="grow">${WHO[w]}: ${m === 'on' ? 'put on' : 'take off'} ${esc(h)}</div><button class="btn small danger" data-act="eq-rm" data-who="${w}" data-m="${m === 'on' ? 'equip' : 'unequip'}" data-h="${esc(h)}">Undo</button></div>`).join('')).join('')}
      <p class="muted small">${risk('experimental')} Wears or takes off one wardrobe item by its hash. One the character doesn’t own is added first.</p>`;
    return `<div class="page">${head('Wardrobe extras', 'pink', 'Every other clothes and looks tool: add any item, saved outfits, share codes, an outfit builder, hair, tattoos and repairs. Dressing one like the other and Take everything off are on <a href="#/wardrobe">Wardrobe</a>.')}
      <div class="card tube pink"><h3 style="margin-top:0">Add any item</h3>${addBlock}</div>
      ${fold('lk-builder', 'Outfit builder', builder || loading('the outfits'), true)}
      ${fold('lk-outfits', 'Saved outfits from finished saves (Dirt Bike, Police, Nudist…)', `<p class="muted small">${risk('tested')} Copies named outfits from two finished saves into empty outfit slots, with their garments. Tested on a PS5 for both.</p><div class="grid2">${outfits}</div>`)}
      ${fold('lk-share', 'Outfit share codes', share)}
      ${fold('lk-hair', 'Lucia’s story hairstyle', hair)}
      ${fold('lk-tattoos', 'Tattoos the parlours no longer sell', `<p class="muted small">${risk('experimental')}</p>${tats}`)}
      ${fold('lk-cosm', 'Remove shop hair and cosmetics (when a salon won’t sell them)', `<p class="muted small">Takes hair, make-up, nail polish or grillz rows out, so the shop offers them again.</p>${cosm || '<p class="muted">Nothing to remove.</p>'}`)}
      ${fold('lk-repair', 'Repair the inventory', `<p class="muted small">${risk('experimental')} Fixes rows listed twice and dangling parents some editors leave.</p>${repair}`)}
      ${fold('lk-equip', 'Equip an item by hash', equip)}</div>`;
  }
  async function obSave(f) {
    const ob = LK.ob, edit = {[ob.who]: {slots: {[ob.slot]: {kits: ob.kits, label: 'cbe62f7c', flag: 0}}, acknowledgeUnverified: true}};
    let r; try { r = await api('/api/outfit-editor/check', {body: {file: f, edit}}); } catch (e) { toast(errText(e), 'red', 9000); return; }
    if (r.refused) { toast(`Refused: ${errCode(r.refused)}${r.detail ? ' (' + r.detail + ')' : ''}`, 'red', 12000); return; }
    const d = P.draft(f); d.outfitEditor ||= {}; d.outfitEditor[ob.who] ||= {slots: {}, acknowledgeUnverified: true};
    d.outfitEditor[ob.who].slots[ob.slot] = edit[ob.who].slots[ob.slot]; P.saveDraft(); rerender();
    toast(`Outfit of ${ob.kits.length} pieces saved for ${WHO[ob.who]} (when you save).`, 'green');
  }
  async function shareUse(f) {
    const code = LK.code.trim(), [who, sl] = (LK.codeSlot || '').split('|');
    if (!code) { toast('Paste a code first.', 'red'); return; }
    if (!who || !sl) { toast('Pick an outfit slot.', 'red'); return; }
    let r; try { r = await api('/api/outfit-editor/import', {body: {code}}); } catch (e) { toast(errText(e), 'red'); return; }
    if (r.refused) { toast(errCode(r.refused), 'red'); return; }
    const o = r.outfits?.[0]; if (!o) return;
    if (o.character !== who) { toast(`That code is ${WHO[o.character] || o.character}’s; pick one of their slots.`, 'red'); return; }
    const edit = {[who]: {slots: {[sl]: {kits: o.kits, label: o.label, flag: o.flag}}, acknowledgeUnverified: true}};
    let c; try { c = await api('/api/outfit-editor/check', {body: {file: f, edit}}); } catch (e) { toast(errText(e), 'red'); return; }
    if (c.refused) { toast(`Refused: ${errCode(c.refused)}${c.detail ? ' (' + c.detail + ')' : ''}`, 'red', 12000); return; }
    const d = P.draft(f); d.outfitEditor ||= {}; d.outfitEditor[who] ||= {slots: {}, acknowledgeUnverified: true}; d.outfitEditor[who].slots[sl] = edit[who].slots[sl]; P.saveDraft(); rerender();
    toast(`The code’s outfit (${o.kits.length} pieces) goes into ${WHO[who]}’s slot when you save.`, 'green');
  }

  // =================================================================== GARAGE EXTRAS
  const GX = {q: '', pq: ''};
  const GXD = f => (X(f).garageX ||= {});
  function viewGarageX() {
    const s = P.slot(), f = s.file, G = data('garage', f, '/api/garage?file=' + q(f));
    if (G === undefined) return `<div class="page">${head('Garage extras', 'cyan')}${loading('the garage')}</div>`;
    if (!G || G.problem) return `<div class="page">${head('Garage extras', 'cyan')}${G?.problem ? `<div class="note red">${esc(errCode(G.problem))}</div>` : problem('garage', f)}</div>`;
    const g = X(f).garageX || {}, give = new Set(g.give || []), add = g.add || [], rm = new Set(g.remove || []);
    const cat = new Map((G.catalogue || []).map(m => [m.model, m]));
    const added = (pred) => add.findIndex(pred);
    const freeSpots = (G.spots || []).filter(sp => sp.free && !sp.ambient && !sp.experimental);
    // properties
    const props = (G.properties || []).filter(p => !p.owned && !p.sold).map(p => `<label class="check small"><input type="checkbox" data-act="gx-give" data-id="${p.id}" ${give.has(p.id) ? 'checked' : ''}> ${esc(p.label)} <span class="muted">${esc(p.kind)}${p.experimental ? ' · experimental' : ''}${p.kind === 'garage' ? '' : ''}</span></label>`).join('');
    // standouts and game configuration looks
    const sq = GX.q.trim().toLowerCase();
    const st = (G.standouts || []).filter(v => !sq || (v.name || '').toLowerCase().includes(sq)).map(v => { const i = added(a => a.standout === v.preset && a.model === v.model), on = i >= 0;
      return `<div class="mo-row${on ? ' on' : ''}">${v.image ? `<img src="art/standouts/${esc(v.image)}" alt="" style="width:96px;height:54px;object-fit:cover;border-radius:8px">` : ''}<div class="grow"><b>${esc(v.name)}</b> <span class="muted small">${v.look ? 'game configuration look' : 'standout'}${v.registered ? ' · registered' : ''}${v.plate ? ' · ' + esc(v.plate) : ''}</span></div>
        ${on ? `<span class="badge yellow">${esc(add[i].spot)}</span><button class="btn small" data-act="gx-unadd" data-i="${i}">Undo</button>` : freeSpots.length ? `<select data-act="gx-standout" data-model="${v.model}" data-preset="${v.preset}"><option value="">Add to a spot…</option>${freeSpots.map(sp => `<option value="${sp.id}">${esc(sp.label)} · spot ${sp.index + 1}</option>`).join('')}</select>` : '<span class="muted small">needs a free garage spot</span>'}</div>`; }).join('');
    // police and emergency
    const pol = (G.catalogue || []).flatMap(m => [...(m.policeLook ? [{model: m.model, variant: null, label: `Police ${m.label}`, tested: true}] : []), ...(m.policeVariants || []).map(v => ({model: m.model, variant: v.id, label: v.label, tested: v.ps5 === true, exp: v.experimental}))]);
    const pq = GX.pq.trim().toLowerCase();
    const polRows = pol.filter(p => !pq || p.label.toLowerCase().includes(pq)).map(p => { const i = added(a => a.police && a.model === p.model && (a.variant || null) === p.variant), on = i >= 0;
      return `<div class="mo-row${on ? ' on' : ''}"><div class="grow"><b>${esc(p.label)}</b> ${p.tested ? badge('tested', 'green') : badge('not tested', 'orange')}</div>${on ? `<button class="btn small" data-act="gx-unadd" data-i="${i}">Undo</button>` : `<button class="btn small" data-act="gx-police" data-model="${p.model}" ${p.variant ? `data-variant="${p.variant}"` : ''}>Add</button>`}</div>`; }).join('');
    // edition and special cars
    const eds = (G.editionCars || []).map(e => { const i = added(a => a.edition && a.model === e.model), on = i >= 0;
      return `<div class="mo-row${on ? ' on' : ''}"><div class="grow"><b>${esc(e.label)}</b> <span class="muted small">${esc(e.edition)} · ${esc(e.garageLabel || '')}${e.owned ? ' · owned' : ''}</span></div>${e.owned ? badge('owned', 'green') : on ? `<button class="btn small" data-act="gx-unadd" data-i="${i}">Undo</button>` : `<button class="btn small" data-act="gx-edition" data-model="${e.model}">Add</button>`}</div>`; }).join('');
    const spec = (G.special || []).map(sp => { const m = cat.get(sp.model) || {}, i = added(a => !a.edition && !a.police && !a.standout && a.model === sp.model), on = i >= 0;
      return `<div class="mo-row${on ? ' on' : ''}"><div class="grow"><b>${esc(m.label || sp.model)}</b> ${sp.tested ? badge('tested', 'green') : badge('not tested', 'orange')}</div>${on ? `<button class="btn small" data-act="gx-unadd" data-i="${i}">Undo</button>` : `<button class="btn small" data-act="gx-special" data-model="${sp.model}">Add</button>`}</div>`; }).join('');
    // remove cars
    const ident = v => v.key || (v.guid ? 'guid:' + v.guid : '');
    const cars = (G.vehicles || []).filter(v => ident(v)).map(v => { const id = ident(v), on = rm.has(id);
      return `<div class="mo-row${on ? ' on' : ''}"><div class="grow"><b>${esc(v.label)}</b> <span class="muted small">${esc(v.where)}${v.plate ? ' · ' + esc(v.plate) : ''}${v.owner ? ' · ' + WHO[v.owner] : ''}</span></div>${on ? `<span class="badge red">removed when you save</span><button class="btn small" data-act="gx-rm" data-id="${esc(id)}" data-on="0">Keep</button>` : `<button class="btn small danger" data-act="gx-rm" data-id="${esc(id)}" data-on="1">Remove</button>`}</div>`; }).join('');
    const tr = G.tracker;
    return `<div class="page">${head('Garage extras', 'cyan', 'Give garages and properties, standout vehicles, police and emergency vehicles, edition cars, and take cars out. Plates, mods and adding cars are on <a href="#/garage">Garage</a>.')}
      ${fold('gx-props', `Give garages and properties (${(G.properties || []).filter(p => !p.owned).length} not owned)`, `<p class="muted small">${risk('experimental')} Garages give more spots for cars. Safehouses, impound lots and the like are experimental. A garage given here has its spots once you save and open the save again.</p><div class="mo-list">${props}</div>`, true)}
      ${fold('gx-standout', `Standout vehicles and game looks (${(G.standouts || []).length})`, `<p class="muted small">${risk('experimental')} Special builds made from their recipes, each into a free indoor spot of a garage you own (${freeSpots.length} free now).</p><input type="search" id="gx-q" data-keep placeholder="Search" value="${esc(GX.q)}" style="width:100%;margin-bottom:8px"><div class="mo-list">${st}</div>`)}
      ${fold('gx-police', `Police and emergency vehicles (${pol.length})`, `<p class="muted small">Police looks of the Tempesta and ’19 Buffalo are tested on a PS5; the other variants are the game’s own configurations.</p><input type="search" id="gx-pq" data-keep placeholder="Search" value="${esc(GX.pq)}" style="width:100%;margin-bottom:8px"><div class="mo-list">${polRows}</div>`)}
      ${fold('gx-editions', 'Edition and special cars', `<div class="stack">${eds}${spec}</div>`)}
      ${fold('gx-remove', `Take cars out (${(G.vehicles || []).length})`, `<p class="muted small">Frees their place among the vehicles the phone lists. A character’s only personal vehicle can’t go: switch cars in the game first.</p><div class="mo-list">${cars}</div>`)}
      ${fold('gx-more', 'Tracker removal and red tags', `<div class="stack">
        ${tr ? `<label class="check"><input type="checkbox" data-act="gx-flag" data-k="tracker" ${g.tracker ? 'checked' : ''} ${tr.state === 'done' ? 'disabled' : ''}> Unlock tracker removal before Randy’s Mamba mission <span class="muted small">(${esc(tr.state || '')})</span> ${risk(tr.tested ? 'tested' : 'experimental')}</label>` : ''}
        <label class="check"><input type="checkbox" data-act="gx-flag" data-k="untag" ${g.untag ? 'checked' : ''} ${G.untag?.count ? '' : 'disabled'}> Clear the red tag on cars an editor added (${nf.format(G.untag?.count || 0)}) ${risk('experimental')}</label></div>`)}
      ${(P.gxExtras || []).map(fn => fn(s, f)).join('')}
      <p class="muted small">Experimental garage edits go in with the Garage page’s; nothing is written until you save.</p></div>`;
  }
  // garage extras into /api/patch's garage (app.js merges it with the Garage page's own edits)
  function garageBody(x) {
    const g = x.garageX; if (!g) return null;
    const out = {};
    if (g.give?.length) out.properties = {give: [...g.give]};
    if (g.add?.length) out.add = g.add.map(a => ({...a}));
    if (g.remove?.length) out.remove = [...g.remove];
    if (g.tracker) out.tracker = true;
    if (g.untag) out.untag = 'all';
    if (!Object.keys(out).length) return null;
    out.experimental = true;
    return out;
  }

  // =================================================================== hooks
  Object.assign(VIEWS, {looks: viewLooks, garagex: viewGarageX});
  M.garageBody = garageBody;
  CLICKS.push(async (a, b) => {
    const f = file(), x = () => X(f), d = () => P.draft(f);
    switch (a) {
      case 'lk-add': { const k = `${LK.who}:${b.dataset.id}`, it = d().items ||= {}; if (it[k]) delete it[k]; else it[k] = {owner: LK.who, item: b.dataset.id, ...(b.dataset.gun ? {gun: b.dataset.gun} : {})}; P.saveDraft(); rerender(); return true; }
      case 'lk-addall': { const C = DATA['catalog|*'], I = DATA['items|' + f]; if (!C || !I) return true; const have = new Set(I.characters.find(c => c.key === LK.who)?.have || []), letter = LK.who === 'lucia' ? 'L' : 'J', qq = LK.q.trim().toLowerCase();
        const list = C.items.filter(it => it.c.includes(letter) && (!LK.cat || it.cat === LK.cat) && (!qq || it._text?.includes(qq)) && !have.has(it.id) && !(it.k === 'attachment' || it.k === 'camo' || it.k === 'finish' || (it.k === 'weapon_kit' && it.g)));
        const free = I.characters.find(c => c.key === LK.who)?.itemsFree ?? Infinity;
        if (list.length > free) { toast(`That’s ${nf.format(list.length)} items but only about ${nf.format(free)} inventory entries are free. Narrow it down.`, 'red', 9000); return true; }
        if (list.length > 200 && !await P.ask('Add them all?', `<p>${nf.format(list.length)} items go into ${WHO[LK.who]}’s inventory when you save.</p>`, [['yes', 'Add them']])) return true;
        const it = d().items ||= {}; for (const z of list) it[`${LK.who}:${z.id}`] = {owner: LK.who, item: z.id}; P.saveDraft(); rerender(); toast(`${nf.format(list.length)} items added for ${WHO[LK.who]}.`, 'green'); return true; }
      case 'lk-clear': { const it = d().items || {}; for (const k of Object.keys(it)) if (k.startsWith(LK.who + ':')) delete it[k]; P.saveDraft(); rerender(); return true; }
      case 'lk-more': LK.n += 120; rerender(); return true;
      case 'sh-copy': try { await navigator.clipboard.writeText(b.dataset.code); toast('Code copied.', 'green'); } catch { toast('Select the code and copy it.', 'yellow'); } return true;
      case 'sh-use': await shareUse(f); return true;
      case 'ob-wear': { const c = DATA['oe|' + f]?.characters.find(z => z.key === LK.ob.who); LK.ob.kits = (c?.current?.kits || []).map(k => [k.id, k.state]); rerender(); return true; }
      case 'ob-clear': LK.ob.kits = []; rerender(); return true;
      case 'ob-rm': LK.ob.kits.splice(+b.dataset.i, 1); rerender(); return true;
      case 'ob-add': { const c = DATA['oe|' + f]?.characters.find(z => z.key === LK.ob.who), id = b.dataset.id; LK.ob.kits.push([id, c?.modelStates?.[id] || c?.guessStates?.[id] || '44e21c90']); rerender(); return true; }
      case 'ob-save': await obSave(f); return true;
      case 'eq-add': { const h = (document.getElementById('eq-hash')?.value || '').trim().replace(/^0x/i, '').toLowerCase(); if (!/^[0-9a-f]{8}$/.test(h)) { toast('A hash is 8 hex digits.', 'red'); return true; }
        const e = x().equip ||= {}, c = e[LK.eqWho] ||= {equip: [], unequip: [], addIfMissing: true, acknowledgeUnverified: true}, m = b.dataset.m, o = m === 'equip' ? 'unequip' : 'equip';
        c[o] = (c[o] || []).filter(z => z !== '0x' + h); if (!c[m].includes('0x' + h)) c[m].push('0x' + h); LK.eqHash = ''; save(); return true; }
      case 'eq-rm': { const c = x().equip?.[b.dataset.who]; if (c) { c[b.dataset.m] = (c[b.dataset.m] || []).filter(z => z !== b.dataset.h); if (!c.equip?.length && !c.unequip?.length) delete x().equip[b.dataset.who]; } prune(x()); save(); return true; }
      case 'gx-unadd': { const g = GXD(f); g.add.splice(+b.dataset.i, 1); prune(x()); save(); return true; }
      case 'gx-police': { const g = GXD(f); (g.add ||= []).push({model: b.dataset.model, police: true, ...(b.dataset.variant ? {variant: b.dataset.variant} : {})}); save(); return true; }
      case 'gx-edition': { const g = GXD(f); (g.add ||= []).push({model: b.dataset.model, edition: true}); save(); return true; }
      case 'gx-special': { const g = GXD(f); (g.add ||= []).push({model: b.dataset.model}); save(); return true; }
      case 'gx-rm': { const g = GXD(f), set = new Set(g.remove || []); if (b.dataset.on === '1') set.add(b.dataset.id); else set.delete(b.dataset.id); g.remove = [...set]; prune(x()); save(); return true; }
    }
    return false;
  });
  CHANGES.push(t => {
    const a = t.dataset.act, f = file(); if (!a || !f) return false;
    const x = () => X(f);
    switch (a) {
      case 'lk-who': LK.who = t.value; LK.n = 60; rerender(); return true;
      case 'lk-cat': LK.cat = t.value; LK.n = 60; rerender(); return true;
      case 'lk-owned': LK.owned = t.checked; rerender(); return true;
      case 'of-one': { const o = x().outfits ||= {}, w = t.dataset.who; let cur = o[w]; if (cur === 'all') cur = (DATA['items|' + f]?.outfits?.characters?.find(c => c.key === w)?.outfits || []).filter(z => z.state === 'add').map(z => z.id);
        const s = new Set(cur || []); if (t.checked) s.add(t.dataset.id); else s.delete(t.dataset.id); if (s.size) o[w] = [...s]; else delete o[w]; prune(x()); save(); return true; }
      case 'sh-slot': LK.codeSlot = t.value; return true;
      case 'ob-who': LK.ob = {who: t.value, slot: null, kits: null, q: ''}; rerender(); return true;
      case 'ob-slot': LK.ob.slot = t.value; LK.ob.kits = null; rerender(); return true;
      case 'sh-style': case 'sh-colour': { const st = document.querySelector('[data-act=sh-style]')?.value, co = document.querySelector('[data-act=sh-colour]')?.value || 'keep';
        setX(f, ['storyHair', 'lucia'], st ? {style: st, colour: co} : undefined); return true; }
      case 'tt-one': { const T = x().tattoos ||= {add: []}; T.add = (T.add || []).filter(e => !(e.owner === t.dataset.who && e.item === t.dataset.id)); if (t.checked) T.add.push({owner: t.dataset.who, item: t.dataset.id}); prune(x()); save(); return true; }
      case 'rm-one': { const R = x().removeItems ||= {remove: []}; R.remove = (R.remove || []).filter(e => !(e.owner === t.dataset.who && e.item === t.dataset.id)); if (t.checked) R.remove.push({owner: t.dataset.who, item: t.dataset.id}); prune(x()); save(); return true; }
      case 'fi-one': { const F = x().fixInventory ||= {characters: []}, s = new Set(F.characters || []); if (t.checked) s.add(t.dataset.who); else s.delete(t.dataset.who); F.characters = [...s]; prune(x()); save(); return true; }
      case 'eq-who': LK.eqWho = t.value; return true;
      case 'gx-give': { const g = GXD(f), s = new Set(g.give || []); if (t.checked) s.add(t.dataset.id); else s.delete(t.dataset.id); g.give = [...s]; prune(x()); save(); return true; }
      case 'gx-standout': { if (!t.value) return true; const g = GXD(f); (g.add ||= []).push({model: t.dataset.model, standout: t.dataset.preset, spot: t.value}); save(); return true; }
      case 'gx-flag': { const g = GXD(f); if (t.checked) g[t.dataset.k] = true; else delete g[t.dataset.k]; prune(x()); save(); return true; }
    }
    return false;
  });
  INPUTS.push(t => {
    const deb = (k, fn) => { clearTimeout(LK['t' + k]); LK['t' + k] = setTimeout(fn, 220); };
    if (t.id === 'lk-q') { LK.q = t.value; LK.n = 60; deb('q', rerender); return true; }
    if (t.id === 'sh-code') { LK.code = t.value; return true; }
    if (t.id === 'eq-hash') { LK.eqHash = t.value; return true; }
    if (t.id === 'ob-q') { LK.ob.q = t.value; deb('o', rerender); return true; }
    if (t.id === 'gx-q') { GX.q = t.value; deb('g', rerender); return true; }
    if (t.id === 'gx-pq') { GX.pq = t.value; deb('p', rerender); return true; }
    return false;
  });
  EXTRA_LINES.push(x => {
    const out = [];
    for (const [w, v] of Object.entries(x.outfits || {})) out.push(`${WHO[w]}: saved outfits added (${v === 'all' ? 'all' : v.length})`);
    if (x.storyHair?.lucia) out.push(`Lucia: story hairstyle changed${x.storyHair.lucia.colour === 'story' ? ' (story colour)' : ''}`);
    if (x.tattoos?.add?.length) out.push(`${x.tattoos.add.length} tattoo${x.tattoos.add.length === 1 ? '' : 's'} added (experimental)`);
    if (x.removeItems?.remove?.length) out.push(`${x.removeItems.remove.length} shop cosmetic${x.removeItems.remove.length === 1 ? '' : 's'} removed`);
    if (x.fixInventory?.characters?.length) out.push(`Inventory repaired: ${x.fixInventory.characters.map(w => WHO[w]).join(', ')}`);
    for (const [w, c] of Object.entries(x.equip || {})) { if (c.equip?.length) out.push(`${WHO[w]}: ${c.equip.length} item${c.equip.length === 1 ? '' : 's'} put on by hash`); if (c.unequip?.length) out.push(`${WHO[w]}: ${c.unequip.length} item${c.unequip.length === 1 ? '' : 's'} taken off by hash`); }
    const g = x.garageX || {};
    if (g.give?.length) out.push(`Garage: ${g.give.length} propert${g.give.length === 1 ? 'y' : 'ies'} given (experimental)`);
    for (const a of g.add || []) out.push(`Garage: add ${a.standout ? 'a standout vehicle' : a.police ? 'a police/emergency vehicle' : a.edition ? 'an edition car' : 'a special car'} (${a.model})`);
    if (g.remove?.length) out.push(`Garage: ${g.remove.length} car${g.remove.length === 1 ? '' : 's'} taken out`);
    if (g.tracker) out.push('Tracker removal unlocked early (experimental)');
    if (g.untag) out.push('Red tags cleared (experimental)');
    return out;
  });
  // counted as edits too
  const leaves = v => v == null ? 0 : Array.isArray(v) ? v.length : typeof v === 'object' ? Object.values(v).reduce((n, y) => n + leaves(y), 0) : 1;
  M.extraCount = x => leaves(x.garageX);
})();
